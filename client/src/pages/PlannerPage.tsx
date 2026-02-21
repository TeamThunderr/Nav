import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import TravelLoader from '../components/TravelLoader';
import { Activity } from '../data/mockItinerary';
import ItineraryTimeline from '../components/planner/ItineraryTimeline';
import ItineraryMap from '../components/planner/ItineraryMap';
import ConfirmBar from '../components/planner/ConfirmBar';
import EditActivityModal from '../components/planner/EditActivityModal';
import ChatSidebar from '../components/planner/ChatSidebar';
import ChangePlanModal from '../components/planner/ChangePlanModal';
import { api } from '../services/api';

// --- Interfaces ---
interface Day { label: string; date: string; activities: Activity[]; }
interface Itinerary { cityName: string; center: [number, number]; days: Day[]; aiComment?: string; personalizedIntro?: string; }
interface WizardProfile { fullName: string; preference: string; travelType: string; }

// --- Icons ---
const TRAVEL_ICONS: Record<string, string> = { solo: '🧍', couple: '💑', friends: '🎉', family: '🏠', group: '👨‍👩‍👧' };

// --- Helpers ---
function Spinner() {
    return <div style={{ width: 40, height: 40, borderRadius: '50%', border: '3px solid rgba(0,201,255,0.15)', borderTopColor: '#00c9ff', animation: 'spin 0.8s linear infinite' }} />;
}

function LoadingScreen({ message }: { message: string }) {
    return (
        <div className="planner-loading" style={{ background: '#07090f' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
                <Spinner />
                <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 14 }}>{message}</span>
            </div>
        </div>
    );
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <div className="planner-loading" style={{ flexDirection: 'column', gap: 16, background: '#07090f' }}>
            <div style={{ color: '#ff6b6b', fontSize: 18, fontWeight: 700 }}>⚠️ Couldn't load plan</div>
            <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13, maxWidth: 380, textAlign: 'center' }}>{message}</div>
            <button onClick={onRetry} className="pnr-retry-btn">Retry</button>
        </div>
    );
}

