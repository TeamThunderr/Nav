import type { Activity } from '../../data/mockItinerary';
import { CATEGORY_ICONS } from './DayTabs';

interface Props {
    activities: Activity[];
    hoveredId: number | null;
    onHover: (id: number | null) => void;
}

const CATEGORY_COLORS: Record<string, string> = {
    attraction: '#00c9ff',
    food: '#34d399',
    transit: '#fbbf24',
    hotel: '#f472b6',
};

export default function ItineraryTimeline({ activities, hoveredId, onHover }: Props) {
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
                        </div>
                        <div className="timeline-name">{act.name}</div>
                        <div className="timeline-desc">{act.description}</div>
                    </div>
                </div>
            ))}
        </div>
    );
}

