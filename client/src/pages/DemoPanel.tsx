import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

// ── types ──────────────────────────────────────────────────────
interface DisruptionState {
    rain: boolean;
    transitDelay: boolean;
    crowdLevel: number; // 0–100
}

// ── impact calculator ──────────────────────────────────────────
function calcImpact(d: DisruptionState) {
    let score = 88;
    if (d.rain) score -= 12;
    if (d.transitDelay) score -= 8;
    score -= Math.round((d.crowdLevel / 100) * 10);
    return Math.max(0, Math.min(score, 100));
}

function crowdLabel(n: number) {
    if (n < 30) return 'Low';
    if (n < 65) return 'Moderate';
    if (n < 85) return 'High';
    return 'Extreme';
}
function crowdColor(n: number) {
    if (n < 30) return '#34D399';
    if (n < 65) return '#FBBF24';
    if (n < 85) return '#F97316';
    return '#F87171';
}

// ── ToggleCard ─────────────────────────────────────────────────
function ToggleCard({
    icon, emoji, label, sub, on, onChange, accentColor,
}: {
    icon: string; emoji: string; label: string; sub: string;
    on: boolean; onChange: (v: boolean) => void; accentColor: string;
}) {
    return (
        <div
            className={`dp-toggle-card ${on ? 'dp-toggle-card--on' : ''}`}
            style={on ? { borderColor: accentColor + '55', boxShadow: `0 0 32px ${accentColor}1A` } : {}}
            onClick={() => onChange(!on)}
        >
            <div className="dp-tc-left">
                <div
                    className="dp-tc-icon"
                    style={on ? { background: accentColor + '1A', borderColor: accentColor + '55' } : {}}
                >
                    {emoji}
                </div>
                <div>
                    <p className="dp-tc-label">{label}</p>
                    <p className="dp-tc-sub">{sub}</p>
                </div>
            </div>
            <div className={`dp-tc-toggle ${on ? 'dp-tc-toggle--on' : ''}`}
                style={on ? { background: accentColor + '33', borderColor: accentColor } : {}}>
                <span className="dp-tc-knob" style={on ? { background: accentColor, transform: 'translateX(18px)' } : {}} />
            </div>

            {/* Status chip */}
            <div className={`dp-tc-chip ${on ? 'dp-tc-chip--on' : ''}`}
                style={on ? { background: accentColor + '22', color: accentColor } : {}}>
                {on ? 'ACTIVE' : 'IDLE'}
            </div>
        </div>
    );
}

