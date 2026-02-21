import type { Activity } from '../../data/mockItinerary';
import type { ItineraryVersion } from '../../data/tripControl.types';

type Status = 'done' | 'active' | 'delayed' | 'rerouted' | 'upcoming';

interface Props {
    activities: Activity[];
    activeIdx: number;
    rainMode: boolean;
    disruptedIds?: Set<number>;
    crowdReportedIds?: Set<number>;
    etaDriftMinutes?: number;
    versions?: ItineraryVersion[];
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

export default function LiveTimeline({
    activities,
    activeIdx,
    rainMode,
    disruptedIds = new Set(),
    crowdReportedIds = new Set(),
    etaDriftMinutes,
    versions = [],
}: Props) {
    // Which version changed this activity? (for version badge)
    const versionedActivityId: number | null =
        versions.length > 1
            ? (versions[versions.length - 1].snapshot[0]?.id ?? null)
            : null;

    function getStatus(idx: number, act: Activity): Status {
        if (idx < activeIdx) return 'done';
        if (idx === activeIdx) return 'active';
        if (rainMode && disruptedIds.has(act.id)) return 'delayed';
        if (crowdReportedIds.has(act.id)) return 'rerouted';
        return 'upcoming';
    }

    return (
        <div className="lt-list">
            {activities.map((act, idx) => {
                const status = getStatus(idx, act);
                const isActive = status === 'active';
                const isDisrupted = status === 'delayed' || status === 'rerouted';
                const hasCrowd = crowdReportedIds.has(act.id);
                const isVersioned = act.id === versionedActivityId && versions.length > 1;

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
                                {isVersioned && (
                                    <span className="lt-version-badge">v{versions.length}</span>
                                )}
                            </div>
                            <p className="lt-name">{act.name}</p>
                            {act.duration && <p className="lt-dur">{act.duration}</p>}

                            {/* ETA drift label on active activity */}
                            {isActive && etaDriftMinutes && etaDriftMinutes > 0 && (
                                <p className="lt-drift-label">+{etaDriftMinutes} min ETA drift</p>
                            )}

                            {/* Crowd warning chip */}
                            {hasCrowd && (
                                <p className="lt-crowd-chip">👥 High crowds reported</p>
                            )}

                            {isDisrupted && !hasCrowd && (
                                <p className="lt-warn-msg">
                                    {rainMode ? 'Rain disruption — AI optimising' : 'Disruption detected'}
                                </p>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
