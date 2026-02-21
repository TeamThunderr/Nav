import { useState, useMemo, useEffect, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateItinerary, Activity } from '../data/mockItinerary';
import DayTabs from '../components/planner/DayTabs';
import ItineraryTimeline from '../components/planner/ItineraryTimeline';
import ItineraryMap from '../components/planner/ItineraryMap';
import ConfirmBar from '../components/planner/ConfirmBar';
import EditActivityModal from '../components/planner/EditActivityModal';
import ChatSidebar from '../components/planner/ChatSidebar';
import ChangePlanModal from '../components/planner/ChangePlanModal';
import { api } from '../services/api';

export default function PlannerPage() {
    const navigate = useNavigate();
    const rawQuery = sessionStorage.getItem('travault_query') ?? 'Trip to Chennai';
    const storedIntent = JSON.parse(sessionStorage.getItem('travault_intent') ?? '{}');

    const initialData = useMemo(() => generateItinerary(query), [query]);

    // Dynamic itinerary state
    const [itineraryDays, setItineraryDays] = useState(initialData.days);
    const [cityName] = useState(initialData.cityName);
    const [center] = useState(initialData.center);

    const [activeDay, setActiveDay] = useState(0);
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const [isChangeModalOpen, setIsChangeModalOpen] = useState(false);

    useEffect(() => {
        async function fetchPlan() {
            try {
                // Use storedIntent if available, otherwise just use the raw query as fallback context
                const data = await api.generatePlan(storedIntent) as any;
                setItinerary(data);
            } catch (err) {
                console.error('Failed to generate plan', err);
            } finally {
                setIsLoading(false);
            }
        }
        fetchPlan();
    }, []);

    const handleUpdatePlan = async (newIntent: any) => {
        setIsLoading(true);
        try {
            const data = await api.generatePlan(newIntent) as any;
            setItinerary(data);
            setCurrentIntent(newIntent);
            setActiveDay(0);
            sessionStorage.setItem('travault_intent', JSON.stringify(newIntent));
        } catch (err) {
            console.error('Failed to update plan', err);
        } finally {
            setIsLoading(false);
        }
    };

    const handleAddPlace = (placeName: string) => {
        if (!itinerary) return;
        const newItinerary = { ...itinerary };
        const { center, cityName } = itinerary;

        const newActivity = {
            id: `act-manual-${Date.now()}`,
            name: placeName,
            category: 'attraction',
            time: '10:00 AM',
            duration: '2h',
            description: `Manually added destination in ${cityName}.`,
            coords: [center[0] + (Math.random() - 0.5) * 0.05, center[1] + (Math.random() - 0.5) * 0.05],
            nearby_food: [],
            nearby_accommodation: []
        };
        newItinerary.days[activeDay].activities.push(newActivity);
        setItinerary(newItinerary);
        setIsChangeModalOpen(false);
    };

    if (isLoading && !itinerary) {
        return <div className="planner-loading">Building your smart itinerary...</div>;
    }

    const { cityName, center, days } = itinerary || { cityName: 'Chennai', center: [80.27, 13.08], days: [] };    const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

    const currentActivities = itineraryDays[activeDay]?.activities ?? [];
    const totalActivities = itineraryDays.reduce((s: number, d: any) => s + d.activities.length, 0);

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
        <div className="planner-root planner-3col">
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
                <DayTabs days={itineraryDays} active={activeDay} onChange={setActiveDay} />
                <button className="change-plan-btn" onClick={() => setIsChangeModalOpen(true)}>
                    Change Plan
                </button>
            </header>

            <div className="planner-body">
                {/* Left: Plan */}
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

                {/* Center: Map */}
                <main className="planner-map-panel">
                    <ItineraryMap
                        activities={currentActivities}
                        center={center}
                        hoveredId={hoveredId}
                        onMarkerHover={setHoveredId}
                    />
                </main>

                {/* Right: Chat */}
                <aside className="planner-chat-panel">
                    <ChatSidebar
                        onUpdatePlan={handleUpdatePlan}
                        initialQuery={rawQuery}
                        currentIntent={currentIntent}
                    />
                </aside>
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

            {isChangeModalOpen && (
                <ChangePlanModal
                    city={cityName}
                    onClose={() => setIsChangeModalOpen(false)}
                    onAddPlace={handleAddPlace}
                />
            )}
        </div>
    );
}
