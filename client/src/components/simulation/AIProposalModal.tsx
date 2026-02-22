import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import type { AIProposal } from '../../data/tripControl.types';
import type { Activity, Day } from '../../data/mockItinerary';

interface Props {
    proposal: AIProposal;
    currentActivities: Activity[];
    allDays?: Day[];
    activeDayIdx: number;
    activeActIdx: number;                          // activities before this are done/locked
    onAccept: (proposal: AIProposal) => void;
    onReject: () => void;
    onManualEdit: (orderedIds: string[]) => void;  // user defined order
}

const TYPE_COLOR: Record<string, string> = {
    late_start: '#f59e0b',
    transit_delay: '#6c8fff',
    crowd_report: '#f87171',
    weather: '#22D3EE',
    manual_edit: '#a78bfa',
};

const TYPE_EMOJI: Record<string, string> = {
    late_start: '⏱',
    transit_delay: '🚌',
    crowd_report: '👥',
    weather: '🌧',
    manual_edit: '✏️',
};

type ModalMode = 'proposal' | 'manual';

export default function AIProposalModal({
    proposal, currentActivities, allDays, activeDayIdx, activeActIdx, onAccept, onReject, onManualEdit,
}: Props) {
    const [showWhy, setShowWhy] = useState(false);
    const [mode, setMode] = useState<ModalMode>('proposal');
    const [liveScore, setLiveScore] = useState<number | null>(null);
    const [isScoring, setIsScoring] = useState(false);

    // Manual edit state — activities on subsequent days are also reorderable
    const lockedActivities = currentActivities.slice(0, activeActIdx);

    // Flatten all interactive activities ONLY for the active day
    const interactiveActivities = allDays
        ? allDays[activeDayIdx]?.activities.map(act => ({
            ...act,
            dayLabel: allDays[activeDayIdx].label,
            isInteractive: allDays[activeDayIdx].activities.indexOf(act) >= activeActIdx
        })).filter(a => a.isInteractive) ?? []
        : currentActivities.slice(activeActIdx);

    const [pendingOrder, setPendingOrder] = useState<any[]>([]);

    // Sync pendingOrder with interactiveActivities whenever they change (e.g. day change or progression)
    useEffect(() => {
        setPendingOrder(interactiveActivities);
    }, [activeDayIdx, activeActIdx, interactiveActivities.length]);

    // Live AI Re-calculation
    useEffect(() => {
        if (mode !== 'manual') return;

        const updateScore = async () => {
            setIsScoring(true);
            try {
                const fullList = [...lockedActivities, ...pendingOrder];
                const res = await api.getResilienceScore({ activities: fullList }) as { score: number };
                setLiveScore(res.score);
            } catch (err) {
                console.warn('[AIProposalModal] Score fetch failed:', err);
            } finally {
                setIsScoring(false);
            }
        };

        const timer = setTimeout(updateScore, 400); // Debounce
        return () => clearTimeout(timer);
    }, [pendingOrder, mode]);

    const color = TYPE_COLOR[proposal.type] ?? '#22D3EE';
    const emoji = TYPE_EMOJI[proposal.type] ?? '⚡';

    // Build before/after lists for the AI suggestion view
    const beforeList = currentActivities.slice(0, 4);
    const afterList = proposal.newOrder
        ? proposal.newOrder
            .map(id => currentActivities.find(a => a.id === id))
            .filter(Boolean) as Activity[]
        : proposal.swapAlternative
            ? currentActivities.map(a =>
                a.id === proposal.swapTargetId
                    ? { ...a, name: proposal.swapAlternative!.name, description: proposal.swapAlternative!.description }
                    : a)
            : currentActivities;

    // Move an item in pendingOrder up or down
    const moveItem = (idx: number, dir: -1 | 1) => {
        const next = [...pendingOrder];
        const swap = idx + dir;
        if (swap < 0 || swap >= next.length) return;
        [next[idx], next[swap]] = [next[swap], next[idx]];
        setPendingOrder(next);
    };

    const applyManualEdit = () => {
        const fullOrder = [
            ...lockedActivities.map(a => a.id),
            ...pendingOrder.map(a => a.id),
        ];
        onManualEdit(fullOrder);
    };

    /* ── Manual Edit view ─────────────────────────────────────────── */
    if (mode === 'manual') {
        return (
            <div className="apm-backdrop">
                <div className="apm-card apm-card--wide">
                    <div className="apm-top-bar" style={{ background: '#a78bfa' }} />

                    <div className="apm-header">
                        <div className="apm-icon-wrap" style={{ background: '#a78bfa22', border: '1px solid #a78bfa44' }}>
                            <span style={{ fontSize: 20 }}>✏️</span>
                        </div>
                        <div>
                            <h2 className="apm-title">Your Custom Plan</h2>
                            <p className="apm-source">Drag-free reorder — use ↑ ↓ to rearrange upcoming stops</p>
                        </div>
                    </div>

                    <div className="apm-body-scroll">
                        {/* Locked / done activities (read-only) */}
                        {lockedActivities.length > 0 && (
                            <div className="apm-manual-section">
                                <p className="apm-manual-section-label">🔒 Completed — locked</p>
                                {lockedActivities.map(a => (
                                    <div key={a.id} className="apm-manual-row apm-manual-row--locked">
                                        <span className="apm-manual-time">{a.time}</span>
                                        <span className="apm-manual-name">{a.name}</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Pending activities — reorderable */}
                        <div className="apm-manual-section">
                            <p className="apm-manual-section-label">🔄 Upcoming — drag to reorder</p>
                            {pendingOrder.map((a, idx) => (
                                <div key={a.id} className="apm-manual-row">
                                    <span className="apm-manual-time">{a.time}</span>
                                    <span className="apm-manual-name">
                                        {a.dayLabel ? `${a.dayLabel}: ` : ''}{a.name}
                                    </span>
                                    <div className="apm-manual-arrows">
                                        <button
                                            className="apm-arrow-btn"
                                            disabled={idx === 0}
                                            onClick={() => moveItem(idx, -1)}
                                            title="Move up"
                                        >↑</button>
                                        <button
                                            className="apm-arrow-btn"
                                            disabled={idx === pendingOrder.length - 1}
                                            onClick={() => moveItem(idx, 1)}
                                            title="Move down"
                                        >↓</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="apm-footer">
                        {liveScore !== null && (
                            <div className="apm-live-score">
                                <span className="apm-ls-label">AI Resilience Score:</span>
                                <span className={`apm-ls-val ${isScoring ? 'scoring' : ''}`}>{liveScore}</span>
                            </div>
                        )}
                        <p className="apm-version-note">
                            Applying creates <strong>Version {proposal.willCreateVersion}</strong> — your own plan
                        </p>
                    </div>

                    {/* Actions */}
                    <div className="apm-actions">
                        <button className="apm-btn apm-btn--reject" onClick={() => setMode('proposal')}>
                            ← Back to AI Suggestion
                        </button>
                        <button className="apm-btn apm-btn--accept" style={{ background: 'linear-gradient(135deg,#a78bfa,#7c3aed)' }} onClick={applyManualEdit}>
                            ✓ Apply My Plan
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    /* ── Normal proposal view ─────────────────────────────────────── */
    return (
        <div className="apm-backdrop">
            <div className="apm-card">

                {/* Top accent */}
                <div className="apm-top-bar" style={{ background: color }} />

                {/* Header */}
                <div className="apm-header">
                    <div className="apm-icon-wrap" style={{ background: `${color}22`, border: `1px solid ${color}44` }}>
                        <span style={{ fontSize: 20 }}>{emoji}</span>
                    </div>
                    <div>
                        <h2 className="apm-title">{proposal.title}</h2>
                        <p className="apm-source">TRAVAULT Adaptive Intelligence</p>
                    </div>
                </div>

                <div className="apm-body-scroll">
                    {/* AI Insight */}
                    <div className="apm-insight">
                        <span className="apm-insight-dot" style={{ background: color }} />
                        <p className="apm-insight-text">{proposal.reason}</p>
                    </div>

                    {/* Ask Why expansion */}
                    {showWhy && (
                        <div className="apm-why-box">
                            <p className="apm-why-title">Why this suggestion?</p>
                            <p className="apm-why-text">{proposal.explanation}</p>
                        </div>
                    )}

                    {/* Impact badges */}
                    <div className="apm-impact">
                        <div className={`apm-impact-item ${proposal.impact.resilienceDelta >= 0 ? 'apm-impact-item--positive' : 'apm-impact-item--warn'}`}>
                            <span className="apm-impact-icon">{proposal.impact.resilienceDelta >= 0 ? '↑' : '↓'}</span>
                            <div>
                                <p className="apm-impact-label">Resilience</p>
                                <p className="apm-impact-val">{proposal.impact.resilienceDelta >= 0 ? '+' : ''}{proposal.impact.resilienceDelta} pts</p>
                            </div>
                        </div>
                        <div className="apm-impact-item apm-impact-item--neutral">
                            <span className="apm-impact-icon">⏱</span>
                            <div>
                                <p className="apm-impact-label">Delay Added</p>
                                <p className="apm-impact-val">
                                    {proposal.impact.delayMinutes > 0 ? `~${proposal.impact.delayMinutes} min` : 'None'}
                                </p>
                            </div>
                        </div>
                        <div className="apm-impact-item apm-impact-item--positive">
                            <span className="apm-impact-icon">✓</span>
                            <div>
                                <p className="apm-impact-label">Preserved</p>
                                <p className="apm-impact-val">{proposal.impact.activitiesPreserved} / {currentActivities.length}</p>
                            </div>
                        </div>
                    </div>

                    {/* Before / After */}
                    <div className="apm-reorder">
                        <div className="apm-reorder-col">
                            <p className="apm-reorder-label">Current Plan</p>
                            <div className="apm-reorder-list apm-reorder-list--old">
                                {beforeList.map((a) => (
                                    <span key={a.id} className={a.id === proposal.swapTargetId ? 'apm-reorder-disrupted' : ''}>
                                        {a.time} {a.name}
                                    </span>
                                ))}
                            </div>
                        </div>
                        <div className="apm-reorder-arrow">→</div>
                        <div className="apm-reorder-col">
                            <p className="apm-reorder-label">AI Optimised</p>
                            <div className="apm-reorder-list apm-reorder-list--new">
                                {afterList.slice(0, 4).map((a) => (
                                    <span key={a.id} className={a.id === proposal.swapTargetId ? 'apm-reorder-improved' : ''}>
                                        {a.time} {a.name}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                <div className="apm-footer">
                    {/* Version notice */}
                    <p className="apm-version-note">
                        Accepting creates <strong>Version {proposal.willCreateVersion}</strong> of your itinerary
                    </p>
                </div>

                {/* Actions */}
                <div className="apm-actions">
                    <button className="apm-btn apm-btn--reject" onClick={onReject}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                        </svg>
                        Reject
                    </button>
                    <button className="apm-btn apm-btn--why" onClick={() => setShowWhy(v => !v)}>
                        {showWhy ? 'Hide' : 'Ask Why'}
                    </button>
                    <button className="apm-btn apm-btn--edit" onClick={() => setMode('manual')}>
                        ✏️ Edit Myself
                    </button>
                    <button className="apm-btn apm-btn--accept" onClick={() => onAccept(proposal)}>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        Accept
                    </button>
                </div>

            </div>
        </div>
    );
}
