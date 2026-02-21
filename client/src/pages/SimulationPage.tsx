import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { generateItinerary } from '../data/mockItinerary';
import type { Activity } from '../data/mockItinerary';
import LiveTimeline from '../components/simulation/LiveTimeline';
import ReplanModal from '../components/simulation/ReplanModal';
import SimulationMap from '../components/simulation/SimulationMap';
import ResilienceGauge from '../components/simulation/ResilienceGauge';

// Use strings if components expect Set<string>
const DISRUPTED_IDS = new Set(['3', '5']);

export default function SimulationPage() {
    const navigate = useNavigate();
    const query = sessionStorage.getItem('travaultQuery') ?? 'Trip to Chennai';
    const { days, cityName } = generateItinerary(query);
    const activities = days[0]?.activities ?? [];

    const [activeIdx, setActiveIdx] = useState(2);
    const [rainMode, setRainMode] = useState(false);
    const [transitDelay, setTransitDelay] = useState(false);
    const [crowdLevel, setCrowdLevel] = useState(40);
    const [score, setScore] = useState(82);
    const [recovering, setRecovering] = useState(false);
    const [showReplan, setShowReplan] = useState(false);
    const [showJudgePanel, setShowJudgePanel] = useState(false);

    // Recalculate score whenever disruptions change
    useEffect(() => {
        let s = 82;
        if (rainMode) s -= 12;
        if (transitDelay) s -= 8;
        if (crowdLevel > 70) s -= 8;
        else if (crowdLevel > 40) s -= 4;
        setScore(Math.max(s, 40));
    }, [rainMode, transitDelay, crowdLevel]);

    // Live progression
    useEffect(() => {
        const t = setInterval(() => {
            setActiveIdx(i => Math.min(i + 1, activities.length - 1));
        }, 8000);
        return () => clearInterval(t);
    }, [activities.length]);

    const handleSimulate = () => {
        setShowJudgePanel(false);
        if (rainMode || transitDelay || crowdLevel > 50) {
            const t = setTimeout(() => setShowReplan(true), 1000);
            return () => clearTimeout(t);
        }
    };

    const handleAcceptReplan = () => {
        setShowReplan(false);
        setRecovering(true);
        setScore(s => Math.min(s + 14, 100));
        setTimeout(() => setRecovering(false), 2000);
    };

    const handleRejectReplan = () => setShowReplan(false);

    const disruptionCount = [rainMode, transitDelay, crowdLevel > 50].filter(Boolean).length;
    const crowdStr = crowdLevel > 70 ? 'HIGH' : crowdLevel > 40 ? 'MODERATE' : 'LOW';

    return (
        <div className="sim-root">

            {/* ── Top bar ── */}
            <header className="sim-topbar">
                <button className="sim-back" onClick={() => navigate('/itinerary')}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Back
                </button>
                <div className="sim-topbar-title">
                    <span className="sim-live-dot" />
                    Live Trip — {cityName}
                </div>
                <button
                    className={`sim-judge-btn ${showJudgePanel ? 'sim-judge-btn--open' : ''}`}
                    onClick={() => setShowJudgePanel(p => !p)}
                >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Judge Mode
                    {disruptionCount > 0 && <span className="sim-judge-count">{disruptionCount}</span>}
                </button>
            </header>

            {/* ── Body ── */}
            <div className="sim-body">

                {/* ── Left sidebar (wide) ── */}
                <aside className="sim-sidebar">
                    {/* Resilience Gauge Card */}
                    <div className="sim-gauge-card">
                        <ResilienceGauge
                            score={score}
                            recovering={recovering}
                            displayValue={activeIdx}
                            subtitle="Spots Completed"
                            hideRing={false}
                            hideTitle={true}
                        />
                    </div>

                    {/* Live Timeline fills rest of sidebar */}
                    <div className="sim-timeline-section">
                        <div className="sim-section-label">Live Itinerary</div>
                        <div className="sim-timeline-scroll">
                            <LiveTimeline
                                activities={activities}
                                activeIdx={activeIdx}
                                rainMode={rainMode || transitDelay}
                                disruptedIds={DISRUPTED_IDS}
                            />
                        </div>
                    </div>
                </aside>

                {/* ── Map ── */}
                <main className="sim-map-panel">
                    <SimulationMap
                        activities={activities}
                        center={days[0]?.activities[0]?.coords as [number, number] ?? [80.2707, 13.0827]}
                        activeIdx={activeIdx}
                        rainMode={rainMode || transitDelay}
                        disruptedIds={DISRUPTED_IDS}
                    />
                </main>

                <aside className="sim-right-panel" />
            </div>

            {/* ── Judge Mode Panel (bottom drawer) ── */}
            {showJudgePanel && (
                <div className="sim-judge-panel">
                    <div className="sjp-inner">
                        <p className="sjp-tagline">Simulate real-world chaos. Watch the AI fight back.</p>

                        <div className="sjp-columns">
                            {/* Disruption Controls */}
                            <div className="sjp-controls">

                                {/* Weather Events */}
                                <div className="sjp-section">
                                    <span className="sjp-section-num">01</span>
                                    <span className="sjp-section-title">WEATHER EVENTS</span>
                                </div>
                                <div className="sjp-card">
                                    <div className="sjp-card-icon">🌧</div>
                                    <div className="sjp-card-body">
                                        <div className="sjp-card-name">Heavy Rain</div>
                                        <div className="sjp-card-desc">Disrupts outdoor attractions & transit routes</div>
                                    </div>
                                    <button
                                        className={`sjp-toggle ${rainMode ? 'sjp-toggle--on' : ''}`}
                                        onClick={() => setRainMode(r => !r)}
                                    >
                                        <span className="sjp-toggle-knob" />
                                    </button>
                                    {rainMode && <span className="sjp-active-chip">ACTIVE</span>}
                                </div>

                                {/* Infrastructure */}
                                <div className="sjp-section">
                                    <span className="sjp-section-num">02</span>
                                    <span className="sjp-section-title">INFRASTRUCTURE</span>
                                </div>
                                <div className="sjp-card">
                                    <div className="sjp-card-icon">🚌</div>
                                    <div className="sjp-card-body">
                                        <div className="sjp-card-name">Transit Delay</div>
                                        <div className="sjp-card-desc">Adds 30–90 min delays to all bus & metro</div>
                                    </div>
                                    <button
                                        className={`sjp-toggle ${transitDelay ? 'sjp-toggle--on sjp-toggle--transit' : ''}`}
                                        onClick={() => setTransitDelay(d => !d)}
                                    >
                                        <span className="sjp-toggle-knob" />
                                    </button>
                                    {transitDelay && <span className="sjp-active-chip sjp-active-chip--amber">ACTIVE</span>}
                                </div>

                                {/* Crowd Level */}
                                <div className="sjp-section">
                                    <span className="sjp-section-num">03</span>
                                    <span className="sjp-section-title">CROWD LEVEL</span>
                                </div>
                                <div className="sjp-card sjp-card--slider">
                                    <div className="sjp-card-icon">👥</div>
                                    <div className="sjp-card-body" style={{ flex: 1 }}>
                                        <div className="sjp-crowd-header">
                                            <div className="sjp-card-name">Venue Crowd Level</div>
                                            <span className={`sjp-crowd-pct ${crowdLevel > 70 ? 'sjp-crowd-pct--high' : crowdLevel > 40 ? 'sjp-crowd-pct--med' : ''}`}>
                                                {crowdLevel}%
                                                <span className="sjp-crowd-label">{crowdStr}</span>
                                            </span>
                                        </div>
                                        <div className="sjp-card-desc">Affects wait times and tour quality</div>
                                        <div className="sjp-slider-wrap">
                                            <input
                                                type="range" min={0} max={100} step={1}
                                                value={crowdLevel}
                                                onChange={e => setCrowdLevel(Number(e.target.value))}
                                                className="sjp-slider"
                                                style={{ '--pct': `${crowdLevel}%` } as React.CSSProperties}
                                            />
                                            <div className="sjp-slider-labels">
                                                <span>LOW</span><span>MODERATE</span><span>HIGH</span><span>EXTREME</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Live Impact Preview */}
                            <div className="sjp-preview">
                                <div className="sjp-preview-title">Live Impact Preview</div>
                                <p className="sjp-preview-sub">Score updates as you configure</p>
                                <ResilienceGauge
                                    score={score}
                                    displayValue={activeIdx}
                                    subtitle="Spots Completed"
                                    hideRing={false}
                                    hideTitle={true}
                                />
                                <div className="sjp-impact-list">
                                    {rainMode && (
                                        <div className="sjp-impact-row">
                                            <span>🌧 Rain</span>
                                            <span className="sjp-impact-neg">−12 pts</span>
                                        </div>
                                    )}
                                    {transitDelay && (
                                        <div className="sjp-impact-row">
                                            <span>🚌 Transit Delay</span>
                                            <span className="sjp-impact-neg">−8 pts</span>
                                        </div>
                                    )}
                                    {crowdLevel > 40 && (
                                        <div className="sjp-impact-row">
                                            <span>👥 Crowd ({crowdStr})</span>
                                            <span className="sjp-impact-neg">−{crowdLevel > 70 ? 8 : 4} pts</span>
                                        </div>
                                    )}
                                    {disruptionCount > 0 && (
                                        <div className="sjp-ai-hint">
                                            ✦ AI will reorder {disruptionCount * 2} disrupted segments and recover 14 pts
                                        </div>
                                    )}
                                    <div className="sjp-disruption-count">
                                        • {disruptionCount} disruption{disruptionCount !== 1 ? 's' : ''} primed — AI will respond on simulate
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Simulate button */}
                        <div className="sjp-footer">
                            <span className="sjp-footer-note">
                                ⚠ {disruptionCount} disruption{disruptionCount !== 1 ? 's' : ''} configured — score will drop to {score}
                            </span>
                            <button className="sjp-simulate-btn" onClick={handleSimulate}>
                                ▶ Simulate
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── Replan Modal ── */}
            {showReplan && (
                <ReplanModal onAccept={handleAcceptReplan} onReject={handleRejectReplan} />
            )}
        </div>
    );
}
