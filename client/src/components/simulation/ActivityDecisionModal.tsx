import type { Activity } from '../../data/mockItinerary';

interface Props {
    activity: Activity;
    time: string;
    onEndWell: () => void;
    onDelay: () => void;
    onClose: () => void;
}

export default function ActivityDecisionModal({ activity, time, onEndWell, onDelay, onClose }: Props) {
    return (
        <div className="apm-backdrop">
            <div className="adm-card">
                <div className="adm-header">
                    <div className="adm-icon-wrap">
                        <span>🔔</span>
                    </div>
                    <div>
                        <h2 className="adm-title">Activity Checkpoint</h2>
                        <p className="adm-time">It's {time}!</p>
                    </div>
                </div>

                <div className="adm-body">
                    <p className="adm-text">
                        Your scheduled visit to <strong>{activity.name}</strong> is starting.
                        How is your journey progressing?
                    </p>

                    <div className="adm-spot-info">
                        <span className="adm-spot-category">{activity.category}</span>
                        <span className="adm-spot-duration">Planned duration: {activity.duration}</span>
                    </div>
                </div>

                <div className="adm-actions">
                    <button className="adm-btn adm-btn--delay" onClick={onDelay}>
                        <span className="adm-btn-icon">⚠️</span>
                        <span>There's a Delay</span>
                    </button>
                    <button className="adm-btn adm-btn--success" onClick={onEndWell}>
                        <span className="adm-btn-icon">✅</span>
                        <span>Journey ends well</span>
                    </button>
                </div>

                <button className="adm-close-btn" onClick={onClose}>Dismiss</button>
            </div>
        </div>
    );
}
