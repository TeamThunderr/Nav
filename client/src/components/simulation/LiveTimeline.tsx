import type { Activity } from '../../data/mockItinerary';

type Status = 'done' | 'active' | 'delayed' | 'rerouted' | 'upcoming';

interface Props {
    activities: Activity[];
    activeIdx: number;
    rainMode: boolean;
    disruptedIds?: Set<number>;
}

const STATUS_LABEL: Record<Status, string> = {
    done: 'Done',
    active: 'Live',
    delayed: 'Delayed',
    rerouted: 'Rerouted',
    upcoming: 'Upcoming',
};

const CAT_ICON: Record<string, string> = {
    attraction: '🏛',
    food: '🍽',
    transit: '🚌',
    hotel: '🏨',
};

export default function LiveTimeline({ activities, activeIdx, rainMode, disruptedIds = new Set() }: Props) {
    function getStatus(idx: number, act: Activity): Status {
        if (idx < activeIdx) return 'done';
        if (idx === activeIdx) return 'active';
        if (rainMode && disruptedIds.has(act.id)) return 'delayed';
        return 'upcoming';
    }

    return (
        <div className="lt-list">
            {activities.map((act, idx) => {
                const status = getStatus(idx, act);
                const isActive = status === 'active';
                const isDisrupted = status === 'delayed' || status === 'rerouted';

                return (
                    <div
                        key={act.id}
                        className={`lt-item lt-item--${status}`}
                    >
                        {/* Connector line */}
                        {idx < activities.length - 1 && (
                            <div className={`lt-connector ${isDisrupted ? 'lt-connector--warn' : ''}`} />
                        )}

                        {/* Left: icon circle */}
                        <div className={`lt-icon lt-icon--${status}`}>
                            {isActive ? (
                                <span className="lt-live-dot" />
                            ) : (
                                <span>{CAT_ICON[act.category] ?? '📍'}</span>
                            )}
                        </div>

                        {/* Right: content */}
                        <div className="lt-content">
                            <div className="lt-header">
                                <span className="lt-time">{act.time}</span>
                                <span className={`lt-chip lt-chip--${status}`}>
                                    {isDisrupted && <span className="lt-chip-icon">⚠</span>}
                                    {STATUS_LABEL[status]}
                                </span>
                            </div>
                            <p className="lt-name">{act.name}</p>
                            {act.duration && (
                                <p className="lt-dur">{act.duration}</p>
                            )}
                            {isDisrupted && (
                                <p className="lt-warn-msg">Rain disruption — AI is optimising</p>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
