import { useState } from 'react';
import type { AIProposal } from '../../data/tripControl.types';
import type { Activity } from '../../data/mockItinerary';

interface Props {
    proposal: AIProposal;
    currentActivities: Activity[];
    onAccept: (proposal: AIProposal) => void;
    onReject: () => void;
}

const TYPE_COLOR: Record<string, string> = {
    late_start: '#f59e0b',
    transit_delay: '#6c8fff',
    crowd_report: '#f87171',
    weather: '#22D3EE',
};

const TYPE_EMOJI: Record<string, string> = {
    late_start: '⏱',
    transit_delay: '🚌',
    crowd_report: '👥',
    weather: '🌧',
};

export default function AIProposalModal({ proposal, currentActivities, onAccept, onReject }: Props) {
    const [showWhy, setShowWhy] = useState(false);

    const color = TYPE_COLOR[proposal.type] ?? '#22D3EE';
    const emoji = TYPE_EMOJI[proposal.type] ?? '⚡';

    // Build before/after lists
    const beforeList = currentActivities.slice(0, 4);
    const afterList = proposal.newOrder
        ? proposal.newOrder
            .map(id => currentActivities.find(a => a.id === id))
            .filter(Boolean) as Activity[]
        : proposal.swapAlternative
            ? currentActivities.map(a => a.id === proposal.swapTargetId
                ? { ...a, name: proposal.swapAlternative!.name, description: proposal.swapAlternative!.description }
                : a)
            : currentActivities;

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
                            {beforeList.map((a, i) => (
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
                            {afterList.slice(0, 4).map((a, i) => (
                                <span key={a.id} className={a.id === proposal.swapTargetId ? 'apm-reorder-improved' : ''}>
                                    {a.time} {a.name}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Version notice */}
                <p className="apm-version-note">
                    Accepting creates <strong>Version {proposal.willCreateVersion}</strong> of your itinerary
                </p>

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
