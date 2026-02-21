import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateItinerary, Activity } from '../data/mockItinerary';
import DayTabs from '../components/planner/DayTabs';
import ItineraryTimeline from '../components/planner/ItineraryTimeline';
import ItineraryMap from '../components/planner/ItineraryMap';
import ConfirmBar from '../components/planner/ConfirmBar';
import EditActivityModal from '../components/planner/EditActivityModal';

export default function PlannerPage() {
    const navigate = useNavigate();
    const query = sessionStorage.getItem('travaultQuery') ?? 'Trip to Chennai';

    const initialData = useMemo(() => generateItinerary(query), [query]);

    // Dynamic itinerary state
    const [itineraryDays, setItineraryDays] = useState(initialData.days);
    const [cityName] = useState(initialData.cityName);
    const [center] = useState(initialData.center);

    const [activeDay, setActiveDay] = useState(0);
    const [hoveredId, setHoveredId] = useState<number | null>(null);
    const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

    const currentActivities = itineraryDays[activeDay]?.activities ?? [];
    const totalActivities = itineraryDays.reduce((s, d) => s + d.activities.length, 0);

    const handleSaveActivity = (updated: Activity) => {
        const newDays = [...itineraryDays];
        const dayIdx = Math.floor((updated.id - 1) / 10);
        const actIdx = newDays[dayIdx].activities.findIndex(a => a.id === updated.id);

        if (actIdx !== -1) {
            newDays[dayIdx].activities[actIdx] = updated;
            setItineraryDays(newDays);
        }
        setEditingActivity(null);
    };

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
                    <span className="planner-subtitle">{itineraryDays.length} days · AI-generated plan</span>
                </div>
                <DayTabs days={itineraryDays} active={activeDay} onChange={setActiveDay} />
            </header>

            <div className="planner-body">
                <aside className="planner-sidebar">
                    <div className="sidebar-scroll">
                        <ItineraryTimeline
                            activities={currentActivities}
                            hoveredId={hoveredId}
                            onHover={setHoveredId}
                            onEdit={setEditingActivity}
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
                totalDays={itineraryDays.length}
                totalActivities={totalActivities}
                onConfirm={() => { }}
            />

            {editingActivity && (
                <EditActivityModal
                    activity={editingActivity}
                    cityName={cityName}
                    onSave={handleSaveActivity}
                    onClose={() => setEditingActivity(null)}
                />
            )}
        </div>
    );
}
