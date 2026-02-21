import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateItinerary, ALTERNATIVE_PLACES } from '../data/mockItinerary';
import type { Activity } from '../data/mockItinerary';
import type {
    DisruptionEvent, AIProposal, ItineraryVersion,
    LateStartPayload, TransitDelayPayload, CrowdReportPayload,
} from '../data/tripControl.types';
import ResilienceGauge from '../components/simulation/ResilienceGauge';
import LiveTimeline from '../components/simulation/LiveTimeline';
import SimulationMap from '../components/simulation/SimulationMap';
import AIProposalModal from '../components/simulation/AIProposalModal';
import DisruptionPanel from '../components/simulation/DisruptionPanel';
import VersionHistory from '../components/simulation/VersionHistory';

const BASE_SCORE = 88;
const DISRUPTED_SCORE = 74;
const DAY2_DISRUPTED_IDXS = new Set([0, 2]);

// ── Proposal Generator — deterministic, no AI call needed ────────────────────
function buildProposal(
    event: DisruptionEvent,
    activities: Activity[],
    versions: ItineraryVersion[],
    cityName: string,
): AIProposal {
    const nextVersion = versions.length + 2; // v1 = original baseline

    switch (event.type) {

        case 'late_start': {
            const p = event.payload as LateStartPayload;
            const afterIdx = 0; // skip/shorten first activity
            const newOrder = activities.map(a => a.id); // order preserved but times shift
            return {
                id: event.id,
                sourceEventId: event.id,
                type: 'late_start',
                title: 'Late Start Recovery',
                reason: `You started ${p.delayMins} min late. I've compressed the morning buffer to keep all activities while absorbing the delay.`,
                explanation: `Your day was planned to start at ${p.plannedStart}. The actual start at ${p.actualStart} introduces a ${p.delayMins}-minute drift. To recover without dropping any activity, I suggest trimming free travel time between the first two stops. The total day remains intact — just slightly tighter in the morning.`,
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
            const affectedIdx = activities.findIndex(a => a.id === p.affectedFromId);
            const newOrder = activities.map(a => a.id);
            return {
                id: event.id,
                sourceEventId: event.id,
                type: 'transit_delay',
                title: 'Transit Delay Absorbed',
                reason: `Transit to your next stop is running ${p.etaDriftMins} min late. I've shifted downstream activities to absorb the drift without dropping anything.`,
                explanation: `Live transit data shows a ${p.etaDriftMins}-minute ETA delay to "${activities[affectedIdx]?.name ?? 'your next stop'}". Rather than rush or overlap with the following activity, I suggest adding a short flexibility buffer and compressing the last activity of the day by ${Math.round(p.etaDriftMins * 0.6)} min. All key experiences are preserved.`,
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
            const targetActivity = activities.find(a => a.id === p.activityId);
            const alternatives = ALTERNATIVE_PLACES[cityName] ?? [];
            // Find an alternative not already in the current plan
            const currentNames = new Set(activities.map(a => a.name));
            const alt = alternatives.find(a => !currentNames.has(a.name) && a.category === targetActivity?.category)
                ?? alternatives.find(a => !currentNames.has(a.name));

            if (!alt || !targetActivity) {
                // Fallback: reorder to push crowded activity later
                const without = activities.filter(a => a.id !== p.activityId);
                const newOrder = [...without.map(a => a.id), p.activityId];
                return {
                    id: event.id, sourceEventId: event.id, type: 'crowd_report',
                    title: 'Crowd Avoided — Later Visit',
                    reason: `${targetActivity?.name} is very crowded now. I've moved your visit to later in the day when foot traffic typically drops by 40%.`,
                    explanation: `Peak crowd hours at popular attractions in ${cityName} are usually 11am–2pm. By pushing this visit to late afternoon, you get the same experience with significantly fewer people and no queuing. No activities are dropped.`,
                    impact: { resilienceDelta: 7, delayMinutes: 0, activitiesPreserved: activities.length },
                    action: 'reorder', newOrder, willCreateVersion: nextVersion,
                };
            }

            return {
                id: event.id, sourceEventId: event.id, type: 'crowd_report',
                title: 'Crowd Detected — Alternative Found',
                reason: `${targetActivity.name} has high crowds right now. I found a nearby alternative — ${alt.name} — with similar value and lower footfall.`,
                explanation: `User-reported crowd signals are trusted over API data. ${alt.name} is ${alt.description.toLowerCase()} It's within the same area of the city, saving transit time and energy. Trade-off: slightly different experience category, but crowd-free.`,
                impact: { resilienceDelta: 9, delayMinutes: 15, activitiesPreserved: activities.length },
                action: 'swap',
                swapTargetId: p.activityId,
                swapAlternative: alt,
                willCreateVersion: nextVersion,
            };
        }

        case 'weather': {
            const outdoorIds = activities.filter((_, i) => DAY2_DISRUPTED_IDXS.has(i)).map(a => a.id);
            const indoorFirst = [
                ...activities.filter(a => !outdoorIds.includes(a.id)),
                ...activities.filter(a => outdoorIds.includes(a.id)),
            ].map(a => a.id);
            return {
                id: event.id, sourceEventId: event.id, type: 'weather',
                title: 'Rain Recovery — Indoor First',
                reason: `Heavy rain is expected until 3 PM. I've moved outdoor activities to the afternoon when conditions improve.`,
                explanation: `The original plan has outdoor visits in the morning. With rain continuing until ~3 PM, those activities become uncomfortable and less enjoyable. Reordering puts indoor stops first, then outdoor visits in the afternoon when the rain clears. All activities are preserved — just delivered in a better order.`,
                impact: { resilienceDelta: 14, delayMinutes: 45, activitiesPreserved: activities.length },
                action: 'reorder', newOrder: indoorFirst,
                willCreateVersion: nextVersion,
            };
        }
    }
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function SimulationPage() {
    const navigate = useNavigate();
    const query = sessionStorage.getItem('travaultQuery') ?? 'Trip to Chennai';
    const { cityName, center, days } = useMemo(() => generateItinerary(query), [query]);

    const [activeDay] = useState(1);
    const [activeActIdx] = useState(1);
    const [score, setScore] = useState(BASE_SCORE);
    const [recovering, setRecovering] = useState(false);
    const [rainMode, setRainMode] = useState(false);

    // ── New adaptive state ───────────────────────────────────────────────────
    const [workingActivities, setWorkingActivities] = useState<Activity[]>([]);
    const [proposal, setProposal] = useState<AIProposal | null>(null);
    const [versions, setVersions] = useState<ItineraryVersion[]>([]);
    const [crowdReportedIds, setCrowdReportedIds] = useState<Set<number>>(new Set());
    const [etaDriftMinutes, setEtaDriftMinutes] = useState<number>(0);

    const baseActivities = days[activeDay]?.activities ?? [];

    // Initialise workingActivities from mock data
    useEffect(() => {
        if (baseActivities.length > 0 && workingActivities.length === 0) {
            setWorkingActivities(baseActivities);
        }
    }, [baseActivities]); // eslint-disable-line

    const currentActivities = workingActivities.length > 0 ? workingActivities : baseActivities;

    const disruptedIds = useMemo(() => {
        const ids = new Set<number>();
        currentActivities.forEach((act, i) => { if (DAY2_DISRUPTED_IDXS.has(i)) ids.add(act.id); });
        return ids;
    }, [currentActivities]);

    // ── Animate score ─────────────────────────────────────────────────────────
    const animateScore = useCallback((from: number, to: number) => {
        let s = from;
        const step = () => {
            s = to > s ? Math.min(s + 1, to) : Math.max(s - 1, to);
            setScore(s);
            if (s !== to) requestAnimationFrame(step);
            else setRecovering(false);
        };
        setRecovering(true);
        setTimeout(() => requestAnimationFrame(step), 100);
    }, []);

    // ── Central disruption dispatcher ─────────────────────────────────────────
    const dispatchDisruption = useCallback((event: DisruptionEvent) => {
        // Drop score immediately to show impact
        setScore(DISRUPTED_SCORE);
        setRecovering(false);

        if (event.type === 'transit_delay') {
            const p = event.payload as TransitDelayPayload;
            setEtaDriftMinutes(p.etaDriftMins);
        }
        if (event.type === 'crowd_report') {
            const p = event.payload as CrowdReportPayload;
            setCrowdReportedIds(prev => new Set([...prev, p.activityId]));
        }

        const generatedProposal = buildProposal(event, currentActivities, versions, cityName);
        // Show proposal after 1.5s (UX beat — feels like AI is "thinking")
        setTimeout(() => setProposal(generatedProposal), 1500);
    }, [currentActivities, versions, cityName]);

    const handleRainToggle = useCallback((val: boolean) => {
        setRainMode(val);
        if (!val) {
            setProposal(null);
            setScore(BASE_SCORE);
            setRecovering(false);
        }
    }, []);

    // ── Human-in-the-loop: Accept ─────────────────────────────────────────────
    const handleAccept = useCallback((accepted: AIProposal) => {
        setProposal(null);

        // Apply new ordering
        if (accepted.action === 'reorder' && accepted.newOrder) {
            const ordered = accepted.newOrder
                .map(id => currentActivities.find(a => a.id === id))
                .filter(Boolean) as Activity[];
            setWorkingActivities(ordered);
        } else if (accepted.action === 'swap' && accepted.swapTargetId && accepted.swapAlternative) {
            const swapped = currentActivities.map(a =>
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
        if (accepted.type === 'transit_delay') setEtaDriftMinutes(0);

        // Stamp new version
        const newVersion: ItineraryVersion = {
            version: versions.length + 2,
            acceptedAt: new Date().toISOString(),
            reason: accepted.reason.slice(0, 80),
            resilienceScore: BASE_SCORE + (accepted.impact.resilienceDelta - 14),
            disruptionType: accepted.type,
            snapshot: [...currentActivities],
        };
        setVersions(prev => [...prev, newVersion]);

        // Animate score back up
        animateScore(DISRUPTED_SCORE, BASE_SCORE);
        if (accepted.type === 'weather') setRainMode(false);
    }, [currentActivities, versions, animateScore]);

    // ── Human-in-the-loop: Reject ─────────────────────────────────────────────
    const handleReject = useCallback(() => {
        setProposal(null);
        // Score stays at disrupted level — user chose to keep disruption
    }, []);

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
                    <div className="sim-live-pill">
                        <span className="sim-live-dot" />
                        LIVE
                    </div>
                    <span className="sim-dest">{cityName}</span>
                    <span className="sim-day-label">{day?.label} — {day?.date}</span>
                    {versions.length > 0 && (
                        <span className="sim-version-pill">v{versions.length + 1}</span>
                    )}
                </div>

                <button className="sim-judge-btn" onClick={() => navigate('/demo')} title="Judge Master Controls">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Judge Mode
                </button>
            </header>

            {/* ── Body ────────────────────────────────────────────────────── */}
            <div className="sim-body">

                {/* ── Sidebar ─────────────────────────────────────────── */}
                <aside className="sim-sidebar">

                    {/* Resilience Gauge */}
                    <div className="sim-gauge-card">
                        <ResilienceGauge score={score} recovering={recovering} />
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

                    {/* Disruption Controls */}
                    <DisruptionPanel
                        activities={currentActivities}
                        rainMode={rainMode}
                        hasActivePendingProposal={proposal !== null}
                        onDisruption={dispatchDisruption}
                        onRainToggle={handleRainToggle}
                    />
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
            </div>

            {/* ── AI Proposal Modal (human-in-the-loop) ───────────────────── */}
            {proposal && (
                <AIProposalModal
                    proposal={proposal}
                    currentActivities={currentActivities}
                    onAccept={handleAccept}
                    onReject={handleReject}
                />
            )}
        </div>
    );
}
