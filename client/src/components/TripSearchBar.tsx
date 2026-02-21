import { useState, useEffect } from 'react';

export interface TripSearchData {
    city: string;
    start_date: string;
    end_date: string;
    numDays: number;
    travel_style: string;
    group_type: string;
    travellers: number;
    budget: string;
    pace: string;
}

interface Props {
    onGenerate: (data: TripSearchData) => void;
    isLoading?: boolean;
    loadingMsg?: string;
}

// ── Data ───────────────────────────────────────────────────────
const CITIES = [
    { name: 'Ooty', emoji: '🌿', tag: 'Hill Station' },
    { name: 'Goa', emoji: '🏖️', tag: 'Beach Escape' },
    { name: 'Jaipur', emoji: '🏯', tag: 'Pink City' },
    { name: 'Munnar', emoji: '☕', tag: 'Tea Gardens' },
    { name: 'Chennai', emoji: '🌊', tag: 'Metropolitan' },
    { name: 'Mysore', emoji: '🕌', tag: 'Heritage City' },
    { name: 'Coorg', emoji: '🌧️', tag: 'Scotland of India' },
    { name: 'Udaipur', emoji: '🚤', tag: 'Lake City' },
    { name: 'Varanasi', emoji: '🕯️', tag: 'Spiritual' },
    { name: 'Kochi', emoji: '⛪', tag: 'Fort City' },
    { name: 'Shimla', emoji: '❄️', tag: 'Snow Hills' },
    { name: 'Mumbai', emoji: '🏙️', tag: 'City of Dreams' },
];

const DURATIONS = [
    { label: 'Weekend', nights: 2, emoji: '⚡' },
    { label: '3 Nights', nights: 3, emoji: '🌅' },
    { label: '4 Nights', nights: 4, emoji: '🌄' },
    { label: '5 Nights', nights: 5, emoji: '🗓️' },
    { label: '1 Week', nights: 7, emoji: '🌍' },
    { label: '10 Days', nights: 10, emoji: '✈️' },
];

const VIBES = [
    { id: 'cultural', emoji: '🏛️', label: 'Cultural', sub: 'Heritage & history' },
    { id: 'adventure', emoji: '🧗', label: 'Adventure', sub: 'Trekking & thrills' },
    { id: 'relaxation', emoji: '🧘', label: 'Chill', sub: 'Relax & unwind' },
    { id: 'food', emoji: '🍜', label: 'Foodie', sub: 'Eat everything' },
    { id: 'romantic', emoji: '💑', label: 'Romantic', sub: 'Couples getaway' },
    { id: 'wildlife', emoji: '🦁', label: 'Wildlife', sub: 'Safaris & nature' },
    { id: 'family', emoji: '👨‍👩‍👧', label: 'Family', sub: 'Kid-friendly' },
    { id: 'backpacker', emoji: '🎒', label: 'Budget', sub: 'Travel light' },
];

const TRAVELLER_TYPES = [
    { id: 'solo', emoji: '🧍', label: 'Solo', n: 1 },
    { id: 'couple', emoji: '👫', label: 'Couple', n: 2 },
    { id: 'friends', emoji: '🎉', label: 'Friends', n: 3 },
    { id: 'family', emoji: '👨‍👩‍👧‍👦', label: 'Family', n: 4 },
];

const BUDGETS = [
    { id: 'budget', emoji: '💰', label: 'Budget', range: '< ₹2k/day', color: '#34d399' },
    { id: 'mid', emoji: '💳', label: 'Mid-Range', range: '₹2–5k/day', color: '#60a5fa' },
    { id: 'premium', emoji: '✨', label: 'Premium', range: '₹5–12k/day', color: '#a78bfa' },
    { id: 'luxury', emoji: '👑', label: 'Luxury', range: '₹12k+/day', color: '#fb923c' },
];

// ── Date helpers ───────────────────────────────────────────────
function fmtISO(d: Date) { return d.toISOString().split('T')[0]; }
function addDays(d: Date, n: number) { const r = new Date(d); r.setDate(r.getDate() + n); return r; }

