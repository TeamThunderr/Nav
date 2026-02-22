interface Props {
    onAccept: () => void;
    onReject: () => void;
}

export default function ReplanModal({ onAccept, onReject }: Props) {
    return (
        <div className="rm-backdrop">
            <div className="rm-card">

                {/* Top accent bar */}
                <div className="rm-top-bar" />

                {/* Header */}
                <div className="rm-header">
                    <div className="rm-icon-wrap">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                            <path d="M12 2L2 7l10 5 10-5-10-5z" fill="#22D3EE" opacity="0.9" />
                            <path d="M2 17l10 5 10-5" stroke="#22D3EE" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                    </div>
                    <div>
                        <h2 className="rm-title">AI Replan Ready</h2>
                        <p className="rm-source">Powered by TRAVAULT Intelligence</p>
                    </div>
                </div>

                {/* Main insight — EXACTLY as specified */}
                <div className="rm-insight">
                    <span className="rm-insight-dot" />
                    <p className="rm-insight-text">
                        We reordered Day 2 due to rain — <strong style={{ color: '#34D399' }}>Resilience +14</strong>. Outdoor activities moved to afternoon when conditions improve.
                    </p>
                </div>

                {/* Impact badges */}
                <div className="rm-impact">
                    <div className="rm-impact-item rm-impact-item--positive">
                        <span className="rm-impact-icon">🛡️</span>
                        <div>
                            <p className="rm-impact-label">Resilience</p>
                            <p className="rm-impact-val">+14 pts</p>
                        </div>
                    </div>
                    <div className="rm-impact-item rm-impact-item--neutral">
                        <span className="rm-impact-icon">⏱</span>
                        <div>
                            <p className="rm-impact-label">Delay Added</p>
                            <p className="rm-impact-val">~45 min</p>
                        </div>
                    </div>
                    <div className="rm-impact-item rm-impact-item--positive">
                        <span className="rm-impact-icon">✓</span>
                        <div>
                            <p className="rm-impact-label">All Activities</p>
                            <p className="rm-impact-val">Preserved</p>
                        </div>
                    </div>
                </div>

                {/* Reorder preview */}
                <div className="rm-reorder">
                    <div className="rm-reorder-col">
                        <p className="rm-reorder-label">Original Order</p>
                        <div className="rm-reorder-list rm-reorder-list--old">
                            <span>09:00 Fort St. George</span>
                            <span>11:30 Pondy Bazaar</span>
                            <span>01:30 Hot Breads Lunch</span>
                            <span className="rm-reorder-disrupted">03:30 Santhome Cathedral ⚠</span>
                        </div>
                    </div>
                    <div className="rm-reorder-arrow">→</div>
                    <div className="rm-reorder-col">
                        <p className="rm-reorder-label">AI Optimised</p>
                        <div className="rm-reorder-list rm-reorder-list--new">
                            <span>09:00 Hot Breads Lunch</span>
                            <span>11:00 Fort St. George</span>
                            <span>01:30 Pondy Bazaar</span>
                            <span className="rm-reorder-improved">04:00 Santhome Cathedral ✨</span>
                        </div>
                    </div>
                </div>

                {/* Actions */}
                <div className="rm-actions">
                    <button className="rm-btn rm-btn--reject" onClick={onReject}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                        </svg>
                        ❌ Reject
                    </button>
                    <button className="rm-btn rm-btn--accept" onClick={onAccept}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        ✅ Accept Replan
                    </button>
                </div>

            </div>
        </div>
    );
}
