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
interface Day { label: string; date: string; theme?: string; activities: Activity[]; }
interface CostEstimation {
    transport_to_destination?: string;
    stay_total?: string;
    food_estimate?: string;
    local_transport?: string;
    entry_fees?: string;
    buffer?: string;
    estimated_total?: string;
}
interface Itinerary {
    cityName: string;
    center: [number, number];
    days: Day[];
    aiComment?: string;
    personalizedIntro?: string;
    intro?: string;
    cost_estimation?: CostEstimation;
}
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
        try {
            // Prefer the new WizardProfile from the AI wizard (stored as travault_intent)
            const intent = sessionStorage.getItem('travault_intent');
            if (intent) {
                const parsed = JSON.parse(intent);
                // New-style WizardProfile has destination + budget_level + travel_type
                if (parsed.destination) {
                    return {
                        fullName: '',
                        preference: parsed.budget_level || 'medium',
                        travelType: parsed.travel_type || 'solo',
                    };
                }
                // Legacy intent had city + travel_style
                if (parsed.city) {
                    return {
                        fullName: '',
                        preference: parsed.travel_style || 'balanced',
                        travelType: parsed.group_type || 'solo',
                    };
                }
            }
            // Old separate travault_profile key
            const r = sessionStorage.getItem('travault_profile');
            if (r) return JSON.parse(r);
        } catch { }
        return { fullName: '', preference: 'balanced', travelType: 'solo' };
    });

    const [phase, setPhase] = useState<'parsing' | 'generating' | 'ready' | 'error'>('parsing');
    const [errorMsg, setErrorMsg] = useState('');
    const [itinerary, setItinerary] = useState<Itinerary | null>(null);
    const [currentIntent, setCurrentIntent] = useState<any>(null);
    const [activeDay, setActiveDay] = useState(0);
    const [isTabLoading, setIsTabLoading] = useState(false);
    const [hoveredId, setHoveredId] = useState<string | null>(null);
    const [exploreDayIdx, setExploreDayIdx] = useState(0);
    const [isChangeModalOpen, setIsChangeModalOpen] = useState(false);
    const [editingActivity, setEditingActivity] = useState<Activity | null>(null);
    const [chatOpen, setChatOpen] = useState(false);
    const [mode, setMode] = useState<'planning' | 'explore'>('planning');
    const [showToast, setShowToast] = useState(false);

    // -- User Centric Editable State — populated from WizardProfile --
    const [cityName, setCityName] = useState('');
    const [departureDate, setDepartureDate] = useState(() => {
        try {
            const intent = sessionStorage.getItem('travault_intent');
            if (intent) {
                const p = JSON.parse(intent);
                if (p.start_date) return new Date(p.start_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
            }
        } catch { }
        return '';
    });
    const [returnDate, setReturnDate] = useState(() => {
        try {
            const intent = sessionStorage.getItem('travault_intent');
            if (intent) {
                const p = JSON.parse(intent);
                if (p.end_date) return new Date(p.end_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
            }
        } catch { }
        return '';
    });
    const [travelersCount, setTravelersCount] = useState(1);
    const [pace, setPace] = useState(() => {
        try {
            const intent = sessionStorage.getItem('travault_intent');
            if (intent) {
                const p = JSON.parse(intent);
                return p.pace || 'balanced';
            }
        } catch { }
        return 'balanced';
    });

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

            // Enrichment logic (Improved: handles empty descriptions from optimized AI)
            const plan = await api.generatePlan(intent) as Itinerary;
            const enrichActivity = (a: any) => ({
                ...a,
                description: a.description || `Experience the best of ${a.title} in ${plan.cityName}. This ${a.category} is a must-visit.`,
                why_this_now: a.why_this_now || `Perfect timing to enjoy the vibe of ${a.title} without the peak crowds.`,
                guide: {
                    history: `Discover the rich legacy of ${a.title}, a pivotal part of local culture.`,
                    reasoning: `Selected to maximize your ${pace} pace while ensuring enough time for food and rest.`,
                    tips: ['Wear comfortable shoes', 'Keep your camera ready', 'Stay hydrated'],
                    nearby: ['Local Cafe', 'Scenic Viewpoint', 'Souvenir Shop'],
                    nextStopTip: `The next stop is just a short 10-15 min transition away.`
                }
            });

            const enrichedPlan: Itinerary = {
                ...plan,
                personalizedIntro: plan.intro || plan.personalizedIntro || `Here’s a ${plan.days.length}-day ${pace} ${intent.city} plan designed for a ${wizard.travelType} who enjoys ${wizard.preference} traveling.`,
                days: plan.days.map(d => ({
                    ...d,
                    activities: d.activities.map(enrichActivity)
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
    // Prefer the AI-returned cost_estimation (in ₹) when available
    const costBreakdown = useMemo(() => {
        if (!itinerary) return { total: 0, stay: 0, food: 0, transport: 0, tickets: 0, raw: null };

        const ce = itinerary.cost_estimation;
        if (ce?.estimated_total) {
            // Parse ₹ numbers from the AI cost strings
            const parse = (s?: string) => {
                if (!s) return 0;
                const match = s.replace(/,/g, '').match(/[\d]+/);
                return match ? parseInt(match[0], 10) : 0;
            };
            return {
                total: parse(ce.estimated_total),
                stay: parse(ce.stay_total),
                food: parse(ce.food_estimate),
                transport: parse(ce.local_transport) + parse(ce.transport_to_destination),
                tickets: parse(ce.entry_fees),
                raw: ce,
            };
        }

        // Fallback: deterministic estimate in ₹
        const daysCount = itinerary.days.length;
        const multiplier = wizard.preference === 'low' || wizard.preference === 'budget' ? 0.6
            : wizard.preference === 'high' || wizard.preference === 'premium' ? 2.5 : 1;

        const stay = 1500 * daysCount * multiplier;
        const food = 600 * daysCount * multiplier * travelersCount;
        const transport = 500 * multiplier;
        const tickets = 300 * multiplier * travelersCount;
        const total = stay + food + transport + tickets;

        return { total, stay, food, transport, tickets, raw: null };
    }, [itinerary, wizard.preference, travelersCount]);

    const handleUpdatePlan = async () => {
        setPhase('generating');
        try {
            const storedIntent = sessionStorage.getItem('travault_intent');
            const profile = storedIntent ? JSON.parse(storedIntent) : null;

            let plan: Itinerary;
            if (profile?.destination) {
                plan = await api.generatePlan(profile) as Itinerary;
            } else {
                const updatedIntent = { ...currentIntent, city: cityName };
                plan = await api.generatePlan(updatedIntent) as Itinerary;
            }

            // Enrich the newly refreshed plan with mock data too
            const enrichActivity = (a: any) => ({
                ...a,
                description: a.description || `Experience the best of ${a.title} in ${plan.cityName}. This ${a.category} is a must-visit.`,
                why_this_now: a.why_this_now || `Perfect timing to enjoy the vibe of ${a.title} without the peak crowds.`,
                guide: {
                    history: `Discover the rich legacy of ${a.title}, a pivotal part of local culture.`,
                    reasoning: `Selected to maximize your ${pace} pace while ensuring enough time for food and rest.`,
                    tips: ['Wear comfortable shoes', 'Keep your camera ready', 'Stay hydrated'],
                    nearby: ['Local Cafe', 'Scenic Viewpoint', 'Souvenir Shop'],
                    nextStopTip: `The next stop is just a short 10-15 min transition away.`
                }
            });

            const enrichedPlan: Itinerary = {
                ...plan,
                days: plan.days.map(d => ({
                    ...d,
                    activities: d.activities.map(enrichActivity)
                }))
            };

            sessionStorage.setItem('travault_plan', JSON.stringify(enrichedPlan));
            setItinerary(enrichedPlan);
            setCityName(enrichedPlan.cityName);
            setActiveDay(0);
            setPhase('ready');
        } catch (err: any) {
            setErrorMsg(err.message || 'Failed to refresh plan.');
            setPhase('error');
        }
    };

    const handleTabChange = async (idx: number) => {
        if (idx === activeDay) return;
        setIsTabLoading(true);
        await new Promise(r => setTimeout(r, 600));
        setActiveDay(idx);
        setIsTabLoading(false);
    };

    const [chatWidth, setChatWidth] = useState(480);
    const [isResizing, setIsResizing] = useState(false);

    useEffect(() => {
        if (!isResizing) return;
        const handleMouseMove = (e: MouseEvent) => {
            const newWidth = window.innerWidth - e.clientX;
            if (newWidth > 320 && newWidth < 800) setChatWidth(newWidth);
        };
        const handleMouseUp = () => setIsResizing(false);
        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isResizing]);

    // -- App Logic Continued --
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
                style={{
                    paddingRight: chatOpen ? `${chatWidth + 24}px` : '24px',
                    transition: isResizing ? 'none' : 'padding-right 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
            >
                <div className="icp-header-left">
                    <button className="icp-back" onClick={() => navigate('/')} title="Back">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                    <div className="icp-logo"><span className="icp-logo-star">✦</span><span className="icp-logo-text">TRAVAULT</span></div>
                </div>

                <div className="icp-mode-toggle">
                    <button className={`icp-mode-btn ${mode === 'planning' ? 'icp-mode-btn--active' : ''}`} onClick={() => setMode('planning')}>Planning</button>
                    <button
                        className={`icp-mode-btn ${mode === 'explore' ? 'icp-mode-btn--active' : ''}`}
                        onClick={() => setMode('explore')}
                        disabled={mode === 'planning'}
                        style={{
                            opacity: mode === 'planning' ? 0.5 : 1,
                            cursor: mode === 'planning' ? 'not-allowed' : 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px'
                        }}
                    >
                        {mode === 'planning' && <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0110 0v4" /></svg>}
                        Explore
                    </button>
                </div>

                <div className="icp-header-right">
                    <button className="icp-action-btn" onClick={handleUpdatePlan}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 4v6h-6M1 20v-6h6M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" /></svg>
                        Refresh
                    </button>
                    {mode === 'planning' && itinerary && (
                        <>
                            <div style={{ padding: '4px 12px', borderRadius: '10px', background: 'rgba(255,255,255,0.06)', textAlign: 'right' }}>
                                <div style={{ fontSize: '9px', fontWeight: 700, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Est. Total</div>
                                <div style={{ fontSize: '16px', fontWeight: 800, letterSpacing: '-0.02em' }}>{costBreakdown.raw?.estimated_total || ('₹' + costBreakdown.total.toLocaleString('en-IN'))}</div>
                            </div>
                            <motion.button
                                onClick={() => setMode('explore')}
                                whileHover={{ scale: 1.04 }}
                                whileTap={{ scale: 0.97 }}
                                style={{
                                    background: 'linear-gradient(135deg, #00c9ff, #0072ff)',
                                    color: 'white', border: 'none', borderRadius: '12px',
                                    padding: '10px 22px', fontSize: '13px', fontWeight: 800,
                                    cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px',
                                    boxShadow: '0 4px 20px rgba(0,201,255,0.3)', flexShrink: 0,
                                }}
                            >
                                Confirm Plan
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                            </motion.button>
                        </>
                    )}
                </div>
            </motion.header>

            {/* ══ BODY ══════════════════════════════════════════════ */}
            <div className="icp-body" style={{ transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)' }}>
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
                                        {/* AI intro OR AI comment */}
                                        <div style={{ fontSize: '15px', color: 'rgba(255,255,255,0.6)', fontStyle: 'italic', maxWidth: '600px', lineHeight: 1.6 }}>
                                            "{itinerary.intro || itinerary.aiComment || itinerary.personalizedIntro}"
                                        </div>
                                    </div>
                                    <div className="icp-timeline-scroll" style={{ padding: '0 40px 100px' }}>
                                        <ItineraryTimeline key={activeDay} activities={currentActivities} hoveredId={hoveredId} onHover={setHoveredId} onEdit={setEditingActivity} mode="planning" />
                                    </div>
                                </motion.aside>

                                <motion.div className="icp-planning-right" style={{ position: 'relative', overflow: 'hidden' }}>
                                    <ItineraryMap activities={currentActivities} center={itinerary.center} hoveredId={hoveredId} onMarkerHover={setHoveredId} mode="planning" />
                                    <div className="icp-mini-map-overlay" />

                                    <AnimatePresence>
                                        {chatOpen && (
                                            <motion.div
                                                initial={{ x: '100%' }}
                                                animate={{ x: 0 }}
                                                exit={{ x: '100%' }}
                                                transition={{ type: 'spring', damping: 30, stiffness: 200 }}
                                                style={{
                                                    position: 'absolute',
                                                    top: 0, right: 0, bottom: 0, left: 0,
                                                    background: 'rgba(8, 11, 18, 0.98)',
                                                    backdropFilter: 'blur(20px)',
                                                    zIndex: 100,
                                                    display: 'flex',
                                                    flexDirection: 'column'
                                                }}
                                            >
                                                <div style={{ padding: '16px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#00c9ff' }} />
                                                        <span style={{ fontWeight: 800, fontSize: '11px', letterSpacing: '0.1em', color: '#fff', textTransform: 'uppercase' }}>Intelligence Hub</span>
                                                    </div>
                                                    <button onClick={() => setChatOpen(false)} style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.4)', cursor: 'pointer' }}>
                                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path d="M18 6L6 18M6 6l12 12" /></svg>
                                                    </button>
                                                </div>
                                                <div style={{ flex: 1, overflow: 'hidden' }}>
                                                    <ChatSidebar onUpdatePlan={handleUpdatePlan} currentIntent={currentIntent} itinerary={itinerary} />
                                                </div>
                                            </motion.div>
                                        )}
                                    </AnimatePresence>

                                    {!chatOpen && (
                                        <button
                                            onClick={() => setChatOpen(true)}
                                            style={{
                                                position: 'absolute', bottom: '32px', right: '32px',
                                                width: '56px', height: '56px', borderRadius: '50%',
                                                background: 'linear-gradient(135deg, #00c9ff, #0072ff)', color: 'white',
                                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                boxShadow: '0 8px 32px rgba(0,201,255,0.4)', border: 'none',
                                                zIndex: 50, cursor: 'pointer'
                                            }}
                                        >
                                            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" /></svg>
                                        </button>
                                    )}
                                </motion.div>
                            </motion.div>
                        ) : (
                            <motion.div key="explore" className="icp-pane-container" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                                <div className="icp-explore-map">
                                    <ItineraryMap
                                        key={`explore-map-${itinerary.days.length}`}
                                        activities={itinerary.days.flatMap(d => d.activities)}
                                        center={itinerary.center}
                                        hoveredId={hoveredId}
                                        onMarkerHover={setHoveredId}
                                        mode="explore"
                                        onTourEnd={() => navigate('/simulation')}
                                    />
                                </div>
                                <motion.div className="icp-explore-drawer" initial={{ y: '100%' }} animate={{ y: 0 }} style={{ overflowY: 'auto', maxHeight: '65%' }}>
                                    <div style={{ position: 'sticky', top: 0, background: 'rgba(10,15,28,0.98)', zIndex: 10, padding: '12px 24px 12px', backdropFilter: 'blur(12px)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                                        <div className="icp-drawer-handle" style={{ marginBottom: 12 }} />

                                        {/* Day Pill Navbar */}
                                        <div style={{ display: 'flex', gap: '8px', marginBottom: '16px', overflowX: 'auto', scrollbarWidth: 'none', padding: '4px 0' }}>
                                            {itinerary.days.map((day, idx) => (
                                                <button
                                                    key={idx}
                                                    onClick={() => setExploreDayIdx(idx)}
                                                    style={{
                                                        padding: '8px 16px',
                                                        borderRadius: '20px',
                                                        border: '1px solid',
                                                        borderColor: exploreDayIdx === idx ? '#00c9ff' : 'rgba(255,255,255,0.1)',
                                                        background: exploreDayIdx === idx ? 'rgba(0, 201, 255, 0.15)' : 'rgba(255,255,255,0.05)',
                                                        color: exploreDayIdx === idx ? '#00c9ff' : 'rgba(255,255,255,0.6)',
                                                        fontSize: '12px',
                                                        fontWeight: 800,
                                                        whiteSpace: 'nowrap',
                                                        cursor: 'pointer',
                                                        transition: 'all 0.3s ease'
                                                    }}
                                                >
                                                    {day.label}
                                                </button>
                                            ))}
                                        </div>

                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <h3 style={{ margin: 0, fontSize: '13px', fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', opacity: 0.8 }}>
                                                {itinerary.days[exploreDayIdx]?.label} Expedition
                                            </h3>
                                            <div style={{ fontSize: '11px', opacity: 0.4 }}>
                                                {itinerary.days[exploreDayIdx]?.activities.length} Local Spots
                                            </div>
                                        </div>
                                    </div>

                                    {/* Hierarchical Activity List for selected day */}
                                    <div style={{ padding: '8px 16px 40px' }}>
                                        <div style={{ position: 'relative' }}>
                                            {/* Connecting line */}
                                            <div style={{ position: 'absolute', left: '30px', top: '20px', bottom: '20px', width: '2px', background: 'linear-gradient(to bottom, transparent, rgba(0, 201, 255, 0.2), transparent)' }} />

                                            {itinerary.days[exploreDayIdx]?.activities.map((act, idx) => {
                                                const catColors: Record<string, string> = { attraction: '#00c9ff', food: '#34d399', transit: '#fbbf24', hotel: '#f472b6' };
                                                const color = catColors[act.category] ?? '#00c9ff';
                                                const isHovered = hoveredId === act.id;

                                                return (
                                                    <div
                                                        key={act.id}
                                                        onClick={() => setHoveredId(act.id)}
                                                        style={{
                                                            position: 'relative',
                                                            display: 'flex',
                                                            alignItems: 'flex-start',
                                                            gap: '20px',
                                                            padding: '16px',
                                                            borderRadius: '16px',
                                                            background: isHovered ? 'rgba(255,255,255,0.04)' : 'transparent',
                                                            border: '1px solid',
                                                            borderColor: isHovered ? 'rgba(255,255,255,0.08)' : 'transparent',
                                                            cursor: 'pointer',
                                                            transition: 'all 0.3s ease',
                                                            marginBottom: '4px'
                                                        }}
                                                    >
                                                        {/* Number Node */}
                                                        <div style={{
                                                            width: 32,
                                                            height: 32,
                                                            borderRadius: '50%',
                                                            background: isHovered ? color : 'rgba(255,255,255,0.05)',
                                                            border: `2px solid ${isHovered ? '#fff' : 'rgba(255,255,255,0.1)'}`,
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            fontSize: '11px',
                                                            fontWeight: 900,
                                                            color: isHovered ? '#fff' : 'rgba(255,255,255,0.4)',
                                                            flexShrink: 0,
                                                            zIndex: 1,
                                                            boxShadow: isHovered ? `0 0 12px ${color}66` : 'none'
                                                        }}>
                                                            {idx + 1}
                                                        </div>

                                                        {/* Content */}
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                                                                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: isHovered ? '#fff' : 'rgba(255,255,255,0.8)', transition: 'color 0.3s' }}>
                                                                    {act.name}
                                                                </h4>
                                                                <span style={{ fontSize: '10px', fontWeight: 800, color, textTransform: 'uppercase', letterSpacing: '0.05em', padding: '2px 6px', borderRadius: '4px', background: `${color}15` }}>
                                                                    {act.category}
                                                                </span>
                                                            </div>
                                                            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginTop: 4, fontWeight: 500 }}>
                                                                {act.time} • {act.duration}
                                                            </div>
                                                            {isHovered && (
                                                                <motion.p
                                                                    initial={{ opacity: 0, height: 0 }}
                                                                    animate={{ opacity: 1, height: 'auto' }}
                                                                    style={{ fontSize: '13px', color: 'rgba(255,255,255,0.5)', marginTop: 10, lineHeight: 1.5, margin: '10px 0 0' }}
                                                                >
                                                                    {act.description}
                                                                </motion.p>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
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
            {
                editingActivity && (
                    <EditActivityModal
                        activity={editingActivity}
                        cityName={cityName}
                        dayActivities={currentActivities}
                        onClose={() => setEditingActivity(null)}
                        onSave={handleSaveActivity}
                    />
                )
            }

            {/* Modal for adding places */}

            {
                isChangeModalOpen && (
                    <ChangePlanModal
                        city={cityName}
                        onClose={() => setIsChangeModalOpen(false)}
                        onAddPlace={handleAddPlace}
                    />
                )
            }
        </div >
    );
}
