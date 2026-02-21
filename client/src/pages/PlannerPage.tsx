import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import TravelLoader from '../components/TravelLoader';
import { generateItinerary, Activity } from '../data/mockItinerary';
import DayTabs from '../components/planner/DayTabs';
import ItineraryTimeline from '../components/planner/ItineraryTimeline';
import ItineraryMap from '../components/planner/ItineraryMap';
import ConfirmBar from '../components/planner/ConfirmBar';
import EditActivityModal, { parseDurationMins, parseTimeMins, formatTimeMins } from '../components/planner/EditActivityModal';
import ChatSidebar from '../components/planner/ChatSidebar';
import ChangePlanModal from '../components/planner/ChangePlanModal';
import { api } from '../services/api';

// Generic activity type from the API (replaces mockItinerary.Activity)
interface Activity {
    id: string;
    name: string;
    category: 'food' | 'attraction' | 'transit' | 'hotel';
    time: string;
    duration: string;
    description: string;
    coords: [number, number];
    nearby_food?: string[];
    nearby_accommodation?: string[];
    weather_sensitive?: boolean;
    crowd_sensitivity?: number;
}

interface Day {
    label: string;
    date: string;
    activities: Activity[];
}

interface Itinerary {
    cityName: string;
    center: [number, number];
    days: Day[];
    aiComment?: string;
}

// ── Loading Screen ────────────────────────────────────────────
function LoadingScreen({ message }: { message: string }) {
    return (
        <div className="planner-loading">
            <div style={{ textAlign: 'center' }}>
                <div style={{
                    width: 48, height: 48, borderRadius: '50%',
                    border: '3px solid rgba(0,201,255,0.2)',
                    borderTopColor: '#00c9ff',
                    animation: 'spin 0.8s linear infinite',
                    margin: '0 auto 16px'
                }} />
                {message}
            </div>
        </div>
    );
}

// ── Error Screen ──────────────────────────────────────────────
function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <div className="planner-loading" style={{ flexDirection: 'column', gap: 16 }}>
            <div style={{ color: '#ff6b6b', fontSize: 18, fontWeight: 700 }}>⚠️ Could not load plan</div>
            <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 14, maxWidth: 400, textAlign: 'center' }}>{message}</div>
            <button
                onClick={onRetry}
                style={{
                    marginTop: 8, padding: '10px 24px',
                    background: 'linear-gradient(135deg, #009dcc, #00c9ff)',
                    border: 'none', borderRadius: 10, color: '#fff',
                    fontWeight: 700, cursor: 'pointer', fontSize: 14
                }}
            >
                Retry
            </button>
        </div>
    );
}

