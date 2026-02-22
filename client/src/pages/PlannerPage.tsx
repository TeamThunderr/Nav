import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import TravelLoader from '../components/TravelLoader';
import { generateItinerary, Activity } from '../data/mockItinerary';
import DayTabs from '../components/planner/DayTabs';
import ItineraryTimeline from '../components/planner/ItineraryTimeline';
import ItineraryMap from '../components/planner/ItineraryMap';
import ConfirmBar from '../components/planner/ConfirmBar';
import EditActivityModal, { parseDurationMins, parseTimeMins, formatTimeMins } from '../components/planner/EditActivityModal';
import ChatBot from '../components/planner/ChatBot';

export default function PlannerPage() {
    const navigate = useNavigate();
    const query = sessionStorage.getItem('travaultQuery') ?? 'Trip to Chennai';

    const initialData = useMemo(() => generateItinerary(query), [query]);

    const [itineraryDays, setItineraryDays] = useState(initialData.days);
    const [cityName] = useState(initialData.cityName);
    const [center] = useState(initialData.center);

    const [activeDay, setActiveDay] = useState(0);
    const [isTabLoading, setIsTabLoading] = useState(false);
    const [hoveredId, setHoveredId] = useState<number | null>(null);
    const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

    const handleTabChange = async (idx: number) => {
        setIsTabLoading(true);
        await new Promise(r => setTimeout(r, 800));
        setActiveDay(idx);
        setIsTabLoading(false);
    };

    const currentActivities = itineraryDays[activeDay]?.activities ?? [];
    const totalActivities = itineraryDays.reduce((s, d) => s + d.activities.length, 0);

    /**
     * Replace the edited activity and cascade subsequent events by deltaMins.
     * deltaMins = newDurationMins - oldDurationMins
     */
    const handleSaveActivity = (updated: Activity, deltaMins: number) => {
        setItineraryDays(prev => {
            const newDays = prev.map(day => ({ ...day, activities: [...day.activities] }));

            // Find which day contains this activity
            const dayIdx = newDays.findIndex(day => day.activities.some(a => a.id === updated.id));
            if (dayIdx === -1) return prev;

            const acts = newDays[dayIdx].activities;
            const actIdx = acts.findIndex(a => a.id === updated.id);
            if (actIdx === -1) return prev;

            // Replace the activity
            acts[actIdx] = { ...updated };

            // Cascade: shift all subsequent activities by deltaMins
            if (deltaMins !== 0) {
                for (let i = actIdx + 1; i < acts.length; i++) {
                    const currentTimeMins = parseTimeMins(acts[i].time);
                    const newTimeMins = currentTimeMins + deltaMins;
                    acts[i] = { ...acts[i], time: formatTimeMins(newTimeMins) };
                }
            }

            return newDays;
        });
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
                <DayTabs days={itineraryDays} active={activeDay} onChange={handleTabChange} />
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
                    dayActivities={currentActivities}
                    onSave={handleSaveActivity}
                    onClose={() => setEditingActivity(null)}
                />
            )}

            <TravelLoader isVisible={isTabLoading} message="Recalibrating itinerary for selected date" />
            <ChatBot />
        </div>
    );
}
