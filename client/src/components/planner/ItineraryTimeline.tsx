import type { Activity } from '../../data/mockItinerary';
import { CATEGORY_ICONS } from './DayTabs';

interface Props {
    activities: Activity[];
    hoveredId: string | null;
    onHover: (id: string | null) => void;
    onEdit: (activity: Activity) => void;
}

const CATEGORY_COLORS: Record<string, string> = {
    attraction: '#00c9ff',
    food: '#34d399',
    transit: '#fbbf24',
    hotel: '#f472b6',
};

export default function ItineraryTimeline({ activities, hoveredId, onHover, onEdit }: Props) {
    return (
        <div className="timeline">
            {activities.map((act, i) => (
                <div
                    key={act.id}
                    className={`timeline-item${hoveredId === act.id ? ' timeline-item--active' : ''}`}
                    onMouseEnter={() => onHover(act.id)}
                    onMouseLeave={() => onHover(null)}
                >
                    {/* Connector line */}
                    {i < activities.length - 1 && <div className="timeline-connector" />}

                    {/* Number badge */}
                    <div
                        className="timeline-num"
                        style={{ background: CATEGORY_COLORS[act.category] ?? '#00c9ff' }}
                    >
                        {i + 1}
                    </div>

                    {/* Content */}
                    <div className="timeline-content">
                        <div className="timeline-header">
                            <span className="timeline-time">{act.time}</span>
                            <span className="timeline-icon">{CATEGORY_ICONS[act.category]}</span>
                            {act.duration && (
                                <span className="timeline-duration">{act.duration}</span>
                            )}
                            <button
                                className="timeline-edit-btn"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onEdit(act);
                                }}
                                title="Edit Activity"
                            >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" strokeLinecap="round" strokeLinejoin="round" />
                                    <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </button>
                        </div>
                        <div className="timeline-name">{act.name}</div>

                        {/* Smart Insights Row */}
                        {(act.weather_sensitive || (act.crowd_sensitivity ?? 0) > 0.7) && (
                            <div className="timeline-insights">
                                {act.weather_sensitive && (
                                    <span className="insight-badge insight-badge--weather" title="Weather Sensitive">
                                        🌧️ Weather Sensitive
                                    </span>
                                )}
                                {(act.crowd_sensitivity ?? 0) > 0.7 && (
                                    <span className="insight-badge insight-badge--crowd" title="High Crowd Density">
                                        👥 High Crowds
                                    </span>
                                )}
                            </div>
                        )}

                        <div className="timeline-desc">{act.description}</div>

                    </div>
                </div>
            ))}
        </div>
    );
}