export default function PlannerPage() {
    const navigate = useNavigate();

    // Raw query from previous screen (voice input, text input etc.)
    const rawQuery = sessionStorage.getItem('travault_query') ?? 'I want to visit Chennai for 2 days';

    // ── All hooks declared at top level ──────────────────────────
    const [phase, setPhase] = useState<'parsing' | 'generating' | 'ready' | 'error'>('parsing');
    const [errorMsg, setErrorMsg] = useState('');

    const [itinerary, setItinerary] = useState<Itinerary | null>(null);
    const [currentIntent, setCurrentIntent] = useState<any>(null);

    const [activeDay, setActiveDay] = useState(0);
    const [isTabLoading, setIsTabLoading] = useState(false);
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const [isChangeModalOpen, setIsChangeModalOpen] = useState(false);
    const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

    const handleTabChange = async (idx: number) => {
        setIsTabLoading(true);
        await new Promise(r => setTimeout(r, 800));
        setActiveDay(idx);
        setIsTabLoading(false);
    };

    // ── Effect: load plan (from sessionStorage if pre-built, else re-fetch) ────
    const loadPlan = async (query: string, existingIntent?: any) => {
        try {
            let intent = existingIntent;

            if (!intent || !intent.city) {
                // Step 1 — Ask Ollama to parse the user's query
                setPhase('parsing');
                const parsed = await api.parseIntent({ transcript: query }) as any;
                intent = parsed.intent;
                sessionStorage.setItem('travault_intent', JSON.stringify(intent));
            }

            setCurrentIntent(intent);
            setPhase('generating');

            // Step 2 — Generate plan from real JSON data using the parsed intent
            const plan = await api.generatePlan(intent) as Itinerary;
            setItinerary(plan);
            setPhase('ready');

        } catch (err: any) {
            console.error('[PlannerPage] Failed to load plan:', err);
            setErrorMsg(err.message || 'Unknown error. Make sure Ollama is running.');
            setPhase('error');
        }
    };

    useEffect(() => {
        // Check if LandingPage already built the plan (fast path)
        const stored = sessionStorage.getItem('travault_plan');
        const storedIntent = sessionStorage.getItem('travault_intent');

        if (stored) {
            try {
                const plan = JSON.parse(stored) as Itinerary;
                const intent = storedIntent ? JSON.parse(storedIntent) : null;
                // Keep the plan in sessionStorage so the user can refresh without re-fetching.
                // LandingPage overwrites it when the user starts a new trip.
                setItinerary(plan);
                setCurrentIntent(intent);
                setPhase('ready');
                return;
            } catch {
                // Corrupted data — fall through to re-fetch
                sessionStorage.removeItem('travault_plan');
            }
        }

        // Fallback: re-run the full pipeline (user landed here directly without going through home)
        const storedIntentObj = storedIntent ? JSON.parse(storedIntent) : null;
        loadPlan(rawQuery, storedIntentObj?.city ? storedIntentObj : null);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);


    // ── Chat sidebar handler — re-parses and re-generates ─────────
    const handleUpdatePlan = async (newIntent: any) => {
        setPhase('generating');
        try {
            const plan = await api.generatePlan(newIntent) as Itinerary;
            setItinerary(plan);
            setCurrentIntent(newIntent);
            setActiveDay(0);
            sessionStorage.setItem('travault_intent', JSON.stringify(newIntent));
            setPhase('ready');
        } catch (err: any) {
            console.error('Failed to update plan:', err);
            setErrorMsg(err.message || 'Failed to refresh plan.');
            setPhase('error');
        }
    };

    // ── Change Plan modal — add a spot manually ───────────────────
    const handleAddPlace = (placeName: string) => {
        if (!itinerary) return;
        const center = itinerary.center;
        const cityName = itinerary.cityName;
        const newActivity: Activity = {
            id: `act-manual-${Date.now()}`,
            name: placeName,
            category: 'attraction',
            time: '10:00 AM',
            duration: '2 hrs',
            description: `Manually added destination in ${cityName}.`,
            coords: [center[0] + (Math.random() - 0.5) * 0.05, center[1] + (Math.random() - 0.5) * 0.05],
            nearby_food: [],
            nearby_accommodation: []
        };
        const newDays = [...itinerary.days];
        newDays[activeDay] = {
            ...newDays[activeDay],
            activities: [...newDays[activeDay].activities, newActivity]
        };
        setItinerary({ ...itinerary, days: newDays });
        setIsChangeModalOpen(false);
    };

    // ── Edit activity inline ──────────────────────────────────────
    const handleSaveActivity = (updated: Activity) => {
        if (!itinerary) return;
        const newDays = itinerary.days.map(day => ({
            ...day,
            activities: day.activities.map(a => a.id === updated.id ? updated : a)
        }));
        setItinerary({ ...itinerary, days: newDays });
        setEditingActivity(null);
    };

    // ── Render phase gates ────────────────────────────────────────
    if (phase === 'parsing') return <LoadingScreen message="🧠 Asking Ollama to understand your trip..." />;
    if (phase === 'generating') return <LoadingScreen message="🗺️ Building your AI itinerary from real data..." />;
    if (phase === 'error') return (
        <ErrorScreen
            message={errorMsg}
            onRetry={() => loadPlan(rawQuery, currentIntent)}
        />
    );
    if (!itinerary) return <LoadingScreen message="Preparing your plan..." />;

    // ── Resolved data ─────────────────────────────────────────────
    const { cityName, center, days } = itinerary;
    const currentActivities = days[activeDay]?.activities ?? [];
    const totalActivities = days.reduce((s, d) => s + d.activities.length, 0);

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
                    <span className="planner-subtitle">{days.length} day{days.length !== 1 ? 's' : ''} · Llama 3 AI Plan</span>
                </div>
                <DayTabs days={days} active={activeDay} onChange={handleTabChange} />
                <button className="change-plan-btn" onClick={() => setIsChangeModalOpen(true)}>
                    Change Plan
                </button>
            </header>

            <div className="planner-body">
                {/* Left: Timeline */}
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
                        itinerary={itinerary}
                    />
                </aside>
            </div>

            <ConfirmBar
                cityName={cityName}
                totalDays={days.length}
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

            {isChangeModalOpen && (
                <ChangePlanModal
                    city={cityName}
                    onClose={() => setIsChangeModalOpen(false)}
                    onAddPlace={handleAddPlace}
                />
            )}

            <TravelLoader isVisible={isTabLoading} message="Recalibrating itinerary for selected date" />
        </div>
    );
}
