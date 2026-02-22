import type { Activity } from '../../data/mockItinerary';

interface Props {
    firstActivity: Activity;
    plannedTimeLabel: string; // e.g. "08:00 AM"
    onConfirm: () => void;
    onDelay: (mins: number) => void;
}

const DELAY_OPTIONS = [10, 20, 30, 45, 60];

export default function TripStartModal({ firstActivity, plannedTimeLabel, onConfirm, onDelay }: Props) {
    return (
        <div className="tsm-backdrop">
            <div className="tsm-card">

                {/* Animated pulse ring */}
                <div className="tsm-pulse-ring" />
                <div className="tsm-pulse-dot">
                    <span>☀️</span>
                </div>

                <div className="tsm-header">
                    <div className="tsm-live-chip">
                        <span className="tsm-live-dot" />
                        LIVE · {plannedTimeLabel}
                    </div>
                    <h2 className="tsm-title">Ready to start Day 1?</h2>
                    <p className="tsm-subtitle">
                        Your first stop is
                        <strong> {firstActivity.name}</strong> — planned for {plannedTimeLabel}.
                        Confirm when you're heading out.
                    </p>
                </div>

                <div className="tsm-first-stop">
                    <span className="tsm-stop-icon">📍</span>
                    <div className="tsm-stop-info">
                        <span className="tsm-stop-name">{firstActivity.name}</span>
                        <span className="tsm-stop-desc">{firstActivity.description}</span>
                    </div>
                    <span className="tsm-stop-dur">{firstActivity.duration}</span>
                </div>

                {/* Primary action */}
                <button className="tsm-confirm-btn" onClick={onConfirm}>
                    <span>🚀</span>
                    I'm Ready — Let's Go!
                </button>

                {/* Delay options */}
                <div className="tsm-delay-section">
                    <p className="tsm-delay-label">Running a bit late?</p>
                    <div className="tsm-delay-chips">
                        {DELAY_OPTIONS.map(mins => (
                            <button
                                key={mins}
                                className="tsm-delay-chip"
                                onClick={() => onDelay(mins)}
                            >
                                +{mins} min
                            </button>
                        ))}
                    </div>
                </div>

            </div>
        </div>
    );
}
