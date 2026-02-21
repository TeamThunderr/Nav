import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateItinerary } from '../data/mockItinerary';
import ResilienceGauge from '../components/simulation/ResilienceGauge';
import LiveTimeline from '../components/simulation/LiveTimeline';
import SimulationMap from '../components/simulation/SimulationMap';
import ReplanModal from '../components/simulation/ReplanModal';

const BASE_SCORE = 88;
const DISRUPTED_SCORE = 74;

// Day 2 activity indices that are disrupted by rain (outdoor ones)
const DAY2_DISRUPTED_IDXS = new Set([0, 2]); // Fort St. George, Santhome Cathedral by day offset

export default function SimulationPage() {
    const navigate = useNavigate();
    const query = sessionStorage.getItem('travaultQuery') ?? 'Trip to Chennai';
    const { cityName, center, days } = useMemo(() => generateItinerary(query), [query]);

    const [activeDay] = useState(1);       // always show Day 2 for simulation
    const [activeActIdx] = useState(1);    // currently at 2nd activity

    const [score, setScore] = useState(BASE_SCORE);
    const [recovering, setRecovering] = useState(false);
    const [rainMode, setRainMode] = useState(false);
    const [showModal, setShowModal] = useState(false);

    const currentActivities = days[activeDay]?.activities ?? [];

    // Build disrupted IDs from Day 2 activities
    const disruptedIds = useMemo(() => {
        const ids = new Set<number>();
        currentActivities.forEach((act, i) => {
            if (DAY2_DISRUPTED_IDXS.has(i)) ids.add(act.id);
        });
        return ids;
    }, [currentActivities]);

    // Rain mode toggle handler — drops score, then shows modal after 1.5s
    const handleRainToggle = useCallback((val: boolean) => {
        setRainMode(val);
        if (val) {
            setScore(DISRUPTED_SCORE);
            setRecovering(false);
            const t = setTimeout(() => {
                setShowModal(true);
            }, 1500);
            return () => clearTimeout(t);
        } else {
            setShowModal(false);
            setScore(BASE_SCORE);
            setRecovering(false);
        }
    }, []);

    const handleAccept = () => {
        setShowModal(false);
        setRecovering(true);
        // Animate score back up to 88 over 2 seconds
        let s = DISRUPTED_SCORE;
        const step = () => {
            s = Math.min(s + 1, BASE_SCORE);
            setScore(s);
            if (s < BASE_SCORE) requestAnimationFrame(step);
            else setRecovering(false);
        };
        setTimeout(() => requestAnimationFrame(step), 100);
    };

    const handleReject = () => {
        setShowModal(false);
        // Score stays at disrupted level
    };

    // Synchronization logic for judge-initiated disruptions
    useEffect(() => {
        const saved = sessionStorage.getItem('simDisruptions');
        if (saved) {
            try {
                const config = JSON.parse(saved);
                if (config.rain) {
                    handleRainToggle(true);
                }
            } catch (e) {
                console.error("Failed to parse disruptions", e);
            }
        }
    }, [handleRainToggle]);

    const day = days[activeDay];

    return (
        <div className="sim-root">

            {/* ── Top nav ────────────────────────────────────────── */}
            <header className="sim-topbar">
                <button className="sim-back" onClick={() => navigate('/itinerary')}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Back
                </button>

                <div className="sim-topbar-title">
                    <div className="sim-live-pill">
                        <span className="sim-live-dot" />
                        LIVE
                    </div>
                    <span className="sim-dest">{cityName}</span>
                    <span className="sim-day-label">{day?.label} — {day?.date}</span>
                </div>

                {/* Judge / Demo button */}
                <button
                    className="sim-judge-btn"
                    onClick={() => navigate('/demo')}
                    title="Judge Master Controls"
                >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Judge Mode
                </button>
            </header>

            {/* ── Body ───────────────────────────────────────────── */}
            <div className="sim-body">

                {/* ── Sidebar ─────────────────────────────────── */}
                <aside className="sim-sidebar">

                    {/* Resilience Gauge */}
                    <div className="sim-gauge-card">
                        <ResilienceGauge score={score} recovering={recovering} />

                        {/* Quick stats row */}
                        <div className="sim-stats-row">
                            <div className="sim-stat">
                                <span className="sim-stat-val">{currentActivities.length}</span>
                                <span className="sim-stat-label">Activities</span>
                            </div>
                            <div className="sim-stat-divider" />
                            <div className="sim-stat">
                                <span className="sim-stat-val" style={{ color: rainMode ? '#F87171' : '#22D3EE' }}>
                                    {rainMode ? 'Rain' : 'Clear'}
                                </span>
                                <span className="sim-stat-label">Weather</span>
                            </div>
                        </div>
                    </div>

                    {/* Timeline items */}
                    <nav className="sim-timeline-section">
                        <p className="sim-section-label">Real-time Timeline</p>
                        <div className="sim-timeline-scroll">
                            <LiveTimeline
                                activities={currentActivities}
                                activeIdx={activeActIdx}
                                rainMode={rainMode}
                                disruptedIds={disruptedIds}
                            />
                        </div>
                    </nav>
                </aside>

                {/* ── Map ─────────────────────────────────────── */}
                <main className="sim-map-panel">
                    <SimulationMap
                        center={center}
                        activities={currentActivities}
                        activeIdx={activeActIdx}
                        rainMode={rainMode}
                        disruptedIds={disruptedIds}
                    />

                    {/* Weather overlay banner */}
                    {rainMode && (
                        <div className="sim-rain-banner">
                            <span className="sim-rain-icon">🌧</span>
                            Sabotage: Heavy Rain in effect
                        </div>
                    )}
                </main>
            </div>

            {/* ── Modals & Overlays ──────────────────────────────── */}
            {showModal && (
                <ReplanModal
                    onAccept={handleAccept}
                    onReject={handleReject}
                />
            )}
        </div>
    );
}