const STEP_LABELS = ['Destination', 'Duration', 'Vibe', 'Travellers & Budget'];

// ── Component ──────────────────────────────────────────────────
export default function TripSearchBar({ onGenerate, isLoading, loadingMsg }: Props) {
    const today = new Date();

    // state
    const [step, setStep] = useState(0);       // 0–3
    const [dir, setDir] = useState<'fwd' | 'bwd'>('fwd');
    const [city, setCity] = useState('');
    const [citySearch, setCitySearch] = useState('');
    const [nights, setNights] = useState(3);
    const [startDate, setStartDate] = useState(fmtISO(addDays(today, 3)));
    const [vibe, setVibe] = useState('cultural');
    const [travellerType, setTravellerType] = useState('couple');
    const [extraPeople, setExtraPeople] = useState(0);
    const [budget, setBudget] = useState('mid');
    const [animating, setAnimating] = useState(false);

    const endDate = fmtISO(addDays(new Date(startDate), nights));
    const totalTravellers = (TRAVELLER_TYPES.find(t => t.id === travellerType)?.n ?? 2) + extraPeople;
    const selectedVibe = VIBES.find(v => v.id === vibe)!;
    const selectedBudget = BUDGETS.find(b => b.id === budget)!;
    const filteredCities = CITIES.filter(c =>
        !citySearch || c.name.toLowerCase().includes(citySearch.toLowerCase())
    );

    const goTo = (next: number) => {
        if (animating) return;
        setDir(next > step ? 'fwd' : 'bwd');
        setAnimating(true);
        setTimeout(() => { setStep(next); setAnimating(false); }, 260);
    };

    const handleGenerate = () => {
        if (!city) return;
        onGenerate({
            city,
            start_date: startDate,
            end_date: endDate,
            numDays: nights + 1,
            travel_style: vibe,
            group_type: travellerType,
            travellers: totalTravellers,
            budget,
            pace: 'moderate',
        });
    };

    const canNext = [
        city !== '',     // step 0
        true,            // step 1
        true,            // step 2
        true,            // step 3
    ];

    // Auto-scroll cities so selected one is visible when city changes
    useEffect(() => {
        const el = document.querySelector('.wiz-city-chip--active');
        el?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }, [city]);

    return (
        <div className="wiz-root">
            {/* ── Glass wizard card ─────────────────────────────── */}
            <div className="wiz-card">

                {/* Step progress dots */}
                <div className="wiz-progress">
                    {STEP_LABELS.map((label, i) => (
                        <button
                            key={i}
                            className={`wiz-dot ${i === step ? 'wiz-dot--active' : ''} ${i < step ? 'wiz-dot--done' : ''}`}
                            onClick={() => i < step ? goTo(i) : undefined}
                            type="button"
                            title={label}
                        >
                            {i < step ? '✓' : i + 1}
                        </button>
                    ))}
                    <div className="wiz-progress-track">
                        <div className="wiz-progress-fill" style={{ width: `${(step / 3) * 100}%` }} />
                    </div>
                </div>

                {/* Step content — animated slide */}
                <div className={`wiz-body wiz-body--${animating ? (dir === 'fwd' ? 'exit-left' : 'exit-right') : 'enter'}`}>

                    {/* ── STEP 0: DESTINATION ─────────────────────── */}
                    {step === 0 && (
                        <div className="wiz-step">
                            <div className="wiz-question">
                                <span className="wiz-step-num">01</span>
                                <h2>Where do you want to go? <span className="wiz-question-wave">🗺️</span></h2>
                                <p>Pick a destination or type your own</p>
                            </div>

                            <div className="wiz-city-search-row">
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
                                </svg>
                                <input
                                    className="wiz-city-input"
                                    placeholder="Search cities…"
                                    value={citySearch}
                                    onChange={e => setCitySearch(e.target.value)}
                                    autoFocus
                                />
                                {citySearch && (
                                    <button className="wiz-clear" onClick={() => setCitySearch('')} type="button">✕</button>
                                )}
                            </div>

                            <div className="wiz-city-grid">
                                {filteredCities.map(c => (
                                    <button
                                        key={c.name}
                                        type="button"
                                        className={`wiz-city-chip ${city === c.name ? 'wiz-city-chip--active' : ''}`}
                                        onClick={() => { setCity(c.name); setCitySearch(''); }}
                                    >
                                        <span className="wiz-city-emoji">{c.emoji}</span>
                                        <div className="wiz-city-info">
                                            <span className="wiz-city-name">{c.name}</span>
                                            <span className="wiz-city-tag">{c.tag}</span>
                                        </div>
                                        {city === c.name && <span className="wiz-tick">✓</span>}
                                    </button>
                                ))}
                                {citySearch && !CITIES.find(c => c.name.toLowerCase() === citySearch.toLowerCase()) && (
                                    <button type="button" className="wiz-city-chip wiz-city-chip--custom"
                                        onClick={() => { setCity(citySearch); setCitySearch(''); }}>
                                        <span className="wiz-city-emoji">📍</span>
                                        <div className="wiz-city-info">
                                            <span className="wiz-city-name">"{citySearch}"</span>
                                            <span className="wiz-city-tag">Custom destination</span>
                                        </div>
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ── STEP 1: DURATION ────────────────────────── */}
                    {step === 1 && (
                        <div className="wiz-step">
                            <div className="wiz-question">
                                <span className="wiz-step-num">02</span>
                                <h2>How long is your trip? <span className="wiz-question-wave">📅</span></h2>
                                <p>Pick a duration — we'll set smart dates automatically</p>
                            </div>

                            <div className="wiz-duration-grid">
                                {DURATIONS.map(d => (
                                    <button
                                        key={d.nights}
                                        type="button"
                                        className={`wiz-dur-chip ${nights === d.nights ? 'wiz-dur-chip--active' : ''}`}
                                        onClick={() => setNights(d.nights)}
                                    >
                                        <span className="wiz-dur-emoji">{d.emoji}</span>
                                        <span className="wiz-dur-label">{d.label}</span>
                                        <span className="wiz-dur-sub">{d.nights} nights</span>
                                    </button>
                                ))}
                            </div>

                            <div className="wiz-date-row">
                                <div className="wiz-date-box">
                                    <label>Check-in</label>
                                    <input type="date" value={startDate} min={fmtISO(today)}
                                        onChange={e => setStartDate(e.target.value)} />
                                </div>
                                <div className="wiz-date-arrow">→</div>
                                <div className="wiz-date-box">
                                    <label>Check-out</label>
                                    <input type="date" value={endDate} readOnly style={{ opacity: 0.7 }} />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ── STEP 2: VIBE ────────────────────────────── */}
                    {step === 2 && (
                        <div className="wiz-step">
                            <div className="wiz-question">
                                <span className="wiz-step-num">03</span>
                                <h2>What's your travel vibe? <span className="wiz-question-wave">✨</span></h2>
                                <p>We'll curate spots that match your style</p>
                            </div>

                            <div className="wiz-vibe-grid">
                                {VIBES.map(v => (
                                    <button
                                        key={v.id}
                                        type="button"
                                        className={`wiz-vibe-card ${vibe === v.id ? 'wiz-vibe-card--active' : ''}`}
                                        onClick={() => setVibe(v.id)}
                                    >
                                        <span className="wiz-vibe-emoji">{v.emoji}</span>
                                        <span className="wiz-vibe-label">{v.label}</span>
                                        <span className="wiz-vibe-sub">{v.sub}</span>
                                        {vibe === v.id && <span className="wiz-vibe-check">✓</span>}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* ── STEP 3: TRAVELLERS + BUDGET ─────────────── */}
                    {step === 3 && (
                        <div className="wiz-step">
                            <div className="wiz-question">
                                <span className="wiz-step-num">04</span>
                                <h2>Who's going & what's the budget? <span className="wiz-question-wave">👥</span></h2>
                                <p>Last step — we'll personalise your plan</p>
                            </div>

                            <div className="wiz-section-label">Travelling as</div>
                            <div className="wiz-traveller-row">
                                {TRAVELLER_TYPES.map(t => (
                                    <button
                                        key={t.id}
                                        type="button"
                                        className={`wiz-traveller-chip ${travellerType === t.id ? 'wiz-traveller-chip--active' : ''}`}
                                        onClick={() => { setTravellerType(t.id); setExtraPeople(0); }}
                                    >
                                        <span>{t.emoji}</span>
                                        <span>{t.label}</span>
                                    </button>
                                ))}
                            </div>

                            {travellerType === 'friends' || travellerType === 'group' ? (
                                <div className="wiz-extra-row">
                                    <span className="wiz-extra-label">Total people:</span>
                                    <button className="wiz-cnt-btn" type="button"
                                        onClick={() => setExtraPeople(Math.max(0, extraPeople - 1))}>−</button>
                                    <span className="wiz-cnt-val">{totalTravellers}</span>
                                    <button className="wiz-cnt-btn" type="button"
                                        onClick={() => setExtraPeople(Math.min(16, extraPeople + 1))}>+</button>
                                </div>
                            ) : null}

                            <div className="wiz-section-label" style={{ marginTop: 20 }}>Budget per person per day</div>
                            <div className="wiz-budget-row">
                                {BUDGETS.map(b => (
                                    <button
                                        key={b.id}
                                        type="button"
                                        className={`wiz-budget-chip ${budget === b.id ? 'wiz-budget-chip--active' : ''}`}
                                        style={{ '--budget-color': b.color } as any}
                                        onClick={() => setBudget(b.id)}
                                    >
                                        <span className="wiz-budget-emoji">{b.emoji}</span>
                                        <span className="wiz-budget-label">{b.label}</span>
                                        <span className="wiz-budget-range">{b.range}</span>
                                        {budget === b.id && <span className="wiz-budget-check">✓</span>}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* ── Navigation bar ──────────────────────────────── */}
                <div className="wiz-nav">
                    <button
                        className="wiz-back-btn"
                        type="button"
                        onClick={() => goTo(step - 1)}
                        disabled={step === 0}
                    >
                        ← Back
                    </button>

                    <div className="wiz-dot-row">
                        {[0, 1, 2, 3].map(i => (
                            <div key={i} className={`wiz-mini-dot ${i === step ? 'wiz-mini-dot--active' : i < step ? 'wiz-mini-dot--done' : ''}`} />
                        ))}
                    </div>

                    {step < 3 ? (
                        <button
                            className={`wiz-next-btn ${canNext[step] ? '' : 'wiz-next-btn--dim'}`}
                            type="button"
                            onClick={() => canNext[step] && goTo(step + 1)}
                        >
                            {step === 0 && !city ? 'Pick a city first' : 'Continue →'}
                        </button>
                    ) : (
                        <button
                            className={`wiz-plan-btn ${isLoading ? 'wiz-plan-btn--loading' : ''}`}
                            type="button"
                            onClick={handleGenerate}
                            disabled={isLoading || !city}
                        >
                            {isLoading ? (
                                <><span className="wiz-spinner" />{loadingMsg || 'Planning…'}</>
                            ) : (
                                <>
                                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                                        <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
                                    </svg>
                                    Plan My Trip
                                </>
                            )}
                        </button>
                    )}
                </div>
            </div>

            {/* ── Live summary pill (shows after city is picked) ── */}
            {city && (
                <div className="wiz-summary-pill">
                    <span>📍 {city}</span>
                    <span className="wiz-pill-sep">·</span>
                    <span>🌙 {nights} nights</span>
                    <span className="wiz-pill-sep">·</span>
                    <span>{selectedVibe.emoji} {selectedVibe.label}</span>
                    <span className="wiz-pill-sep">·</span>
                    <span>👥 {totalTravellers}</span>
                    <span className="wiz-pill-sep">·</span>
                    <span>{selectedBudget.emoji} {selectedBudget.label}</span>
                    {step === 3 && city && (
                        <button className="wiz-pill-go" type="button" onClick={handleGenerate} disabled={isLoading}>
                            {isLoading ? '…' : 'Go →'}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
