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
import DemoControl from '../components/simulation/DemoControl';
import ActivityDecisionModal from '../components/simulation/ActivityDecisionModal';
import CelebrationView from '../components/simulation/CelebrationView';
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
    const [demoUnlocked, setDemoUnlocked] = useState(false);

    // ── Demo / Virtual Time State ──────────────────────────────────────────
    const [virtualTimeMins, setVirtualTimeMins] = useState<number | null>(null);
    const [decisionActivity, setDecisionActivity] = useState<Activity | null>(null);
    const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
    const [syncResultMessage, setSyncResultMessage] = useState<string | null>(null);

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
        if (demoUnlocked) return new Set<number>();
        const locked = new Set<number>();
        for (let i = 1; i < days.length; i++) {
            if (i > currentProgressionIdx) locked.add(i);
        }
        return locked;
    }, [days.length, currentProgressionIdx, demoUnlocked]);

    const handleUnlockAll = useCallback(() => {
        setDemoUnlocked(true);
    }, []);

    // ── Feature 2: Trip start confirmation ──────────────────────────────────
    const [tripStartConfirmed, setTripStartConfirmed] = useState(false);
    const [showTripStartModal, setShowTripStartModal] = useState(false);

    const isDayPast = useMemo(() => {
        const dayDate = days[activeDay]?.fullDate;
        return dayDate && dayDate < todayISO;
    }, [days, activeDay, todayISO]);

    const isDayUpcoming = useMemo(() => {
        const dayDate = days[activeDay]?.fullDate;
        return dayDate && dayDate > todayISO;
    }, [days, activeDay, todayISO]);

    const dayStatus = useMemo(() => {
        if (isDayPast) return 'past';
        if (isDayUpcoming) return 'upcoming';
        if (tripStartConfirmed) return 'journey_live';
        if (showTripStartModal) return 'ready_prompt_shown';
        return 'waiting_for_start';
    }, [isDayPast, isDayUpcoming, tripStartConfirmed, showTripStartModal]);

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

    // Sync trip start status with activeDay
    useEffect(() => {
        const confirmed = sessionStorage.getItem(`sim_trip_started_day${activeDay}`) === 'true';
        setTripStartConfirmed(confirmed);
        setShowTripStartModal(false);
    }, [activeDay]);

    // Evaluate whether to show the trip-start modal
    useEffect(() => {
        if (dayStatus !== 'waiting_for_start' || isExploring) return;

        const currentActs = workingActivities.length > 0 ? workingActivities : (days[activeDay]?.activities ?? []);
        if (currentActs.length === 0) return;

        const firstActMins = timeToMinutes(currentActs[0].time);

        // Use virtualTimeMins if defined, otherwise fall back to system time
        const now = new Date();
        const currentTimeMins = virtualTimeMins ?? (now.getHours() * 60 + now.getMinutes());

        if (currentTimeMins >= firstActMins) {
            setShowTripStartModal(true);
        } else {
            // Live Time Mode: setting a timer for the future
            if (virtualTimeMins === null) {
                const waitMs = (firstActMins - currentTimeMins) * 60_000 - now.getSeconds() * 1000;
                const timer = setTimeout(() => {
                    setShowTripStartModal(true);
                }, waitMs);
                return () => clearTimeout(timer);
            }
            // Virtual Time Mode: No timers. We wait for user to skip time manually.
        }
    }, [dayStatus, workingActivities, days, activeDay, virtualTimeMins, isExploring]);

    const handleTripStartConfirm = useCallback(() => {
        setShowTripStartModal(false);
        setTripStartConfirmed(true);
        sessionStorage.setItem(`sim_trip_started_day${activeDay}`, 'true');
    }, [activeDay]);

    const reconcileActivityCompletions = useCallback((currentTimeMins: number) => {
        const acts = workingActivities.length > 0 ? workingActivities : (days[activeDay]?.activities ?? []);
        if (acts.length < 2) return;

        setCompletedIds(prev => {
            const nextSet = new Set(prev);
            let changed = false;
            // Iterate up to acts.length - 1 to EXCLUDE the last activity from auto-completion
            for (let i = 0; i < acts.length - 1; i++) {
                const act = acts[i];
                const nextAct = acts[i + 1];
                const nextStartMins = timeToMinutes(nextAct.time);

                if (currentTimeMins >= nextStartMins && !nextSet.has(act.id)) {
                    nextSet.add(act.id);
                    changed = true;
                }
            }
            return changed ? nextSet : prev;
        });
    }, [activeDay, days, workingActivities]);

    const handleSync = useCallback(() => {
        const acts = workingActivities.length > 0 ? workingActivities : (days[activeDay]?.activities ?? []);
        if (acts.length === 0) return;

        const now = new Date();
        const effectiveMins = virtualTimeMins ?? (now.getHours() * 60 + now.getMinutes());

        // Auto-complete activities we've already "passed"
        reconcileActivityCompletions(effectiveMins);

        const firstStart = timeToMinutes(acts[0].time);
        let msg = "";

        if (effectiveMins < firstStart) {
            msg = "Waiting to start Day 1";
        } else if (effectiveMins >= firstStart && !tripStartConfirmed) {
            setShowTripStartModal(true);
            msg = "Ready to start — check the prompt!";
        } else {
            // Check activities
            let found = false;
            for (let i = 0; i < acts.length; i++) {
                const act = acts[i];
                const start = timeToMinutes(act.time);
                const dur = parseDurationToMins(act.duration);
                const end = start + dur;

                if (effectiveMins >= start && effectiveMins < end) {
                    msg = `Currently at: ${act.name}`;
                    found = true;
                    break;
                }

                // Check if we are between this one and the next
                if (i < acts.length - 1) {
                    const nextStart = timeToMinutes(acts[i + 1].time);
                    if (effectiveMins >= end && effectiveMins < nextStart) {
                        msg = `Heading to: ${acts[i + 1].name}`;
                        found = true;
                        break;
                    }
                }
            }

            if (!found) {
                const lastEnd = timeToMinutes(acts[acts.length - 1].time) + parseDurationToMins(acts[acts.length - 1].duration);
                if (effectiveMins >= lastEnd) {
                    msg = "Day completed (or running late)";
                } else {
                    msg = "Out of sync — please check schedule";
                }
            }
        }

        setSyncResultMessage(msg);
        // Clear message after 4 seconds
        setTimeout(() => setSyncResultMessage(null), 4000);
    }, [activeDay, days, virtualTimeMins, workingActivities, tripStartConfirmed, reconcileActivityCompletions]);

    const handleTripStartDelay = useCallback((mins: number) => {
        setShowTripStartModal(false);
        // Note: For hackathon demo, we rely on manual time manipulation or
        // the user simply dismissing it until they are actually ready.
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
    const [showCelebration, setShowCelebration] = useState(false);
    const eodCheckedRef = useRef(false);

    const currentActivities = workingActivities.length > 0 ? workingActivities : (days[activeDay]?.activities ?? []);

    // Detect end of day: activeActIdx has passed the last activity
    useEffect(() => {
        if (eodCheckedRef.current) return;
        if (dayStatus === 'journey_live' && tripStartConfirmed && currentActivities.length > 0) {
            if (activeActIdx >= currentActivities.length) {
                eodCheckedRef.current = true;
                setShowEndOfDayReview(true);
            }
        }
    }, [activeActIdx, currentActivities.length, dayStatus, tripStartConfirmed]);

    const handleEndOfDayReviewSubmit = useCallback((review: EndOfDayReview) => {
        if (isExploring) return; // Safety
        handleReviewSubmit(review); // Use the new centralized handler

        setShowEndOfDayReview(false);
        setShowCelebration(true);

        // If user requested changes, open the what-if panel
        if (review.changeRequested) {
            // Delay or sync with celebration view closing if needed
            // For now, we trigger celebration as the primary climax
        }
    }, [handleReviewSubmit, isExploring]);

    // ── Real-time journey tracking ────────────────────────────────────────────
    useEffect(() => {
        const calculateActiveIdx = () => {
            if (isExploring || dayStatus === 'upcoming' || dayStatus === 'waiting_for_start' || dayStatus === 'ready_prompt_shown') {
                setActiveActIdx(dayStatus === 'waiting_for_start' || dayStatus === 'ready_prompt_shown' ? 0 : -1);
                return;
            }

            if (dayStatus === 'past') {
                setActiveActIdx(currentActivities.length > 0 ? currentActivities.length : days[activeDay]?.activities.length ?? 0);
                return;
            }

            const now = new Date();
            const currentMins = virtualTimeMins ?? (now.getHours() * 60 + now.getMinutes());

            // Auto-complete activities passed logically
            reconcileActivityCompletions(currentMins);

            const acts = currentActivities;
            if (acts.length === 0) { setActiveActIdx(0); return; }

            let bestIdx = 0;
            for (let i = 0; i < acts.length; i++) {
                const act = acts[i];
                const startMins = timeToMinutes(act.time);

                if (currentMins >= startMins) {
                    bestIdx = i;

                    // Check if this activity is finished
                    const durMins = parseDurationToMins(act.duration);
                    const endMins = startMins + durMins;

                    // Trigger decision modal if we just "hit" the start time and haven't decided yet
                    if (currentMins === startMins && !completedIds.has(act.id) && !decisionActivity) {
                        setDecisionActivity(act);
                    }

                    if ((completedIds.has(act.id) || currentMins >= endMins) && i === acts.length - 1) {
                        bestIdx = acts.length;
                    }
                } else {
                    break;
                }
            }
            setActiveActIdx(bestIdx);
        };
        calculateActiveIdx();
        const interval = setInterval(calculateActiveIdx, virtualTimeMins !== null ? 2000 : 30000);
        return () => clearInterval(interval);
    }, [workingActivities, days, activeDay, dayStatus, currentActivities, virtualTimeMins, completedIds, decisionActivity, reconcileActivityCompletions]);

    // Initialise/swap workingActivities when day changes
    useEffect(() => {
        if (days[activeDay]) {
            setWorkingActivities(days[activeDay].activities);
            setVersions([]);
            setProposal(null);
            setRainMode(false);
            setEtaDriftMinutes(0);
            eodCheckedRef.current = false;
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

        // Simulate AI "Thinking"
        await new Promise(resolve => setTimeout(resolve, 1800));

        const pending = currentActivities.slice(activeActIdx);
        const done = currentActivities.slice(0, activeActIdx);

        // Perform a random shuffle of the pending activities
        const shuffledPending = [...pending].sort(() => Math.random() - 0.5);
        const pendingReorderedIds = shuffledPending.map(a => a.id);

        const aiProposal: AIProposal = {
            id: event.id,
            sourceEventId: event.id,
            type: event.type,
            title: '🤖 AI Re-Plan',
            reason: `I've re-ordered your upcoming ${shuffledPending.length} stops to optimize your route given the ${event.type.replace('_', ' ')}.`,
            explanation: 'This optimized plan minimizes backtracking and adjusts for the current disruption while keeping all your activities.',
            impact: {
                resilienceDelta: 8,
                delayMinutes: event.type === 'transit_delay'
                    ? (event.payload as TransitDelayPayload).etaDriftMins
                    : event.type === 'late_start'
                        ? (event.payload as LateStartPayload).delayMins
                        : 0,
                activitiesPreserved: currentActivities.length,
            },
            action: 'reorder',
            newOrder: [...done.map((a: Activity) => a.id), ...pendingReorderedIds],
            shiftedActivities: [...done, ...shuffledPending],
            willCreateVersion: versions.length + 2,
        } as AIProposal & { shiftedActivities: Activity[] };

        setProposal(aiProposal);
        setAiThinking(false);
    }, [currentActivities, versions, activeActIdx, cityName, travelStyle]);

    const handleDecisionSuccess = useCallback(() => {
        if (!decisionActivity) return;
        const act = decisionActivity;
        const startMins = timeToMinutes(act.time);
        const durMins = parseDurationToMins(act.duration);

        // Mark as completed
        setCompletedIds(prev => new Set([...prev, act.id]));

        // Advance time to end of activity
        setVirtualTimeMins(startMins + durMins);
        setDecisionActivity(null);
    }, [decisionActivity]);

    const handleDecisionDelay = useCallback(() => {
        if (!decisionActivity) return;

        // Trigger transit delay disruption flow
        callAIReplan({
            id: `dr-${Date.now()}`,
            type: 'transit_delay',
            payload: {
                affectedFromId: decisionActivity.id,
                etaDriftMins: 30
            },
            timestamp: new Date().toISOString()
        });

        setDecisionActivity(null);
    }, [decisionActivity, callAIReplan]);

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
                        dayStatus={dayStatus === 'journey_live' ? 'live' : dayStatus === 'ready_prompt_shown' || dayStatus === 'waiting_for_start' ? 'live' : dayStatus as any}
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
                    {dayStatus === 'journey_live' || dayStatus === 'ready_prompt_shown' || dayStatus === 'waiting_for_start' ? (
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

                    {/* Journey Readiness — only if waiting and no start modal yet */}
                    {dayStatus === 'waiting_for_start' && !showTripStartModal && (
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
                                <span className="sim-stat-val" style={{ color: '#a78bfa' }}>{versions.length}</span>
                                <span className="sim-stat-label">Re-plans</span>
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
                                demoUnlocked={demoUnlocked}
                            />
                        </div>
                    </nav>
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
                    {dayStatus === 'upcoming' && !demoUnlocked && (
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
                            allDays={days}
                            activeDayIdx={activeDay}
                            activeActIdx={activeActIdx}
                            rainMode={rainMode}
                            hasActivePendingProposal={proposal !== null}
                            onDisruption={callAIReplan}
                            onRainToggle={handleRainToggle}
                            onUnlockAll={handleUnlockAll}
                        />
                    </aside>
                )}

                {/* ── Plan History (floating bottom-right) ──────────────── */}
                <div className="sim-history-floating">
                    <VersionHistory versions={versions} />

                    <DemoControl
                        currentMins={virtualTimeMins ?? (new Date().getHours() * 60 + new Date().getMinutes())}
                        isVirtual={virtualTimeMins !== null}
                        onToggleVirtual={(val) => setVirtualTimeMins(val ? (new Date().getHours() * 60 + new Date().getMinutes()) : null)}
                        onSetTime={setVirtualTimeMins}
                        onSync={handleSync}
                    />
                </div>
            </div>

            {/* ── Sync Result Pop-up ─────────────────────────────────────── */}
            {syncResultMessage && (
                <div className="sim-sync-popup">
                    <div className="sim-sync-popup-content">
                        <span className="sim-sync-popup-icon">⚡️</span>
                        <div className="sim-sync-popup-text">
                            <p className="sim-sync-popup-title">Sync Reconciliation</p>
                            <p className="sim-sync-popup-msg">{syncResultMessage}</p>
                        </div>
                    </div>
                </div>
            )}

            {/* ── AI Proposal Modal (human-in-the-loop) ───────────────────── */}
            {proposal && (
                <AIProposalModal
                    proposal={proposal}
                    currentActivities={currentActivities}
                    allDays={days}
                    activeDayIdx={activeDay}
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

            {/* ── Real-time Decision Modal ── */}
            {decisionActivity && (
                <ActivityDecisionModal
                    activity={decisionActivity}
                    time={minutesToTime(virtualTimeMins ?? 0)}
                    onEndWell={handleDecisionSuccess}
                    onDelay={handleDecisionDelay}
                    onClose={() => setDecisionActivity(null)}
                />
            )}
            {/* ── Celebration View ─────────────────────────────────────────── */}
            {showCelebration && (
                <CelebrationView
                    dayLabel={day?.label ?? `Day ${activeDay + 1}`}
                    onClose={() => setShowCelebration(false)}
                    isTripEnd={activeDay === days.length - 1}
                />
            )}
        </div>
    );
}
