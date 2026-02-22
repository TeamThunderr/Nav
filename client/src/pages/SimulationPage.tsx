import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateItinerary, enrichActivitiesWithTransport, ALTERNATIVE_PLACES } from '../data/mockItinerary';
import type { Activity, Day } from '../data/mockItinerary';
import type {
    DisruptionEvent, AIProposal, ItineraryVersion,
    LateStartPayload, TransitDelayPayload, CrowdReportPayload,
    EndOfDayReview,
} from '../data/tripControl.types';

import LiveTimeline from '../components/simulation/LiveTimeline';
import SimulationMap from '../components/simulation/SimulationMap';
import AIProposalModal from '../components/simulation/AIProposalModal';
import DisruptionPanel from '../components/simulation/DisruptionPanel';
import VersionHistory from '../components/simulation/VersionHistory';
import DayTabs from '../components/planner/DayTabs';
import TripStartModal from '../components/simulation/TripStartModal';
import SpotNotifier from '../components/simulation/SpotNotifier';
import EndOfDayReviewModal from '../components/simulation/EndOfDayReviewModal';
import SpotEditModal from '../components/simulation/SpotEditModal';
import { api } from '../services/api';

// ── Toast notification type ───────────────────────────────────────────────────
interface SpotToast {
    id: string;
    activity: Activity;
    idx: number;
}