// --- Main Component ---
export default function PlannerPage() {
    const navigate = useNavigate();
    const rawQuery = sessionStorage.getItem('travault_query') ?? 'I want to visit Ooty for 3 days';

    // -- State --
    const [wizard, setWizard] = useState<WizardProfile>(() => {
        try { const r = sessionStorage.getItem('travault_profile'); if (r) return JSON.parse(r); }
        catch { }
        return { fullName: '', preference: 'balanced', travelType: 'solo' };
    });

    const [phase, setPhase] = useState<'parsing' | 'generating' | 'ready' | 'error'>('parsing');
    const [errorMsg, setErrorMsg] = useState('');
    const [itinerary, setItinerary] = useState<Itinerary | null>(null);
    const [currentIntent, setCurrentIntent] = useState<any>(null);
    const [activeDay, setActiveDay] = useState(0);
    const [isTabLoading, setIsTabLoading] = useState(false);
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const [isChangeModalOpen, setIsChangeModalOpen] = useState(false);
    const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
    const [chatOpen, setChatOpen] = useState(false);
    const [mode, setMode] = useState<'planning' | 'explore'>('planning');
    const [showToast, setShowToast] = useState(false);

    // -- User Centric Editable State --
    const [cityName, setCityName] = useState('');
    const [departureDate, setDepartureDate] = useState('Mar 12, 2026');
    const [returnDate, setReturnDate] = useState('Mar 15, 2026');
    const [travelersCount, setTravelersCount] = useState(1);
    const [pace, setPace] = useState('balanced'); // relaxed | balanced | fast

    // -- Effects --
    useEffect(() => {
        if (mode === 'explore') {
            setShowToast(true);
            const t = setTimeout(() => setShowToast(false), 3000);
            return () => clearTimeout(t);
        }
    }, [mode]);

    const loadPlan = async (query: string, existingIntent?: any) => {
        try {
            let intent = existingIntent;
            if (!intent?.city) {
                setPhase('parsing');
                const parsed = await api.parseIntent({ transcript: query }) as any;
                intent = parsed.intent;
                sessionStorage.setItem('travault_intent', JSON.stringify(intent));
            }
            setCurrentIntent(intent);
            setPhase('generating');

            // Enrichment logic
            const plan = await api.generatePlan(intent) as Itinerary;
            const enrichedPlan: Itinerary = {
                ...plan,
                personalizedIntro: `Here’s a ${plan.days.length}-day ${pace} ${intent.city} plan designed for a ${wizard.travelType} who enjoys ${wizard.preference} traveling.`,
                days: plan.days.map(d => ({
                    ...d,
                    activities: d.activities.map(a => ({
                        ...a,
                        guide: {
                            history: `Historical significance of ${a.name}...`,
                            reasoning: `Selected for this time slot to optimize ${pace} pace and minimize travel time.`,
                            tips: ['Wear comfortable shoes', 'Arrive 10 mins early'],
                            nearby: ['Cafe Coffee Day', 'Local Viewpoint'],
                            nextStopTip: `The walk to the next stop takes about 15 minutes through scenic trails.`
                        }
                    }))
                }))
            };

            setItinerary(enrichedPlan);
            setCityName(enrichedPlan.cityName);
            setPhase('ready');
        } catch (err: any) {
            setErrorMsg(err.message || 'Unknown error. Make sure Ollama is running.');
            setPhase('error');
        }
    };

    useEffect(() => {
        const stored = sessionStorage.getItem('travault_plan');
        const storedIntent = sessionStorage.getItem('travault_intent');
        if (stored) {
            try {
                const p = JSON.parse(stored) as Itinerary;
                setItinerary(p);
                setCityName(p.cityName);
                setCurrentIntent(storedIntent ? JSON.parse(storedIntent) : null);
                setPhase('ready'); return;
            } catch { sessionStorage.removeItem('travault_plan'); }
        }
        const si = storedIntent ? JSON.parse(storedIntent) : null;
        loadPlan(rawQuery, si?.city ? si : null);
    }, []);

    // -- Cost Calculation Logic --
    const costBreakdown = useMemo(() => {
        if (!itinerary) return { total: 0, stay: 0, food: 0, transport: 0, tickets: 0 };
        const daysCount = itinerary.days.length;
        const multiplier = wizard.preference === 'budget' ? 0.6 : wizard.preference === 'premium' ? 2.5 : 1;

        const stay = 120 * daysCount * multiplier;
        const food = 50 * daysCount * multiplier * travelersCount;
        const transport = 80 * multiplier;
        const tickets = 40 * multiplier * travelersCount;
        const total = stay + food + transport + tickets;

        return { total, stay, food, transport, tickets };
    }, [itinerary, wizard.preference, travelersCount]);

    const handleUpdatePlan = async () => {
        setPhase('generating');
        try {
            const updatedIntent = { ...currentIntent, city: cityName };
            const plan = await api.generatePlan(updatedIntent) as Itinerary;
            setItinerary(plan); setCityName(plan.cityName); setActiveDay(0);
            setPhase('ready');
        } catch (err: any) { setErrorMsg(err.message || 'Failed to refresh plan.'); setPhase('error'); }
    };

    const handleTabChange = async (idx: number) => {
        if (idx === activeDay) return;
        setIsTabLoading(true);
        await new Promise(r => setTimeout(r, 600));
        setActiveDay(idx);
        setIsTabLoading(false);
    };

    const handleAddPlace = (placeName: string) => {
        if (!itinerary) return;
        const newAct: Activity = {
            id: `act-manual-${Date.now()}`, name: placeName, category: 'attraction',
            time: '10:00 AM', duration: '2 hrs',
            description: `Manually added in ${itinerary.cityName}.`,
            coords: [itinerary.center[0] + (Math.random() - 0.5) * 0.01, itinerary.center[1] + (Math.random() - 0.5) * 0.01],
        };
        const newDays = [...itinerary.days];
        newDays[activeDay] = { ...newDays[activeDay], activities: [...newDays[activeDay].activities, newAct] };
        setItinerary({ ...itinerary, days: newDays });
        setIsChangeModalOpen(false);
    };

    const handleSaveActivity = (updated: Activity, deltaMins: number) => {
        if (!itinerary) return;
        setItinerary({
            ...itinerary,
            days: itinerary.days.map(d => ({
                ...d,
                activities: d.activities.map(a => a.id === updated.id ? updated : a)
            }))
        });
        setEditingActivity(null);
    };

    if (phase === 'parsing') return <LoadingScreen message="🧠 Understanding your trip with Ollama..." />;
    if (phase === 'generating') return <LoadingScreen message="🗺️ Building your personalized itinerary..." />;
    if (phase === 'error') return <ErrorScreen message={errorMsg} onRetry={() => loadPlan(rawQuery, currentIntent)} />;
    if (!itinerary) return <LoadingScreen message="Preparing your plan..." />;

    const currentActivities = itinerary.days[activeDay]?.activities ?? [];
    const totalActivities = itinerary.days.reduce((s, d) => s + d.activities.length, 0);

    return (
        <div className="icp-root">
            {/* Ambient Background */}
            <div className="icp-ambient-bg">
                <div className="icp-ambient-blob icp-ambient-blob--1" />
                <div className="icp-ambient-blob icp-ambient-blob--2" />
            </div>

            {/* ══ HEADER ══════════════════════════════════════════════ */}
            <motion.header
                className={`icp-header ${mode === 'explore' ? 'icp-header--compact' : ''}`}
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
            >
                <div className="icp-header-left">
                    <button className="icp-back" onClick={() => navigate('/')} title="Back">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                    <div className="icp-logo"><span className="icp-logo-star">✦</span><span className="icp-logo-text">TRAVAULT</span></div>
                </div>

                <div className="icp-mode-toggle">
                    <button className={`icp-mode-btn ${mode === 'planning' ? 'icp-mode-btn--active' : ''}`} onClick={() => setMode('planning')}>Planning</button>
                    <button className={`icp-mode-btn ${mode === 'explore' ? 'icp-mode-btn--active' : ''}`} onClick={() => setMode('explore')}>Explore</button>
                </div>

                <div className="icp-header-right">
                    <button className="icp-action-btn" onClick={handleUpdatePlan}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" /></svg>
                        Refresh AI Plan
                    </button>
                </div>
            </motion.header>

            {/* ══ BODY ══════════════════════════════════════════════ */}
            <div className="icp-body">
                <div className="icp-pane-container">
                    <AnimatePresence mode="popLayout">
                        {mode === 'planning' ? (
                            <motion.div key="planning" className="icp-pane-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                                <motion.aside className="icp-planning-left" initial={{ width: '0%' }} animate={{ width: '70%' }}>
                                    <div className="icp-timeline-pane-header" style={{ padding: '32px 40px' }}>
                                        <div style={{ display: 'flex', gap: '40px', alignItems: 'flex-start', marginBottom: '24px' }}>
                                            <div style={{ flex: 1 }}>
                                                <input
                                                    className="icp-editable-field"
                                                    style={{ fontSize: '32px', fontWeight: 800, letterSpacing: '-0.04em', width: '100%' }}
                                                    value={cityName} onChange={e => setCityName(e.target.value)}
                                                />
                                                <div style={{ display: 'flex', gap: '16px', marginTop: '8px', fontSize: '12px', color: 'rgba(255,255,255,0.4)', fontWeight: 600 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                        <span>📅</span>
                                                        <input className="icp-editable-field" value={departureDate} onChange={e => setDepartureDate(e.target.value)} style={{ width: '80px' }} />
                                                        <span>–</span>
                                                        <input className="icp-editable-field" value={returnDate} onChange={e => setReturnDate(e.target.value)} style={{ width: '80px' }} />
                                                    </div>
                                                    <div className="icp-divider" style={{ background: 'rgba(255,255,255,0.1)' }} />
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                        <span>👥</span>
                                                        <select className="icp-editable-field" value={wizard.travelType} onChange={e => setWizard({ ...wizard, travelType: e.target.value })}>
                                                            {Object.keys(TRAVEL_ICONS).map(k => <option key={k} value={k}>{k.charAt(0).toUpperCase() + k.slice(1)}</option>)}
                                                        </select>
                                                    </div>
                                                    <div className="icp-divider" style={{ background: 'rgba(255,255,255,0.1)' }} />
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                        <span>🏃</span>
                                                        <select className="icp-editable-field" value={pace} onChange={e => setPace(e.target.value)}>
                                                            <option value="relaxed">Relaxed</option>
                                                            <option value="balanced">Balanced</option>
                                                            <option value="fast">Fast</option>
                                                        </select>
                                                    </div>
                                                    <div className="icp-divider" style={{ background: 'rgba(255,255,255,0.1)' }} />
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                        <span>💰</span>
                                                        <select className="icp-editable-field" value={wizard.preference} onChange={e => setWizard({ ...wizard, preference: e.target.value })}>
                                                            <option value="budget">Value</option>
                                                            <option value="balanced">Standard</option>
                                                            <option value="premium">Premium</option>
                                                        </select>
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="icp-day-selector">
                                                {itinerary.days.map((day, i) => (
                                                    <button key={i} className={`icp-day-btn${activeDay === i ? ' icp-day-btn--active' : ''}`} onClick={() => handleTabChange(i)}>D{i + 1}</button>
                                                ))}
                                            </div>
                                        </div>
                                        <div style={{ fontSize: '15px', color: 'rgba(255,255,255,0.6)', fontStyle: 'italic', maxWidth: '600px', lineHeight: 1.6 }}>
                                            "{itinerary.personalizedIntro}"
                                        </div>
                                    </div>
                                    <div className="icp-timeline-scroll" style={{ padding: '0 40px 100px' }}>
                                        <ItineraryTimeline activities={currentActivities} hoveredId={hoveredId} onHover={setHoveredId} onEdit={setEditingActivity} mode="planning" />
                                    </div>
                                </motion.aside>

                                <motion.div className="icp-planning-right">
                                    <ItineraryMap activities={currentActivities} center={itinerary.center} hoveredId={hoveredId} onMarkerHover={setHoveredId} mode="planning" />
                                    <div className="icp-mini-map-overlay" />
                                </motion.div>

                                <ConfirmBar
                                    cityName={cityName} totalDays={itinerary.days.length} totalActivities={totalActivities}
                                    costData={costBreakdown} onConfirm={() => setMode('explore')}
                                />
                            </motion.div>
                        ) : (
                            <motion.div key="explore" className="icp-pane-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                                <div className="icp-explore-map">
                                    <ItineraryMap activities={currentActivities} center={itinerary.center} hoveredId={hoveredId} onMarkerHover={setHoveredId} mode="explore" />
                                </div>
                                <motion.div className="icp-explore-drawer" initial={{ y: '80%' }} animate={{ y: 0 }}>
                                    <div className="icp-drawer-handle" />
                                    <ItineraryTimeline activities={currentActivities} hoveredId={hoveredId} onHover={setHoveredId} onEdit={setEditingActivity} mode="explore" />
                                </motion.div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </div>

            <AnimatePresence>
                {showToast && (
                    <motion.div initial={{ opacity: 0, y: 40, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }} exit={{ opacity: 0, y: 40, x: '-50%' }} className="icp-toast">
                        ✓ Explore Mode Activated
                    </motion.div>
                )}
            </AnimatePresence>
            <TravelLoader isVisible={isTabLoading} message="Refining perspective…" />
            {editingActivity && (
                <EditActivityModal
                    activity={editingActivity}
                    cityName={cityName}
                    dayActivities={currentActivities}
                    onClose={() => setEditingActivity(null)}
                    onSave={handleSaveActivity}
                />
            )}
            {chatOpen && (
                <div style={{ position: 'fixed', right: 0, top: 0, bottom: 0, width: '400px', background: '#07090f', borderLeft: '1px solid rgba(255,255,255,0.1)', zIndex: 1000 }}>
                    <div style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.1)' }}>
                        <span style={{ fontWeight: 800 }}>AI Travel Assistant</span>
                        <button onClick={() => setChatOpen(false)} style={{ background: 'none', border: 'none', color: 'white', fontSize: '20px', cursor: 'pointer' }}>×</button>
                    </div>
                    <ChatSidebar
                        onUpdatePlan={handleUpdatePlan}
                        currentIntent={currentIntent}
                        itinerary={itinerary}
                    />
                </div>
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
