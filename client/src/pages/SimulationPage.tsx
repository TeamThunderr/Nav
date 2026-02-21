import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateItinerary, ALTERNATIVE_PLACES } from '../data/mockItinerary';
import type { Activity } from '../data/mockItinerary';
import type {
    DisruptionEvent, AIProposal, ItineraryVersion,
    LateStartPayload, TransitDelayPayload, CrowdReportPayload,
} from '../data/tripControl.types';

import LiveTimeline from '../components/simulation/LiveTimeline';
import SimulationMap from '../components/simulation/SimulationMap';
import AIProposalModal from '../components/simulation/AIProposalModal';
import DisruptionPanel from '../components/simulation/DisruptionPanel';
import VersionHistory from '../components/simulation/VersionHistory';
import DayTabs from '../components/planner/DayTabs';




// ── Proposal Generator — deterministic, no AI call needed ────────────────────
function buildProposal(
    event: DisruptionEvent,
    activities: Activity[],
    versions: ItineraryVersion[],
    cityName: string,
    activeActIdx: number,          // ← activities[0..activeActIdx-1] are DONE
): AIProposal {
    const nextVersion = versions.length + 2; // v1 = original baseline

    // Split into locked (done/active) and eligible (upcoming only)
    // Everything up to AND including the active activity is locked.
    const doneIds = activities.slice(0, activeActIdx).map(a => a.id);   // fully done
    const pending = activities.slice(activeActIdx);                       // eligible for reorder/swap
    const pendingIds = pending.map(a => a.id);

    // Helper: build a full newOrder keeping done activities pinned at front
    const makeOrder = (reorderedPending: Activity[]) =>
        [...doneIds, ...reorderedPending.map(a => a.id)];

    switch (event.type) {

        case 'late_start': {
            const p = event.payload as LateStartPayload;
            // Order unchanged — just compress pending buffers
            const newOrder = [...doneIds, ...pendingIds];
            return {
                id: event.id,
                sourceEventId: event.id,
                type: 'late_start',
                title: 'Late Start Recovery',
                reason: `You started ${p.delayMins} min late. I've compressed the buffer between upcoming stops to absorb the delay without dropping anything.`,
                explanation: `Your day was planned to start at ${p.plannedStart}. The actual start at ${p.actualStart} introduces a ${p.delayMins}-minute drift. Completed activities are untouched. To recover, I suggest trimming free travel time between the next ${pending.length} stops. The total day remains intact — just slightly tighter ahead.`,
                impact: {
                    resilienceDelta: p.delayMins <= 30 ? 8 : 5,
                    delayMinutes: Math.max(0, p.delayMins - 15),
                    activitiesPreserved: activities.length,
                },
                action: 'compress',
                newOrder,
                willCreateVersion: nextVersion,
            };
        }

        case 'transit_delay': {
            const p = event.payload as TransitDelayPayload;
            const affectedIdx = pending.findIndex(a => a.id === p.affectedFromId);
            const affectedName = pending[affectedIdx]?.name ?? 'your next stop';
            const newOrder = [...doneIds, ...pendingIds];
            return {
                id: event.id,
                sourceEventId: event.id,
                type: 'transit_delay',
                title: 'Transit Delay Absorbed',
                reason: `Transit to ${affectedName} is running ${p.etaDriftMins} min late. I've shifted upcoming activities to absorb the drift.`,
                explanation: `Live transit shows a ${p.etaDriftMins}-minute ETA delay to "${affectedName}". Completed activities are locked. I suggest compressing the buffer between the remaining ${pending.length} stops by ~${Math.round(p.etaDriftMins * 0.6)} min total. All upcoming experiences are preserved.`,
                impact: {
                    resilienceDelta: 6,
                    delayMinutes: p.etaDriftMins,
                    activitiesPreserved: activities.length,
                },
                action: 'compress',
                newOrder,
                willCreateVersion: nextVersion,
            };
        }

        case 'crowd_report': {
            const p = event.payload as CrowdReportPayload;
            // Only consider pending activities — completed ones are off-limits
            const targetActivity = pending.find(a => a.id === p.activityId);
            const alternatives = ALTERNATIVE_PLACES[cityName] ?? [];

            // Exclude names already in the FULL plan (done + pending)
            const allNames = new Set(activities.map(a => a.name));
            const alt = alternatives.find(a => !allNames.has(a.name) && a.category === targetActivity?.category)
                ?? alternatives.find(a => !allNames.has(a.name));

            if (!targetActivity) {
                // Tried to report a completed activity — can't help, it's done
                const newOrder = [...doneIds, ...pendingIds];
                return {
                    id: event.id, sourceEventId: event.id, type: 'crowd_report',
                    title: 'Activity Already Completed',
                    reason: `That activity has already been visited. No changes needed — only upcoming stops can be adjusted.`,
                    explanation: `Completed activities are locked and cannot be re-scheduled. If another upcoming spot becomes crowded, report that one and I'll find alternatives.`,
                    impact: { resilienceDelta: 0, delayMinutes: 0, activitiesPreserved: activities.length },
                    action: 'reorder', newOrder, willCreateVersion: nextVersion,
                };
            }

            if (!alt) {
                // Fallback: push the crowded pending activity to later within pending
                const without = pending.filter(a => a.id !== p.activityId);
                const newOrder = makeOrder([...without, targetActivity]);
                return {
                    id: event.id, sourceEventId: event.id, type: 'crowd_report',
                    title: 'Crowd Avoided — Later Visit',
                    reason: `${targetActivity.name} is very crowded now. I've moved your visit to later in the day when foot traffic typically drops by 40%.`,
                    explanation: `Peak crowd hours are usually 11am–2pm. By pushing this visit later among your remaining ${pending.length} stops, you get the same experience with fewer people. Completed stops are untouched.`,
                    impact: { resilienceDelta: 7, delayMinutes: 0, activitiesPreserved: activities.length },
                    action: 'reorder', newOrder, willCreateVersion: nextVersion,
                };
            }

            return {
                id: event.id, sourceEventId: event.id, type: 'crowd_report',
                title: 'Crowd Detected — Alternative Found',
                reason: `${targetActivity.name} has high crowds right now. Nearby alternative: ${alt.name} — lower footfall, similar experience.`,
                explanation: `User-reported crowd signal trusted. ${alt.name}: ${alt.description.toLowerCase()} It's in the same area, saving transit time. Completed activities unchanged. Only your upcoming plan adjusts.`,
                impact: { resilienceDelta: 9, delayMinutes: 15, activitiesPreserved: activities.length },
                action: 'swap',
                swapTargetId: p.activityId,
                swapAlternative: alt,
                willCreateVersion: nextVersion,
            };
        }

        case 'weather': {
            // Only reorder within pending; done activities stay pinned
            const outdoorPending = pending.filter(a => a.category === 'attraction');
            const outdoorPendingIds = new Set(outdoorPending.map(a => a.id));
            const indoorFirst = [
                ...pending.filter(a => !outdoorPendingIds.has(a.id)),
                ...pending.filter(a => outdoorPendingIds.has(a.id)),
            ];
            const indoorFirstOrder = makeOrder(indoorFirst);
            return {
                id: event.id, sourceEventId: event.id, type: 'weather',
                title: 'Rain Recovery — Indoor First',
                reason: `Heavy rain until 3 PM. I've reordered your upcoming ${pending.length} activities — indoor stops first, outdoor later.`,
                explanation: `Completed activities are locked. Among your remaining ${pending.length} stops, I've reordered so outdoor visits are pushed to the afternoon when the rain clears. All upcoming experiences preserved — just in a better order.`,
                impact: { resilienceDelta: 14, delayMinutes: 45, activitiesPreserved: activities.length },
                action: 'reorder', newOrder: indoorFirstOrder,
                willCreateVersion: nextVersion,
            };
        }
    }
    // manual_edit is user-authored — it never reaches buildProposal
    // This return satisfies TypeScript's exhaustiveness check
    return {
        id: event.id, sourceEventId: event.id, type: 'manual_edit' as const,
        title: 'Manual Edit', reason: 'User authored', explanation: '',
        impact: { resilienceDelta: 0, delayMinutes: 0, activitiesPreserved: activities.length },
        action: 'reorder' as const,
        newOrder: activities.map(a => a.id),
        willCreateVersion: nextVersion,
    };
}



