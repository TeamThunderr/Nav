import { useState } from 'react';
import type { Activity, Day } from '../../data/mockItinerary';
import type { DisruptionEvent } from '../../data/tripControl.types';
interface Props {
    activities: Activity[];         // current active day activities
    allDays?: Day[];                // for universal stimulation
    activeDayIdx: number;
    activeActIdx: number;          // activities[0..activeActIdx-1] are done
    rainMode: boolean;
    hasActivePendingProposal: boolean;
    onDisruption: (event: DisruptionEvent) => void;
    onRainToggle: (val: boolean) => void;
    onUnlockAll?: () => void;
}

function makeId() { return Math.random().toString(36).slice(2, 9); }
function nowISO() { return new Date().toISOString(); }

export default function DisruptionPanel({
    activities,
    allDays,
    activeDayIdx,
    activeActIdx,
    rainMode,
    hasActivePendingProposal,
    onDisruption,
    onRainToggle,
    onUnlockAll,
}: Props) {
    // Only upcoming (pending) activities can be crowd-reported
    const pendingActivities = activities.slice(activeActIdx);

    // Flatten all upcoming activities across all days for universal targeting 
    // BUT user now wants it scoped to the CURRENT viewed day in the dropdown
    const allPendingActivities = allDays
        ? allDays[activeDayIdx]?.activities.map((act) => ({
            ...act,
            dayLabel: allDays[activeDayIdx].label,
            isInteractive: true // We already know they are interactive if we are looking at them in demo/simulation context
        })) ?? []
        : pendingActivities;
    const firstActivityTime = activities[0]?.time ?? '09:00 AM';
    const [lateStart, setLateStart] = useState('09:45');
    const [transitDrift, setTransitDrift] = useState(25);
    const [crowdActId, setCrowdActId] = useState<string>(allPendingActivities[0]?.id ?? '');
    const [showLateForm, setShowLateForm] = useState(false);
    const [showTransitForm, setShowTransitForm] = useState(false);
    const [showCrowdForm, setShowCrowdForm] = useState(false);

    const disabled = hasActivePendingProposal;

    const fireLateStart = () => {
        const [h, m] = lateStart.split(':').map(Number);

        // Use the actual scheduled start of the first activity
        const [schedTime, schedMod] = firstActivityTime.split(' ');
        let [schedH, schedM] = schedTime.split(':').map(Number);
        if (schedMod === 'PM' && schedH < 12) schedH += 12;
        if (schedMod === 'AM' && schedH === 12) schedH = 0;

        const plannedMins = schedH * 60 + schedM;
        const actualMins = h * 60 + m;
        const delayMins = Math.max(0, actualMins - plannedMins);

        onDisruption({
            id: makeId(), type: 'late_start', timestamp: nowISO(),
            payload: { plannedStart: firstActivityTime, actualStart: lateStart, delayMins },
        });
        setShowLateForm(false);
    };

    const fireTransitDelay = () => {
        // Target the NEXT upcoming activity
        const affectedFromId = pendingActivities[0]?.id ?? activities[0]?.id ?? '';
        onDisruption({
            id: makeId(), type: 'transit_delay', timestamp: nowISO(),
            payload: { etaDriftMins: transitDrift, affectedFromId },
        });
        setShowTransitForm(false);
    };

    const fireCrowdReport = () => {
        onDisruption({
            id: makeId(), type: 'crowd_report', timestamp: nowISO(),
            payload: { activityId: crowdActId, crowdLevel: 'high' },
        });
        setShowCrowdForm(false);
    };

    const fireWeather = () => {
        const newVal = !rainMode;
        onRainToggle(newVal);
        if (newVal) {
            // Target all upcoming outdoor activities (category 'attraction')
            const affectedIds = pendingActivities
                .filter(a => a.category === 'attraction')
                .map(a => a.id);

            onDisruption({
                id: makeId(), type: 'weather', timestamp: nowISO(),
                payload: {
                    condition: 'rain',
                    affectedIds,
                },
            });
        }
    };

    return (
        <div className="dp-panel">
            <p className="dp-panel-title">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="#f59e0b" strokeWidth="1.8" /><path d="M12 8v4M12 16h.01" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" /></svg>
                Disruption Controls
            </p>
            {disabled && <p className="dp-pending-notice">⏸ Resolve pending proposal first</p>}

            {/* ── Late Start ── */}
            <div className="dp-trigger-wrap">
                <button
                    className="dp-trigger-btn dp-trigger-btn--late"
                    disabled={disabled}
                    onClick={() => { setShowLateForm(v => !v); setShowTransitForm(false); setShowCrowdForm(false); }}
                >
                    ⏱ Late Start
                </button>
                {showLateForm && (
                    <div className="dp-form">
                        <label className="dp-form-label">Actual start time</label>
                        <input
                            type="time"
                            className="dp-time-input"
                            value={lateStart}
                            min="09:00" max="12:00"
                            onChange={e => setLateStart(e.target.value)}
                        />
                        <p className="dp-form-hint">Planned: {firstActivityTime} · Delay: {Math.max(0, (() => {
                            const [h, m] = lateStart.split(':').map(Number);
                            const [sT, sM] = firstActivityTime.split(' ');
                            let [sH, sMin] = sT.split(':').map(Number);
                            if (sM === 'PM' && sH < 12) sH += 12;
                            if (sM === 'AM' && sH === 12) sH = 0;
                            return (h * 60 + m) - (sH * 60 + sMin);
                        })())} min</p>
                        <button className="dp-form-fire" onClick={fireLateStart}>Trigger &amp; Analyse</button>
                    </div>
                )}
            </div>

            {/* ── Transit Delay ── */}
            <div className="dp-trigger-wrap">
                <button
                    className="dp-trigger-btn dp-trigger-btn--transit"
                    disabled={disabled}
                    onClick={() => { setShowTransitForm(v => !v); setShowLateForm(false); setShowCrowdForm(false); }}
                >
                    🚌 Transit Delay
                </button>
                {showTransitForm && (
                    <div className="dp-form">
                        <label className="dp-form-label">ETA drift: <strong>{transitDrift} min</strong></label>
                        <input
                            type="range" min={10} max={90} step={5}
                            value={transitDrift}
                            onChange={e => setTransitDrift(Number(e.target.value))}
                            className="dp-slider"
                        />
                        <div className="dp-slider-labels"><span>10 min</span><span>90 min</span></div>
                        <button className="dp-form-fire" onClick={fireTransitDelay}>Trigger &amp; Analyse</button>
                    </div>
                )}
            </div>

            {/* ── Crowd Report ── */}
            <div className="dp-trigger-wrap">
                <button
                    className="dp-trigger-btn dp-trigger-btn--crowd"
                    disabled={disabled}
                    onClick={() => { setShowCrowdForm(v => !v); setShowLateForm(false); setShowTransitForm(false); }}
                >
                    👥 Report Crowd
                </button>
                {showCrowdForm && (
                    <div className="dp-form">
                        <label className="dp-form-label">Which activity is crowded?</label>
                        <select
                            className="dp-select"
                            value={crowdActId}
                            onChange={e => setCrowdActId(e.target.value)}
                        >
                            {allPendingActivities.length === 0 && (
                                <option disabled>All activities completed</option>
                            )}
                            {allPendingActivities.map((a: any) => (
                                <option key={a.id} value={a.id}>
                                    {a.dayLabel ? `${a.dayLabel}: ` : ''}{a.time} — {a.name}
                                </option>
                            ))}
                        </select>
                        {allPendingActivities.length === 0 && (
                            <p className="dp-form-hint" style={{ color: '#f87171' }}>No upcoming activities to report.</p>
                        )}
                        <button
                            className="dp-form-fire"
                            onClick={fireCrowdReport}
                            disabled={pendingActivities.length === 0}
                        >Report &amp; Analyse</button>
                    </div>
                )}
            </div>

            {/* ── Weather ── */}
            <div className="dp-trigger-wrap">
                <button
                    className={`dp-trigger-btn dp-trigger-btn--weather ${rainMode ? 'dp-trigger-btn--active' : ''}`}
                    onClick={fireWeather}
                    disabled={disabled && !rainMode}
                >
                    {rainMode ? '🌧 Rain Active' : '☀ Simulate Rain'}
                </button>
            </div>

            {/* ── Demo: Unlock All ── */}
            {onUnlockAll && (
                <div className="dp-trigger-wrap" style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                    <button
                        className="dp-trigger-btn"
                        style={{ background: 'rgba(0, 201, 255, 0.1)', borderColor: 'rgba(0, 201, 255, 0.3)', color: '#00c9ff' }}
                        onClick={onUnlockAll}
                    >
                        🔓 Unlock All Days (Demo)
                    </button>
                    <p className="dp-form-hint" style={{ marginTop: '6px', textAlign: 'center' }}>
                        Removes all locks & enables editing for every spot
                    </p>
                </div>
            )}
        </div>
    );
}