// ── Time helpers ──────────────────────────────────────────────────────────────
function timeToMinutes(timeStr: string): number {
    const [time, modifier] = timeStr.split(' ');
    let [hours, minutes] = time.split(':').map(Number);
    if (modifier === 'PM' && hours < 12) hours += 12;
    if (modifier === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
}

function minutesToTime(totalMins: number): string {
    const clamped = Math.max(0, Math.min(totalMins, 23 * 60 + 59));
    const h24 = Math.floor(clamped / 60);
    const m = clamped % 60;
    const ampm = h24 < 12 ? 'AM' : 'PM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

/** Shift all activities at or after fromIdx forward by deltaMinutes. */
function shiftTimes(activities: Activity[], fromIdx: number, deltaMinutes: number): Activity[] {
    return activities.map((a, i) => {
        if (i < fromIdx || deltaMinutes === 0) return a;
        const newMins = timeToMinutes(a.time) + deltaMinutes;
        return { ...a, time: minutesToTime(newMins) };
    });
}

/** Parse a duration string like "1.5 hrs" or "45 mins" into total minutes. */
function parseDurationToMins(dur: string): number {
    if (!dur) return 60;
    const m = dur.match(/(\d+(?:\.\d+)?)\s*(hr|hrs|hour|hours|min|mins)/i);
    if (!m) return 60;
    const val = parseFloat(m[1]);
    return m[2].toLowerCase().startsWith('h') ? Math.round(val * 60) : Math.round(val);
}

/**
 * Cascade start times through the activity list starting from fromIdx.
 * Each activity's start = previous end + travel buffer.
 * Returns a new enriched-and-time-updated activity list.
 */
function cascadeTimesFromIdx(
    activities: Activity[],
    fromIdx: number,
    travelStyle: string,
): Activity[] {
    const enriched = enrichActivitiesWithTransport([...activities], travelStyle);
    for (let i = fromIdx; i < enriched.length - 1; i++) {
        const curr = enriched[i];
        const durMins = parseDurationToMins(curr.duration || '1 hr');
        const endMins = timeToMinutes(curr.time) + durMins;
        const travelBuf = curr.travel_mins_to_next ?? 10;
        enriched[i + 1] = { ...enriched[i + 1], time: minutesToTime(endMins + travelBuf) };
    }
    return enriched;
}

// ── Proposal Generator — deterministic, no AI call needed ────────────────────
function buildProposal(
    event: DisruptionEvent,
    activities: Activity[],
    versions: ItineraryVersion[],
    cityName: string,
    activeActIdx: number,
): AIProposal {
    const nextVersion = versions.length + 2;
    const doneIds = activities.slice(0, activeActIdx).map(a => a.id);
    const pending = activities.slice(activeActIdx);
    const pendingIds = pending.map(a => a.id);
    const makeOrder = (reorderedPending: Activity[]) =>
        [...doneIds, ...reorderedPending.map(a => a.id)];

    switch (event.type) {
        case 'late_start': {
            const p = event.payload as LateStartPayload;
            const newOrder = [...doneIds, ...pendingIds];
            // Shift ALL pending activities forward by delayMins
            const lateShifted = [
                ...activities.slice(0, activeActIdx),
                ...shiftTimes(pending, 0, p.delayMins),
            ];
            return {
                id: event.id, sourceEventId: event.id, type: 'late_start',
                title: 'Late Start Recovery',
                reason: `You started ${p.delayMins} min late. I've shifted your upcoming ${pending.length} stops forward to reflect the new start time.`,
                explanation: `Your day was planned to start at ${p.plannedStart}. The actual start at ${p.actualStart} introduces a ${p.delayMins}-minute drift. Completed activities are untouched. All upcoming stops have been adjusted.`,
                impact: { resilienceDelta: p.delayMins <= 30 ? 8 : 5, delayMinutes: Math.max(0, p.delayMins - 15), activitiesPreserved: activities.length },
                action: 'compress', newOrder, shiftedActivities: lateShifted, willCreateVersion: nextVersion,
            } as AIProposal & { shiftedActivities: Activity[] };
        }
        case 'transit_delay': {
            const p = event.payload as TransitDelayPayload;
            const affectedIdx = pending.findIndex(a => a.id === p.affectedFromId);
            const affectedName = affectedIdx >= 0 ? pending[affectedIdx].name : 'your next stop';
            const newOrder = [...doneIds, ...pendingIds];
            // Shift activities from the affected stop onwards forward by etaDriftMins
            const transitShifted = [
                ...activities.slice(0, activeActIdx),
                ...shiftTimes(pending, Math.max(0, affectedIdx), p.etaDriftMins),
            ];
            return {
                id: event.id, sourceEventId: event.id, type: 'transit_delay',
                title: 'Transit Delay Absorbed',
                reason: `Transit to ${affectedName} is running ${p.etaDriftMins} min late. I've shifted all stops from there onwards to match.`,
                explanation: `Live transit shows a ${p.etaDriftMins}-minute ETA delay to "${affectedName}". Completed activities are locked. All downstream stops have been adjusted.`,
                impact: { resilienceDelta: 6, delayMinutes: p.etaDriftMins, activitiesPreserved: activities.length },
                action: 'compress', newOrder, shiftedActivities: transitShifted, willCreateVersion: nextVersion,
            } as AIProposal & { shiftedActivities: Activity[] };
        }
        case 'crowd_report': {
            const p = event.payload as CrowdReportPayload;
            const targetActivity = pending.find(a => a.id === p.activityId);
            const alternatives = ALTERNATIVE_PLACES[cityName] ?? [];
            const allNames = new Set(activities.map(a => a.name));
            const alt = alternatives.find(a => !allNames.has(a.name) && a.category === targetActivity?.category)
                ?? alternatives.find(a => !allNames.has(a.name));

            if (!targetActivity) {
                return {
                    id: event.id, sourceEventId: event.id, type: 'crowd_report',
                    title: 'Activity Already Completed',
                    reason: 'That activity has already been visited. No changes needed.',
                    explanation: 'Completed activities are locked and cannot be re-scheduled.',
                    impact: { resilienceDelta: 0, delayMinutes: 0, activitiesPreserved: activities.length },
                    action: 'reorder', newOrder: [...doneIds, ...pendingIds], willCreateVersion: nextVersion,
                };
            }
            if (!alt) {
                const without = pending.filter(a => a.id !== p.activityId);
                return {
                    id: event.id, sourceEventId: event.id, type: 'crowd_report',
                    title: 'Crowd Avoided — Later Visit',
                    reason: `${targetActivity.name} is very crowded now. I've moved your visit to later in the day.`,
                    explanation: 'Peak crowd hours are usually 11am–2pm.',
                    impact: { resilienceDelta: 7, delayMinutes: 0, activitiesPreserved: activities.length },
                    action: 'reorder', newOrder: makeOrder([...without, targetActivity]), willCreateVersion: nextVersion,
                };
            }
            return {
                id: event.id, sourceEventId: event.id, type: 'crowd_report',
                title: 'Crowd Detected — Alternative Found',
                reason: `${targetActivity.name} has high crowds right now. Nearby alternative: ${alt.name}.`,
                explanation: `${alt.name}: ${alt.description.toLowerCase()}`,
                impact: { resilienceDelta: 9, delayMinutes: 15, activitiesPreserved: activities.length },
                action: 'swap', swapTargetId: p.activityId, swapAlternative: alt, willCreateVersion: nextVersion,
            };
        }
        case 'weather': {
            const outdoorPending = pending.filter(a => a.category === 'attraction');
            const outdoorPendingIds = new Set(outdoorPending.map(a => a.id));
            const indoorFirst = [
                ...pending.filter(a => !outdoorPendingIds.has(a.id)),
                ...pending.filter(a => outdoorPendingIds.has(a.id)),
            ];
            return {
                id: event.id, sourceEventId: event.id, type: 'weather',
                title: 'Rain Recovery — Indoor First',
                reason: `Heavy rain until 3 PM. I've reordered your upcoming ${pending.length} activities — indoor stops first, outdoor later.`,
                explanation: 'Completed activities are locked.',
                impact: { resilienceDelta: 14, delayMinutes: 45, activitiesPreserved: activities.length },
                action: 'reorder', newOrder: makeOrder(indoorFirst), willCreateVersion: nextVersion,
            };
        }
    }
    return {
        id: event.id, sourceEventId: event.id, type: 'manual_edit' as const,
        title: 'Manual Edit', reason: 'User authored', explanation: '',
        impact: { resilienceDelta: 0, delayMinutes: 0, activitiesPreserved: activities.length },
        action: 'reorder' as const, newOrder: activities.map(a => a.id), willCreateVersion: nextVersion,
    };
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function SimulationPage() {
    const navigate = useNavigate();

    // ── Load shared state from storage ──────────────────────────────────────
    const storedQuery = sessionStorage.getItem('travaultQuery') ?? 'Trip to Chennai';

    // Read travel style from intent (set during plan generation)
    const travelStyle = useMemo(() => {
        try {
            const intent = JSON.parse(sessionStorage.getItem('travault_intent') || '{}');
            return (intent.travel_style as string) ?? 'default';
        } catch { return 'default'; }
    }, []);

    const storedPlan = useMemo(() => {
        const saved = sessionStorage.getItem('travault_plan');
        if (saved) {
            try { return JSON.parse(saved); }
            catch (e) { console.error('Failed to parse stored plan', e); }
        }
        return null;
    }, []);

    const { cityName, center, days } = useMemo(() => {
        // Use stored plan or generate mock one
        const basePlan = storedPlan || generateItinerary(storedQuery, undefined, travelStyle);

        // Enrich all days with transport info if missing or needs update
        const enrichedDays = basePlan.days.map((d: Day) => ({
            ...d,
            activities: enrichActivitiesWithTransport(d.activities, travelStyle)
        }));

        return { cityName: basePlan.cityName, center: basePlan.center, days: enrichedDays };
    }, [storedPlan, storedQuery, travelStyle]);

    // ── Core state ───────────────────────────────────────────────────────────
    const [activeDay, setActiveDay] = useState(0);
    const [activeActIdx, setActiveActIdx] = useState(0);
    const [rainMode, setRainMode] = useState(false);
    const [showWhatIf, setShowWhatIf] = useState(false);
    const [workingActivities, setWorkingActivities] = useState<Activity[]>([]);
    const [proposal, setProposal] = useState<AIProposal | null>(null);
    const [versions, setVersions] = useState<ItineraryVersion[]>([]);
    const [crowdReportedIds, setCrowdReportedIds] = useState<Set<string>>(new Set());
    const [etaDriftMinutes, setEtaDriftMinutes] = useState<number>(0);

    // ── Feature 1: Day-locking ───────────────────────────────────────────────
    const todayISO = new Date().toISOString().split('T')[0];

    // State for day reviews (for locking logic)
    const [reviews, setReviews] = useState<EndOfDayReview[]>(() => {
        const stored = sessionStorage.getItem('travault_reviews');
        return stored ? JSON.parse(stored) : [];
    });

    const handleReviewSubmit = (review: EndOfDayReview) => {
        const newReviews = [...reviews, review];
        setReviews(newReviews);
        sessionStorage.setItem('travault_reviews', JSON.stringify(newReviews));
        setShowEndOfDayReview(false);
        // Auto-navigate to next day if it exists and was unlocked by this review
        if (activeDay < days.length - 1) {
            setActiveDay(activeDay + 1);
        }
    };

    const currentProgressionIdx = useMemo(() => {
        // The day the user is currently "on" live.
        // It's the first day index i that has NOT been reviewed yet.
        for (let i = 0; i < days.length; i++) {
            const reviewed = reviews.some(r => r.dayIndex === i);
            if (!reviewed) return i;
        }
        return days.length - 1;
    }, [days.length, reviews]);

    const isExploring = activeDay > currentProgressionIdx;

    const lockedDays = useMemo(() => {
        const locked = new Set<number>();
        for (let i = 1; i < days.length; i++) {
            if (i > currentProgressionIdx) locked.add(i);
        }
        return locked;
    }, [days.length, currentProgressionIdx]);

    const dayStatus = useMemo(() => {
        const dayDate = days[activeDay]?.fullDate;
        if (!dayDate) return 'live';
        if (dayDate < todayISO) return 'past';
        if (dayDate > todayISO) return 'upcoming';
        return 'live';
    }, [days, activeDay, todayISO]);

    // ── Live Data Sync for Map ──────────────────────────────────────────────
    // Ensure the map sees the edited state (workingActivities) for the current day,
    // but the original state for other days, so the whole trip remains visible.
    const displayDays = useMemo(() => {
        return days.map((day: Day, idx: number) => {
            if (idx === activeDay && workingActivities.length > 0) {
                return { ...day, activities: workingActivities };
            }
            return day;
        });
    }, [days, activeDay, workingActivities]);

    // ── Feature 2: Trip start confirmation ──────────────────────────────────
    const [tripStartConfirmed, setTripStartConfirmed] = useState(false);
    const [showTripStartModal, setShowTripStartModal] = useState(false);
    const tripStartCheckedRef = useRef(false);

    // Sync trip start status with activeDay
    useEffect(() => {
        const confirmed = sessionStorage.getItem(`sim_trip_started_day${activeDay}`) === 'true';
        setTripStartConfirmed(confirmed);
        tripStartCheckedRef.current = false; // Reset check on day change
        setShowTripStartModal(false);
    }, [activeDay]);

    // Evaluate whether to show the trip-start modal
    useEffect(() => {
        if (tripStartCheckedRef.current || tripStartConfirmed || dayStatus !== 'live' || isExploring) return;
        const currentActs = workingActivities.length > 0 ? workingActivities : (days[activeDay]?.activities ?? []);
        if (currentActs.length === 0) return;

        const firstActMins = timeToMinutes(currentActs[0].time);
        const now = new Date();
        const nowMins = now.getHours() * 60 + now.getMinutes();

        if (nowMins >= firstActMins) {
            tripStartCheckedRef.current = true;
            setShowTripStartModal(true);
        } else {
            // Schedule it for exactly when the first activity starts
            const waitMs = (firstActMins - nowMins) * 60_000 - now.getSeconds() * 1000;
            const timer = setTimeout(() => {
                tripStartCheckedRef.current = true;
                setShowTripStartModal(true);
            }, waitMs);
            return () => clearTimeout(timer);
        }
    }, [dayStatus, tripStartConfirmed, workingActivities, days, activeDay]);

    const handleTripStartConfirm = useCallback(() => {
        setShowTripStartModal(false);
        setTripStartConfirmed(true);
        sessionStorage.setItem(`sim_trip_started_day${activeDay}`, 'true');
    }, [activeDay]);

    const handleTripStartDelay = useCallback((mins: number) => {
        setShowTripStartModal(false);
        // Re-check after the delay
        const timer = setTimeout(() => {
            tripStartCheckedRef.current = false;
        }, mins * 60_000);
        return () => clearTimeout(timer);
    }, []);

    // ── Feature 3: Per-spot arrival toasts ───────────────────────────────────
    const [spotToasts, setSpotToasts] = useState<SpotToast[]>([]);

    const handleSpotArrival = useCallback((activity: Activity, idx: number) => {
        const toast: SpotToast = { id: `toast-${activity.id}-${Date.now()}`, activity, idx };
        setSpotToasts(prev => [...prev, toast]);
        // Auto-dismiss after 8 seconds
        setTimeout(() => {
            setSpotToasts(prev => prev.filter(t => t.id !== toast.id));
        }, 8000);
    }, []);

    // ── Feature 4: End-of-day review ─────────────────────────────────────────
    const [showEndOfDayReview, setShowEndOfDayReview] = useState(false);
    const eodCheckedRef = useRef(false);

    const currentActivities = workingActivities.length > 0 ? workingActivities : (days[activeDay]?.activities ?? []);

    // Detect end of day: activeActIdx has passed the last activity
    useEffect(() => {
        if (eodCheckedRef.current) return;
        if (dayStatus === 'live' && tripStartConfirmed && currentActivities.length > 0) {
            if (activeActIdx >= currentActivities.length) {
                eodCheckedRef.current = true;
                setShowEndOfDayReview(true);
            }
        }
    }, [activeActIdx, currentActivities.length, dayStatus, tripStartConfirmed]);

    const handleEndOfDayReviewSubmit = useCallback((review: EndOfDayReview) => {
        if (isExploring) return; // Safety
        handleReviewSubmit(review); // Use the new centralized handler
        // If user requested changes, open the what-if panel
        if (review.changeRequested) setShowWhatIf(true);
    }, [handleReviewSubmit, isExploring]);

    // ── Real-time journey tracking ────────────────────────────────────────────
    useEffect(() => {
        const calculateActiveIdx = () => {
            if (isExploring || dayStatus === 'upcoming') { setActiveActIdx(-1); return; }
            if (dayStatus === 'past') {
                setActiveActIdx(currentActivities.length > 0 ? currentActivities.length : days[activeDay]?.activities.length ?? 0);
                return;
            }

            const now = new Date();
            const acts = currentActivities;
            if (acts.length === 0) { setActiveActIdx(0); return; }

            let bestIdx = 0;
            for (let i = 0; i < acts.length; i++) {
                const act = acts[i];
                const startMins = timeToMinutes(act.time);
                const actStartTime = new Date();
                actStartTime.setHours(Math.floor(startMins / 60), startMins % 60, 0, 0);

                if (now >= actStartTime) {
                    bestIdx = i;
                    // Check if this activity is finished
                    const durMatch = act.duration?.match(/(\d+)\s*(hrs?|hr|min|mins?)/i);
                    let durMins = 90; // default 1.5hr
                    if (durMatch) {
                        const val = parseInt(durMatch[1]);
                        const unit = durMatch[2].toLowerCase();
                        durMins = unit.startsWith('h') ? val * 60 : val;
                    }
                    const actEndTime = new Date(actStartTime.getTime() + durMins * 60_000);

                    // If it's the last activity and it's finished, set idx to length
                    if (i === acts.length - 1 && now >= actEndTime) {
                        bestIdx = acts.length;
                    }
                } else {
                    break;
                }
            }
            setActiveActIdx(bestIdx);
        };
        calculateActiveIdx();
        const interval = setInterval(calculateActiveIdx, 30_000);
        return () => clearInterval(interval);
    }, [workingActivities, days, activeDay, dayStatus, currentActivities]);

    // Initialise/swap workingActivities when day changes
    useEffect(() => {
        if (days[activeDay]) {
            setWorkingActivities(days[activeDay].activities);
            setVersions([]);
            setProposal(null);
            setRainMode(false);
            setEtaDriftMinutes(0);
            eodCheckedRef.current = false;
            tripStartCheckedRef.current = false;
            const confirmed = sessionStorage.getItem(`sim_trip_started_day${activeDay}`) === 'true';
            setTripStartConfirmed(confirmed);
        }
    }, [activeDay, days]);

    const disruptedIds = useMemo(() => new Set<string>(), []);

    // ── Central disruption dispatcher (AI-powered) ─────────────────────────
    const [aiThinking, setAiThinking] = useState(false);

    const callAIReplan = useCallback(async (event: DisruptionEvent) => {
        // Optimistic UI state updates
        if (event.type === 'transit_delay') {
            const p = event.payload as TransitDelayPayload;
            setEtaDriftMinutes(p.etaDriftMins);
        }
        if (event.type === 'crowd_report') {
            const p = event.payload as CrowdReportPayload;
            setCrowdReportedIds(prev => new Set([...prev, p.activityId]));
        }

        setAiThinking(true);

        // Build a human-readable disruption detail string for the prompt
        let disruptionDetails = '';
        if (event.type === 'late_start') {
            const p = event.payload as LateStartPayload;
            disruptionDetails = `Started ${p.delayMins} min late (planned ${p.plannedStart}, actual ${p.actualStart})`;
        } else if (event.type === 'transit_delay') {
            const p = event.payload as TransitDelayPayload;
            disruptionDetails = `Transit delayed by ${p.etaDriftMins} min`;
        } else if (event.type === 'crowd_report') {
            const p = event.payload as CrowdReportPayload;
            const act = currentActivities.find((a: Activity) => a.id === p.activityId);
            disruptionDetails = `Heavy crowds reported at ${act?.name ?? p.activityId}`;
        } else if (event.type === 'weather') {
            disruptionDetails = 'Rain / bad weather — prefer indoor activities';
        }

        try {
            const result = await api.aiReplan({
                activities: currentActivities,
                disruptionType: event.type,
                disruptionDetails,
                travelStyle,
                cityName,
                activeActIdx,
            }) as {
                reorderedActivities: Activity[];
                pendingReorderedIds: string[];
                reason: string;
                explanation: string;
                resilienceDelta: number;
                usedAI: boolean;
            };

            const aiProposal: AIProposal = {
                id: event.id,
                sourceEventId: event.id,
                type: event.type,
                title: result.usedAI ? '🤖 AI Re-Plan' : '⚡ Smart Re-Plan',
                reason: result.reason,
                explanation: result.explanation,
                impact: {
                    resilienceDelta: result.resilienceDelta,
                    delayMinutes: event.type === 'transit_delay'
                        ? (event.payload as TransitDelayPayload).etaDriftMins
                        : event.type === 'late_start'
                            ? (event.payload as LateStartPayload).delayMins
                            : 0,
                    activitiesPreserved: currentActivities.length,
                },
                action: 'reorder',
                newOrder: [...currentActivities.slice(0, activeActIdx).map((a: Activity) => a.id), ...result.pendingReorderedIds],
                // Carry full time-cascaded activities for the compress path
                shiftedActivities: result.reorderedActivities,
                willCreateVersion: versions.length + 2,
            } as AIProposal & { shiftedActivities: Activity[] };

            setProposal(aiProposal);
        } catch (err) {
            console.warn('[callAIReplan] Falling back to deterministic:', err);
            // Deterministic fallback
            const fallback = buildProposal(event, currentActivities, versions, cityName, activeActIdx);
            setProposal(fallback);
        } finally {
            setAiThinking(false);
        }
    }, [currentActivities, versions, cityName, activeActIdx, travelStyle]);

    const handleRainToggle = useCallback((val: boolean) => {
        setRainMode(val);
        if (!val) setProposal(null);
    }, []);

    // ── Human-in-the-loop: Accept ─────────────────────────────────────────────
    const handleAccept = useCallback((accepted: AIProposal) => {
        setProposal(null);
        let nextActivities: Activity[] = [...currentActivities];

        if (accepted.action === 'reorder' && accepted.newOrder) {
            // Priority 1: Use full time-shifted activities if provided (AI-led)
            const shifted = (accepted as AIProposal & { shiftedActivities?: Activity[] }).shiftedActivities;
            if (shifted && shifted.length > 0) {
                nextActivities = shifted;
            } else {
                // Priority 2: Reconstruct from IDs and cascade (Manual/Fallback-led)
                const ordered = accepted.newOrder
                    .map(id => currentActivities.find((a: Activity) => a.id === id))
                    .filter(Boolean) as Activity[];
                nextActivities = cascadeTimesFromIdx(ordered, 0, travelStyle);
            }
        } else if (accepted.action === 'swap' && accepted.swapTargetId && accepted.swapAlternative) {
            const swapped = currentActivities.map((a: Activity) =>
                a.id === accepted.swapTargetId
                    ? { ...a, name: accepted.swapAlternative!.name, description: accepted.swapAlternative!.description, coords: accepted.swapAlternative!.coords }
                    : a
            );
            nextActivities = swapped;
            setCrowdReportedIds(prev => { const next = new Set(prev); next.delete(accepted.swapTargetId!); return next; });
        } else if (accepted.action === 'compress') {
            // Apply time-shifted activities produced by buildProposal
            const shifted = (accepted as AIProposal & { shiftedActivities?: Activity[] }).shiftedActivities;
            if (shifted && shifted.length > 0) {
                nextActivities = shifted;
            }
        }

        // Always re-enrich transport connectors after any accepted change
        setWorkingActivities(enrichActivitiesWithTransport(nextActivities, travelStyle));

        const newVersion: ItineraryVersion = {
            version: versions.length + 2,
            acceptedAt: new Date().toISOString(),
            reason: accepted.reason.slice(0, 80),
            resilienceScore: 90 + (accepted.impact.resilienceDelta - 14),
            disruptionType: accepted.type,
            snapshot: [...currentActivities],
        };
        setVersions(prev => [...prev, newVersion]);
        if (accepted.type === 'transit_delay') setEtaDriftMinutes(0);
        if (accepted.type === 'weather') setRainMode(false);
    }, [currentActivities, versions, travelStyle]);

    const handleReject = useCallback(() => setProposal(null), []);

    const handleManualEdit = useCallback((orderedIds: string[]) => {
        setProposal(null);
        const ordered = orderedIds.map(id => currentActivities.find((a: Activity) => a.id === id)).filter(Boolean) as Activity[];
        // Re-enrich and cascade times for the custom order
        const cascaded = cascadeTimesFromIdx(ordered, 0, travelStyle);
        setWorkingActivities(cascaded);
        const newVersion: ItineraryVersion = {
            version: versions.length + 2,
            acceptedAt: new Date().toISOString(),
            reason: 'Custom reorder by user',
            resilienceScore: 100,
            disruptionType: 'manual_edit',
            snapshot: [...cascaded],
        };
        setVersions(prev => [...prev, newVersion]);
    }, [currentActivities, versions, travelStyle]);

    // ── Spot inline editor ────────────────────────────────────────────────────
    const [spotEditing, setSpotEditing] = useState<Activity | null>(null);

    const handleSpotEdit = useCallback((updated: Activity) => {
        setSpotEditing(null);
        const idx = currentActivities.findIndex((a: Activity) => a.id === updated.id);
        if (idx < 0) return;
        const next = [...currentActivities];
        next[idx] = updated;
        // Cascade from this spot forward
        const cascaded = cascadeTimesFromIdx(next, idx, travelStyle);
        setWorkingActivities(cascaded);
        const newVersion: ItineraryVersion = {
            version: versions.length + 2,
            acceptedAt: new Date().toISOString(),
            reason: `Edited "${updated.name}" — ${updated.time}, ${updated.duration}`,
            resilienceScore: 95,
            disruptionType: 'manual_edit',
            snapshot: [...cascaded],
        };
        setVersions(prev => [...prev, newVersion]);
    }, [currentActivities, versions, travelStyle]);

    const handleSpotDelete = useCallback((id: string) => {
        setSpotEditing(null);
        const idx = currentActivities.findIndex((a: Activity) => a.id === id);
        if (idx < 0) return;
        const next = currentActivities.filter((a: Activity) => a.id !== id);
        // Cascade from the spot that now occupies this index
        const cascaded = cascadeTimesFromIdx(next, Math.max(0, idx - 1), travelStyle);
        setWorkingActivities(cascaded);
        const newVersion: ItineraryVersion = {
            version: versions.length + 2,
            acceptedAt: new Date().toISOString(),
            reason: `Removed spot from itinerary`,
            resilienceScore: 88,
            disruptionType: 'manual_edit',
            snapshot: [...cascaded],
        };
        setVersions(prev => [...prev, newVersion]);
    }, [currentActivities, versions, travelStyle]);

    // Load judge disruptions from sessionStorage
    useEffect(() => {
        const saved = sessionStorage.getItem('simDisruptions');
        if (saved) {
            try {
                const config = JSON.parse(saved);
                if (config.rain) handleRainToggle(true);
            } catch (e) { console.error('Disruption parse error', e); }
        }
    }, []); // eslint-disable-line

    const day = days[activeDay];
    const nextDay = days[activeDay + 1] ?? null;
    const firstActivity = currentActivities[0];

    return (
        <div className="sim-root">

            {/* Components for Real-Time Experience */}
            {!isExploring && (
                <>
                    <SpotNotifier
                        activities={currentActivities}
                        dayStatus={dayStatus}
                        tripStartConfirmed={tripStartConfirmed}
                        onSpotArrival={handleSpotArrival}
                    />
                    {showTripStartModal && firstActivity && (
                        <TripStartModal
                            firstActivity={firstActivity}
                            plannedTimeLabel={firstActivity.time}
                            onConfirm={handleTripStartConfirm}
                            onDelay={handleTripStartDelay}
                        />
                    )}
                    {showEndOfDayReview && (
                        <EndOfDayReviewModal
                            dayIndex={activeDay}
                            dayLabel={day?.label ?? `Day ${activeDay + 1}`}
                            nextDay={activeDay < days.length - 1 ? days[activeDay + 1] : null}
                            onSubmit={handleEndOfDayReviewSubmit}
                            onClose={() => setShowEndOfDayReview(false)}
                        />
                    )}
                </>
            )}

            {/* ── Floating Spot Toasts ─────────────────────────────────── */}
            <div className="sim-toast-stack">
                {spotToasts.map(toast => (
                    <div key={toast.id} className="sim-spot-toast">
                        <span className="sim-spot-toast-icon">🗺️</span>
                        <div className="sim-spot-toast-body">
                            <p className="sim-spot-toast-title">Time to head to {toast.activity.name}!</p>
                            <p className="sim-spot-toast-sub">
                                {toast.activity.time}
                                {toast.activity.duration ? ` · ${toast.activity.duration}` : ''}
                                {toast.activity.transport_to_next
                                    ? ` · Next: ${toast.activity.transport_to_next}`
                                    : ''}
                            </p>
                        </div>
                        <button
                            className="sim-spot-toast-close"
                            onClick={() => setSpotToasts(prev => prev.filter(t => t.id !== toast.id))}
                        >✕</button>
                    </div>
                ))}
            </div>

            {/* ── Top nav ─────────────────────────────────────────────────── */}
            <header className="sim-topbar">
                <button className="sim-back" onClick={() => navigate('/itinerary')}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Back
                </button>

                <div className="sim-topbar-title">
                    {dayStatus === 'live' ? (
                        <div className="sim-live-pill"><span className="sim-live-dot" />LIVE</div>
                    ) : dayStatus === 'upcoming' ? (
                        <div className="sim-upcoming-pill">UPCOMING</div>
                    ) : (
                        <div className="sim-past-pill">COMPLETE</div>
                    )}
                    <span className="sim-dest">{cityName}</span>
                    <DayTabs
                        days={days}
                        active={activeDay}
                        onChange={setActiveDay}
                        lockedDays={lockedDays}
                    />
                    {versions.length > 0 && (
                        <span className="sim-version-pill">v{versions.length + 1}</span>
                    )}
                </div>

                <button
                    className={`sim-judge-btn ${showWhatIf ? 'active' : ''}`}
                    onClick={() => setShowWhatIf(!showWhatIf)}
                    title="What-If Disruption Analysis"
                >
                    {aiThinking ? (
                        <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="sim-ai-spin" />
                            AI Thinking…
                        </span>
                    ) : (
                        <>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            What If Disrupt
                        </>
                    )}
                </button>
            </header>

            {/* ── Body ────────────────────────────────────────────────────── */}
            <div className="sim-body">

                {/* ── Sidebar ─────────────────────────────────────────── */}
                <aside className="sim-sidebar">

                    {/* Journey Readiness — only if live & not yet confirmed & no start modal */}
                    {dayStatus === 'live' && !tripStartConfirmed && !showTripStartModal && (
                        <div className="sim-readiness-card">
                            <div className="sim-readiness-icon">☀️</div>
                            <div className="sim-readiness-content">
                                <h4>Ready to head out?</h4>
                                <p>Your first stop, {firstActivity?.name}, is planned for {firstActivity?.time}.</p>
                                <div className="sim-readiness-actions">
                                    <button
                                        className="sim-readiness-btn sim-readiness-btn--ready"
                                        onClick={handleTripStartConfirm}
                                    >
                                        I'm Ready
                                    </button>
                                    <button
                                        className="sim-readiness-btn sim-readiness-btn--late"
                                        onClick={() => setShowWhatIf(true)}
                                    >
                                        Running Late
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Stats */}
                    <div className="sim-gauge-card">
                        <div className="sim-stats-row">
                            <div className="sim-stat">
                                <span className="sim-stat-val">{currentActivities.length}</span>
                                <span className="sim-stat-label">Activities</span>
                            </div>
                            <div className="sim-stat-divider" />
                            <div className="sim-stat">
                                <span className="sim-stat-val" style={{ color: rainMode ? '#F87171' : '#22D3EE' }}>
                                    {rainMode ? 'Rain' : 'Clear'}
                                </span>
                                <span className="sim-stat-label">Weather</span>
                            </div>
                            <div className="sim-stat-divider" />
                            <div className="sim-stat">
                                <span className="sim-stat-val" style={{ color: '#a78bfa' }}>{versions.length + 1}</span>
                                <span className="sim-stat-label">Version</span>
                            </div>
                        </div>
                    </div>

                    {/* Timeline */}
                    <nav className="sim-timeline-section">
                        <p className="sim-section-label">Real-time Timeline</p>
                        <div className="sim-timeline-scroll">
                            <LiveTimeline
                                activities={currentActivities}
                                activeIdx={activeActIdx}
                                rainMode={rainMode}
                                disruptedIds={disruptedIds}
                                crowdReportedIds={crowdReportedIds}
                                etaDriftMinutes={etaDriftMinutes}
                                versions={versions}
                                showTransport={true}
                                onEditSpot={setSpotEditing}
                            />
                        </div>
                    </nav>

                    <VersionHistory versions={versions} />
                </aside>

                {/* ── Map ─────────────────────────────────────────────── */}
                <main className="sim-map-panel">
                    <SimulationMap
                        allDays={displayDays}
                        activeDayIdx={activeDay}
                        activeIdx={activeActIdx}
                        rainMode={rainMode}
                        disruptedIds={disruptedIds}
                    />

                    {/* Preview Mode Banner */}
                    {isExploring && (
                        <div className="sim-rain-banner" style={{ background: 'rgba(167, 139, 250, 0.15)', borderColor: 'rgba(167, 139, 250, 0.3)', top: '100px' }}>
                            <span className="sim-rain-icon">🔍</span>
                            Exploration Mode — This is a preview of {days[activeDay]?.label}. Return to {days[currentProgressionIdx]?.label} to resume live tracking.
                        </div>
                    )}

                    {rainMode && !proposal && (
                        <div className="sim-rain-banner">
                            <span className="sim-rain-icon">🌧</span>
                            Heavy Rain active — AI suggestion pending
                        </div>
                    )}
                    {etaDriftMinutes > 0 && !proposal && (
                        <div className="sim-rain-banner" style={{ background: '#6c8fff22', borderColor: '#6c8fff44' }}>
                            <span className="sim-rain-icon">🚌</span>
                            Transit delayed +{etaDriftMinutes} min — AI suggestion pending
                        </div>
                    )}

                    {/* Upcoming day lock overlay */}
                    {dayStatus === 'upcoming' && (
                        <div className="sim-day-lock-overlay">
                            <div className="sim-day-lock-card">
                                <span className="sim-day-lock-icon">🔒</span>
                                <h3>{day?.label} is not here yet</h3>
                                <p>
                                    This day begins on <strong>{day?.date}</strong>.
                                    Come back then to go live!
                                </p>
                            </div>
                        </div>
                    )}
                </main>

                {/* ── Right panel: Disruption Controls ──────────────── */}
                {showWhatIf && (
                    <aside className="sim-right-panel">
                        {aiThinking && (
                            <div className="sim-thinking-banner">
                                <span className="sim-ai-spin" />
                                <span>AI is calculating an optimal re-plan...</span>
                            </div>
                        )}
                        <DisruptionPanel
                            activities={currentActivities}
                            activeActIdx={activeActIdx}
                            rainMode={rainMode}
                            hasActivePendingProposal={proposal !== null}
                            onDisruption={callAIReplan}
                            onRainToggle={handleRainToggle}
                        />
                    </aside>
                )}
            </div>

            {/* ── AI Proposal Modal (human-in-the-loop) ───────────────────── */}
            {proposal && (
                <AIProposalModal
                    proposal={proposal}
                    currentActivities={currentActivities}
                    activeActIdx={activeActIdx}
                    onAccept={handleAccept}
                    onReject={handleReject}
                    onManualEdit={handleManualEdit}
                />
            )}

            {/* ── Inline Spot Edit Modal ───────────────────────────────────── */}
            {spotEditing && (
                <SpotEditModal
                    activity={spotEditing}
                    onSave={handleSpotEdit}
                    onDelete={handleSpotDelete}
                    onClose={() => setSpotEditing(null)}
                />
            )}
        </div>
    );
}