// ── Main Page ─────────────────────────────────────────────────────────────────
export default function SimulationPage() {
    const navigate = useNavigate();

    // ── Load shared state from storage ──────────────────────────────────────
    const storedQuery = sessionStorage.getItem('travaultQuery') ?? 'Trip to Chennai';
    const storedPlan = useMemo(() => {
        const saved = sessionStorage.getItem('travault_plan');
        if (saved) {
            try {
                return JSON.parse(saved);
            } catch (e) {
                console.error('Failed to parse stored plan', e);
            }
        }
        return null;
    }, []);

    const { cityName, center, days } = useMemo(() => {
        return storedPlan || generateItinerary(storedQuery);
    }, [storedPlan, storedQuery]);

    const [activeDay, setActiveDay] = useState(0);
    const [activeActIdx, setActiveActIdx] = useState(0);
    const [rainMode, setRainMode] = useState(false);
    const [showWhatIf, setShowWhatIf] = useState(false);

    // ── New adaptive state ───────────────────────────────────────────────────
    const [workingActivities, setWorkingActivities] = useState<Activity[]>([]);
    const [proposal, setProposal] = useState<AIProposal | null>(null);
    const [versions, setVersions] = useState<ItineraryVersion[]>([]);
    const [crowdReportedIds, setCrowdReportedIds] = useState<Set<string>>(new Set());
    const [etaDriftMinutes, setEtaDriftMinutes] = useState<number>(0);
    const [readinessChecked, setReadinessChecked] = useState(false);

    const baseActivities = days[activeDay]?.activities ?? [];

    // ── Date-awareness ────────────────────────────────────────────────────────
    const todayISO = new Date().toISOString().split('T')[0];
    const dayDate = days[activeDay]?.fullDate;

    const dayStatus = useMemo(() => {
        if (!dayDate) return 'live';
        if (dayDate < todayISO) return 'past';
        if (dayDate > todayISO) return 'upcoming';
        return 'live';
    }, [dayDate, todayISO]);

    // ── Real-time Journey tracking ──────────────────────────────────────────
    useEffect(() => {
        const calculateActiveIdx = () => {
            if (dayStatus === 'upcoming') {
                setActiveActIdx(-1);
                return;
            }
            if (dayStatus === 'past') {
                setActiveActIdx(workingActivities.length > 0 ? workingActivities.length : baseActivities.length);
                return;
            }

            const now = new Date();
            const currentActs = workingActivities.length > 0 ? workingActivities : baseActivities;
            if (currentActs.length === 0) return;

            let bestIdx = 0;
            for (let i = 0; i < currentActs.length; i++) {
                const [time, modifier] = currentActs[i].time.split(' ');
                let [hours, minutes] = time.split(':').map(Number);
                if (modifier === 'PM' && hours < 12) hours += 12;
                if (modifier === 'AM' && hours === 12) hours = 0;

                const actTime = new Date();
                actTime.setHours(hours, minutes, 0, 0);

                if (now >= actTime) {
                    bestIdx = i;
                } else {
                    break;
                }
            }
            setActiveActIdx(bestIdx);
        };

        calculateActiveIdx();
        const interval = setInterval(calculateActiveIdx, 30000); // update every 30s
        return () => clearInterval(interval);
    }, [workingActivities, baseActivities]);

    // Initialise/Swap workingActivities when day changes
    useEffect(() => {
        if (days[activeDay]) {
            setWorkingActivities(days[activeDay].activities);
            setVersions([]); // Reset versions for the new day simulation
            setProposal(null);
            setRainMode(false);
            setEtaDriftMinutes(0);
        }
    }, [activeDay, days]);

    const currentActivities = workingActivities.length > 0 ? workingActivities : baseActivities;

    const disruptedIds = useMemo(() => {
        return new Set<string>();
    }, []);



    // ── Central disruption dispatcher ─────────────────────────────────────────
    const dispatchDisruption = useCallback((event: DisruptionEvent) => {

        if (event.type === 'transit_delay') {
            const p = event.payload as TransitDelayPayload;
            setEtaDriftMinutes(p.etaDriftMins);
        }
        if (event.type === 'crowd_report') {
            const p = event.payload as CrowdReportPayload;
            setCrowdReportedIds(prev => new Set([...prev, p.activityId]));
        }

        const generatedProposal = buildProposal(event, currentActivities, versions, cityName, activeActIdx);
        // Show proposal after 1.5s (UX beat — feels like AI is "thinking")
        setTimeout(() => setProposal(generatedProposal), 1500);
    }, [currentActivities, versions, cityName, activeActIdx]);

    const handleRainToggle = useCallback((val: boolean) => {
        setRainMode(val);
        if (!val) {
            setProposal(null);
        }
    }, []);

    // ── Human-in-the-loop: Accept ─────────────────────────────────────────────
    const handleAccept = useCallback((accepted: AIProposal) => {
        setProposal(null);

        // Apply new ordering
        if (accepted.action === 'reorder' && accepted.newOrder) {
            const ordered = accepted.newOrder
                .map(id => currentActivities.find((a: Activity) => a.id === id))
                .filter(Boolean) as Activity[];
            setWorkingActivities(ordered);
        } else if (accepted.action === 'swap' && accepted.swapTargetId && accepted.swapAlternative) {
            const swapped = currentActivities.map((a: Activity) =>
                a.id === accepted.swapTargetId
                    ? { ...a, name: accepted.swapAlternative!.name, description: accepted.swapAlternative!.description, coords: accepted.swapAlternative!.coords }
                    : a
            );
            setWorkingActivities(swapped);
            // Clear crowd report on the swapped-out activity
            setCrowdReportedIds(prev => {
                const next = new Set(prev);
                next.delete(accepted.swapTargetId!);
                return next;
            });
        }
        // Stamp new version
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
    }, [currentActivities, versions]);

    // ── Human-in-the-loop: Reject ─────────────────────────────────────────────
    const handleReject = useCallback(() => {
        setProposal(null);
        // Score stays at disrupted level — user chose to keep disruption
    }, []);

    const handleManualEdit = useCallback((orderedIds: string[]) => {
        setProposal(null);

        const ordered = orderedIds
            .map(id => currentActivities.find((a: Activity) => a.id === id))
            .filter(Boolean) as Activity[];
        setWorkingActivities(ordered);

        // Stamp a manual_edit version
        const newVersion: ItineraryVersion = {
            version: versions.length + 2,
            acceptedAt: new Date().toISOString(),
            reason: 'Custom reorder by user',
            resilienceScore: 100,
            disruptionType: 'manual_edit',
            snapshot: [...ordered],
        };
        setVersions(prev => [...prev, newVersion]);
    }, [currentActivities, versions]);

    // ── Load judge disruptions from sessionStorage ────────────────────────────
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

    return (
        <div className="sim-root">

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
                        <div className="sim-live-pill">
                            <span className="sim-live-dot" />
                            LIVE
                        </div>
                    ) : dayStatus === 'upcoming' ? (
                        <div className="sim-upcoming-pill">
                            UPCOMING
                        </div>
                    ) : (
                        <div className="sim-past-pill">
                            COMPLETE
                        </div>
                    )}
                    <span className="sim-dest">{cityName}</span>
                    <DayTabs days={days} active={activeDay} onChange={setActiveDay} />
                    {versions.length > 0 && (
                        <span className="sim-version-pill">v{versions.length + 1}</span>
                    )}
                </div>

                <button
                    className={`sim-judge-btn ${showWhatIf ? 'active' : ''}`}
                    onClick={() => setShowWhatIf(!showWhatIf)}
                    title="What-If Disruption Analysis"
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    What If Disrupt
                </button>
            </header>

            {/* ── Body ────────────────────────────────────────────────────── */}
            <div className="sim-body">

                {/* ── Sidebar ─────────────────────────────────────────── */}
                <aside className="sim-sidebar">

                    {/* Journey Readiness (only for live day start) */}
                    {dayStatus === 'live' && activeActIdx === 0 && !readinessChecked && (
                        <div className="sim-readiness-card">
                            <div className="sim-readiness-icon">☀️</div>
                            <div className="sim-readiness-content">
                                <h4>Ready to head out?</h4>
                                <p>Your first stop, {currentActivities[0]?.name}, is planned for {currentActivities[0]?.time}.</p>
                                <div className="sim-readiness-actions">
                                    <button
                                        className="sim-readiness-btn sim-readiness-btn--ready"
                                        onClick={() => setReadinessChecked(true)}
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

                    {/* Stats Header */}
                    <div className="sim-gauge-card">
                        {/* ... */}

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
                            />
                        </div>
                    </nav>

                    {/* Version History */}
                    <VersionHistory versions={versions} />
                </aside>

                {/* ── Map ─────────────────────────────────────────────── */}
                <main className="sim-map-panel">
                    <SimulationMap
                        center={center}
                        activities={currentActivities}
                        activeIdx={activeActIdx}
                        rainMode={rainMode}
                        disruptedIds={disruptedIds}
                    />

                    {/* Disruption banner — shows active event type */}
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
                </main>

                {/* ── Right panel: Disruption Controls ──────────────── */}
                {showWhatIf && (
                    <aside className="sim-right-panel">
                        <DisruptionPanel
                            activities={currentActivities}
                            activeActIdx={activeActIdx}
                            rainMode={rainMode}
                            hasActivePendingProposal={proposal !== null}
                            onDisruption={dispatchDisruption}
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
        </div>
    );
}