// ── Main ───────────────────────────────────────────────────────
export default function DemoPanel() {
    const navigate = useNavigate();
    const [disruptions, setDisruptions] = useState<DisruptionState>({
        rain: false,
        transitDelay: false,
        crowdLevel: 0,
    });
    const [simulating, setSimulating] = useState(false);

    const predicted = useMemo(() => calcImpact(disruptions), [disruptions]);
    const delta = predicted - 88;
    const activeCount = [disruptions.rain, disruptions.transitDelay, disruptions.crowdLevel > 0].filter(Boolean).length;

    const handleSimulate = () => {
        if (simulating) return;
        setSimulating(true);

        // Persist disruption config so SimulationPage can read it
        sessionStorage.setItem('simDisruptions', JSON.stringify(disruptions));
        sessionStorage.setItem('confirmed', 'true');

        // Dramatic 1.4s delay before navigating — builds tension
        setTimeout(() => navigate('/simulation'), 1400);
    };

    const set = (k: keyof DisruptionState) => (v: boolean | number) =>
        setDisruptions(prev => ({ ...prev, [k]: v }));

    const hasAny = disruptions.rain || disruptions.transitDelay || disruptions.crowdLevel > 0;

    return (
        <div className="dp-root">
            {/* Background grid */}
            <div className="dp-grid-bg" />

            {/* ── Header ──────────────────────────────── */}
            <header className="dp-header">
                <button className="dp-back" onClick={() => navigate('/simulation')}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    Live View
                </button>

                <div className="dp-header-center">
                    <div className="dp-badge">
                        <span className="dp-badge-dot" />
                        JUDGE MODE
                    </div>
                    <h1 className="dp-title">Disruption Control Centre</h1>
                    <p className="dp-subtitle">Simulate real-world chaos. Watch the AI fight back.</p>
                </div>

                <div className="dp-header-score">
                    <p className="dp-hs-label">AI Predicted Score</p>
                    <p className="dp-hs-val" style={{ color: predicted >= 80 ? '#22D3EE' : predicted >= 65 ? '#FBBF24' : '#F87171' }}>
                        {predicted}
                    </p>
                    <p className="dp-hs-delta" style={{ color: delta < 0 ? '#F87171' : '#34D399' }}>
                        {delta === 0 ? 'No impact' : delta > 0 ? `+${delta}` : `${delta} pts`}
                    </p>
                </div>
            </header>

            {/* ── Body ────────────────────────────────── */}
            <div className="dp-body">

                {/* ── Controls column ─────────────── */}
                <div className="dp-controls">

                    <div className="dp-section-header">
                        <span className="dp-section-num">01</span>
                        <h2 className="dp-section-title">Weather Events</h2>
                    </div>

                    <ToggleCard
                        emoji="🌧" icon="rain" label="Heavy Rain"
                        sub="Disrupts outdoor attractions & transit routes"
                        on={disruptions.rain} onChange={set('rain') as (v: boolean) => void}
                        accentColor="#60A5FA"
                    />

                    <div className="dp-section-header" style={{ marginTop: 24 }}>
                        <span className="dp-section-num">02</span>
                        <h2 className="dp-section-title">Infrastructure</h2>
                    </div>

                    <ToggleCard
                        emoji="🚌" icon="transit" label="Transit Delay"
                        sub="Adds 30–90 min delays to all bus & metro connections"
                        on={disruptions.transitDelay} onChange={set('transitDelay') as (v: boolean) => void}
                        accentColor="#FBBF24"
                    />

                    {/* Crowd slider */}
                    <div className="dp-section-header" style={{ marginTop: 24 }}>
                        <span className="dp-section-num">03</span>
                        <h2 className="dp-section-title">Crowd Level</h2>
                    </div>

                    <div className="dp-slider-card">
                        <div className="dp-slider-top">
                            <div className="dp-slider-icon-wrap">👥</div>
                            <div className="dp-slider-info">
                                <p className="dp-slider-label">Venue Crowd Level</p>
                                <p className="dp-slider-sub">Affects wait times and tour quality at all sites</p>
                            </div>
                            <div className="dp-slider-badge" style={{ background: crowdColor(disruptions.crowdLevel) + '22', color: crowdColor(disruptions.crowdLevel) }}>
                                <span className="dp-slider-val">{disruptions.crowdLevel}</span>%
                                <span className="dp-slider-level">{crowdLabel(disruptions.crowdLevel)}</span>
                            </div>
                        </div>

                        <div className="dp-slider-track-wrap">
                            <input
                                type="range" min={0} max={100} step={1}
                                value={disruptions.crowdLevel}
                                className="dp-range"
                                style={{ '--dp-fill': crowdColor(disruptions.crowdLevel), '--dp-pct': `${disruptions.crowdLevel}%` } as React.CSSProperties}
                                onChange={e => set('crowdLevel')(Number(e.target.value))}
                            />
                            <div className="dp-slider-marks">
                                <span>Low</span><span>Moderate</span><span>High</span><span>Extreme</span>
                            </div>
                        </div>
                    </div>

                </div>

                {/* ── Impact preview column ─────────── */}
                <div className="dp-preview">

                    {/* Resilience impact visual */}
                    <div className="dp-impact-card">
                        <h3 className="dp-impact-title">Live Impact Preview</h3>
                        <p className="dp-impact-sub">Score updates as you configure</p>

                        {/* Score ring mini */}
                        <div className="dp-mini-gauge">
                            <svg width="160" height="160" viewBox="0 0 160 160">
                                <circle cx="80" cy="80" r="60" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="12" />
                                <circle
                                    cx="80" cy="80" r="60"
                                    fill="none"
                                    stroke={predicted >= 80 ? '#22D3EE' : predicted >= 65 ? '#FBBF24' : '#F87171'}
                                    strokeWidth="12"
                                    strokeLinecap="round"
                                    strokeDasharray={`${(predicted / 100) * 2 * Math.PI * 60} ${2 * Math.PI * 60}`}
                                    strokeDashoffset={2 * Math.PI * 60 / 4}
                                    style={{ transition: 'stroke-dasharray 0.8s ease, stroke 0.5s ease', filter: `drop-shadow(0 0 8px ${predicted >= 80 ? '#22D3EE' : '#FBBF24'})` }}
                                />
                                <text x="80" y="74" textAnchor="middle" fill={predicted >= 80 ? '#22D3EE' : predicted >= 65 ? '#FBBF24' : '#F87171'}
                                    fontSize="32" fontWeight="800" fontFamily="Inter, sans-serif" style={{ transition: 'fill 0.5s ease' }}>{predicted}</text>
                                <text x="80" y="96" textAnchor="middle" fill="rgba(200,220,240,0.4)" fontSize="11" fontFamily="Inter, sans-serif" letterSpacing="1">
                                    {predicted >= 80 ? 'RESILIENT' : predicted >= 65 ? 'AT RISK' : 'CRITICAL'}
                                </text>
                            </svg>
                        </div>

                        {/* Impact breakdown */}
                        <div className="dp-impact-rows">
                            <div className={`dp-impact-row ${disruptions.rain ? 'dp-impact-row--hit' : ''}`}>
                                <span className="dp-ir-icon">🌧</span>
                                <span className="dp-ir-label">Rain</span>
                                <span className="dp-ir-val" style={{ color: disruptions.rain ? '#F87171' : 'rgba(255,255,255,0.2)' }}>
                                    {disruptions.rain ? '−12 pts' : '—'}
                                </span>
                            </div>
                            <div className={`dp-impact-row ${disruptions.transitDelay ? 'dp-impact-row--hit' : ''}`}>
                                <span className="dp-ir-icon">🚌</span>
                                <span className="dp-ir-label">Transit Delay</span>
                                <span className="dp-ir-val" style={{ color: disruptions.transitDelay ? '#FBBF24' : 'rgba(255,255,255,0.2)' }}>
                                    {disruptions.transitDelay ? '−8 pts' : '—'}
                                </span>
                            </div>
                            <div className={`dp-impact-row ${disruptions.crowdLevel > 0 ? 'dp-impact-row--hit' : ''}`}>
                                <span className="dp-ir-icon">👥</span>
                                <span className="dp-ir-label">Crowd ({crowdLabel(disruptions.crowdLevel)})</span>
                                <span className="dp-ir-val" style={{ color: disruptions.crowdLevel > 0 ? crowdColor(disruptions.crowdLevel) : 'rgba(255,255,255,0.2)' }}>
                                    {disruptions.crowdLevel > 0 ? `−${Math.round((disruptions.crowdLevel / 100) * 10)} pts` : '—'}
                                </span>
                            </div>
                        </div>

                        {/* AI response hint */}
                        <div className={`dp-ai-hint ${hasAny ? 'dp-ai-hint--active' : ''}`}>
                            <span className="dp-ai-dot" />
                            <p>
                                {hasAny
                                    ? `AI will reorder ${activeCount} disrupted segment${activeCount > 1 ? 's' : ''} and recover ${Math.min(14, 88 - predicted)} pts`
                                    : 'No disruptions active. AI is idle.'
                                }
                            </p>
                        </div>
                    </div>

                    {/* Active count badge */}
                    {activeCount > 0 && (
                        <div className="dp-active-badge">
                            <span className="dp-active-dot" />
                            {activeCount} disruption{activeCount > 1 ? 's' : ''} primed — AI will respond on simulate
                        </div>
                    )}
                </div>
            </div>

            {/* ── Simulate CTA ─────────────────────────────────────── */}
            <div className="dp-cta-bar">
                <div className="dp-cta-info">
                    {hasAny ? (
                        <>
                            <span className="dp-cta-warn">⚠</span>
                            <span>{activeCount} disruption{activeCount > 1 ? 's' : ''} configured — score will drop to <b>{predicted}</b></span>
                        </>
                    ) : (
                        <span className="dp-cta-idle">No disruptions set. AI will run normally.</span>
                    )}
                </div>

                <button
                    className={`dp-sim-btn ${simulating ? 'dp-sim-btn--running' : ''} ${!hasAny ? 'dp-sim-btn--idle' : ''}`}
                    onClick={handleSimulate}
                >
                    {simulating ? (
                        <>
                            <span className="dp-sim-spinner" />
                            Launching Simulation...
                        </>
                    ) : (
                        <>
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M8 5v14l11-7z" />
                            </svg>
                            Simulate
                        </>
                    )}
                </button>
            </div>

            {/* Launch overlay */}
            {simulating && <div className="dp-launch-overlay" />}
        </div>
    );
}
