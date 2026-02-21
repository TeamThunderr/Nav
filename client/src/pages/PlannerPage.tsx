import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateItinerary } from '../data/mockItinerary';
import DayTabs from '../components/planner/DayTabs';
import ItineraryTimeline from '../components/planner/ItineraryTimeline';
import ItineraryMap from '../components/planner/ItineraryMap';
import ConfirmBar from '../components/planner/ConfirmBar';

export default function PlannerPage() {
    const navigate = useNavigate();
    const query = sessionStorage.getItem('travaultQuery') ?? 'Trip to Chennai';

    const { cityName, center, days } = useMemo(() => generateItinerary(query), [query]);

    const [activeDay, setActiveDay] = useState(0);
    const [hoveredId, setHoveredId] = useState<number | null>(null);

    const currentActivities = days[activeDay]?.activities ?? [];
    const totalActivities = days.reduce((s, d) => s + d.activities.length, 0);

    return (
        <div className="planner-root">
            <header className="planner-topbar">
                <button className="planner-back" onClick={() => navigate('/')}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Back
                </button>
                <div className="planner-title">
                    <span className="planner-dest">{cityName}</span>
                    <span className="planner-subtitle">{days.length} days · AI-generated plan</span>
                </div>
                <DayTabs days={days} active={activeDay} onChange={setActiveDay} />
            </header>

            <div className="planner-body">
                <aside className="planner-sidebar">
                    <div className="sidebar-scroll">
                        <ItineraryTimeline
                            activities={currentActivities}
                            hoveredId={hoveredId}
                            onHover={setHoveredId}
                        />
                    </div>
                </aside>

                <main className="planner-map-panel">
                    <ItineraryMap
                        activities={currentActivities}
                        center={center}
                        hoveredId={hoveredId}
                        onMarkerHover={setHoveredId}
                    />
                </main>
            </div>

            <ConfirmBar
                cityName={cityName}
                totalDays={days.length}
                totalActivities={totalActivities}
                onConfirm={() => { }}
            />
        </div>
    );
}
