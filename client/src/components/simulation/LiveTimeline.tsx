import { useEffect, useRef } from 'react';
import type { Activity } from '../../data/mockItinerary';
import type { ItineraryVersion } from '../../data/tripControl.types';
import TransportConnector from './TransportConnector';

type Status = 'done' | 'active' | 'delayed' | 'rerouted' | 'upcoming';

interface Props {
    activities: Activity[];
    activeIdx: number;
    rainMode: boolean;
    disruptedIds?: Set<string>;
    crowdReportedIds?: Set<string>;
    etaDriftMinutes?: number;
    versions?: ItineraryVersion[];
    showTransport?: boolean;
    onEditSpot?: (activity: Activity) => void;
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
    showTransport = true,
    onEditSpot,
}: Props) {
    const listRef = useRef<HTMLDivElement>(null);

    // Auto-scroll to active item
    useEffect(() => {
        if (activeIdx >= 0 && listRef.current) {
            const activeItem = listRef.current.children[activeIdx] as HTMLElement;
            if (activeItem) {
                activeItem.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }
    }, [activeIdx]);

    // Which version changed this activity? (for version badge)
    const versionedActivityId: string | null =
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
        <div className="lt-list" ref={listRef}>
            {activities.map((act, idx) => {
                const status = getStatus(idx, act);
                const isActive = status === 'active';
                const isDisrupted = status === 'delayed' || status === 'rerouted';
                const hasCrowd = crowdReportedIds.has(act.id);
                const isVersioned = act.id === versionedActivityId && versions.length > 1;
                const isLast = idx === activities.length - 1;

                return (
                    <div key={act.id} className="lt-row">
                        <div className={`lt-item lt-item--${status}`}>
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
                                        {isActive && <span className="lt-live-pulse" />}
                                        {isDisrupted && <span className="lt-chip-icon">⚠</span>}
                                        {STATUS_LABEL[status]}
                                    </span>
                                    {isVersioned && (
                                        <span className="lt-version-badge">v{versions.length}</span>
                                    )}
                                    {/* Edit button — upcoming activities only */}
                                    {status === 'upcoming' && onEditSpot && (
                                        <button
                                            onClick={() => onEditSpot(act)}
                                            title="Edit this spot"
                                            style={{
                                                background: 'rgba(167,139,250,0.12)',
                                                border: '1px solid rgba(167,139,250,0.3)',
                                                borderRadius: 6,
                                                color: '#a78bfa',
                                                fontSize: 11,
                                                padding: '2px 8px',
                                                cursor: 'pointer',
                                                fontWeight: 600,
                                                lineHeight: 1.6,
                                                marginLeft: 'auto',
                                            }}
                                        >
                                            ✏️ Edit
                                        </button>
                                    )}
                                </div>
                                <p className="lt-name">{act.name}</p>
                                {act.duration && <p className="lt-dur">{act.duration}</p>}

                                {/* ETA drift label */}
                                {isActive && (etaDriftMinutes ?? 0) > 0 && (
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

                        {/* Transport connector between stops */}
                        {showTransport && !isLast && act.transport_to_next && (
                            <TransportConnector
                                mode={act.transport_to_next}
                                travelMins={act.travel_mins_to_next}
                            />
                        )}
                    </div>
                );
            })}
        </div>
    );
}
