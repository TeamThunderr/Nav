import { useState } from 'react';

// ── Data ─────────────────────────────────────────────────────────────
const FROM_CITIES = [
    { label: 'Chennai', emoji: '🌊' },
    { label: 'Mumbai', emoji: '🏙️' },
    { label: 'Delhi', emoji: '🕌' },
    { label: 'Bengaluru', emoji: '💻' },
    { label: 'Hyderabad', emoji: '🍛' },
    { label: 'Kolkata', emoji: '🎨' },
    { label: 'Pune', emoji: '🎓' },
    { label: 'Ahmedabad', emoji: '🏛️' },
];

const TO_CITIES = [
    { label: 'Ooty', emoji: '🌿' },
    { label: 'Goa', emoji: '🏖️' },
    { label: 'Jaipur', emoji: '🏰' },
    { label: 'Kerala', emoji: '🌴' },
    { label: 'Agra', emoji: '💎' },
    { label: 'Manali', emoji: '🏔️' },
    { label: 'Varanasi', emoji: '🪔' },
    { label: 'Pondicherry', emoji: '⛵' },
];

const TRAVEL_TYPES = [
    { label: 'Solo', emoji: '🧳' },
    { label: 'Couple', emoji: '💑' },
    { label: 'Friends', emoji: '🎉' },
    { label: 'Family', emoji: '🏠' },
];

const BUDGETS = [
    { label: 'Budget', emoji: '💰', sub: 'Under ₹5k/day' },
    { label: 'Balanced', emoji: '✨', sub: '₹5k–15k/day' },
    { label: 'Premium', emoji: '🏆', sub: 'Above ₹15k/day' },
];

const INTERESTS = [
    { label: 'Heritage', emoji: '🏛️' },
    { label: 'Nature', emoji: '🌿' },
    { label: 'Food', emoji: '🍛' },
    { label: 'Adventure', emoji: '⛰️' },
    { label: 'Beaches', emoji: '🏖️' },
    { label: 'Shopping', emoji: '🛍️' },
    { label: 'Wellness', emoji: '🧘' },
    { label: 'Nightlife', emoji: '🌙' },
];

// ── Helpers ───────────────────────────────────────────────────────────
function todayStr() {
    return new Date().toISOString().split('T')[0];
}

function formatDate(str: string) {
    if (!str) return '';
    const d = new Date(str + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ── Step indicator ────────────────────────────────────────────────────
const STEPS = ['From', 'To', 'Dates', 'Details'];

// ── Profile shape passed on generate ─────────────────────────────────────
export interface WizardProfile {
    destination: string;
    departure_city: string;
    start_date: string;
    end_date: string;
    days: number;
    travel_type: string;
    budget_level: string;
    accommodation: string;
    transport: string;
    food_preference: string;
    interests: string[];
    pace: string;
}

interface Props {
    onGenerate: (profile: WizardProfile) => void;
    isLoading: boolean;
}

export default function TripWizard({ onGenerate, isLoading }: Props) {
    const [step, setStep] = useState(0);
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [dateFrom, setDateFrom] = useState(todayStr());
    const [dateTo, setDateTo] = useState('');
    const [travelType, setTravelType] = useState('');
    const [budget, setBudget] = useState('');
    const [interests, setInterests] = useState<string[]>([]);

    const toggleInterest = (i: string) =>
        setInterests(prev => prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i]);

    const canNext = [
        !!from,
        !!to,
        !!dateFrom && !!dateTo,
        !!travelType && !!budget,
    ][step];

    const next = () => {
        if (step < 3) setStep(s => s + 1);
        else {
            const nights = dateTo && dateFrom
                ? Math.max(1, Math.round((new Date(dateTo).getTime() - new Date(dateFrom).getTime()) / 86400000))
                : 3;
            // Map Wizard budget labels to AI planner levels
            const budgetMap: Record<string, string> = { Budget: 'low', Balanced: 'medium', Premium: 'high' };
            const profile: WizardProfile = {
                destination: to,
                departure_city: from,
                start_date: dateFrom,
                end_date: dateTo,
                days: nights,
                travel_type: travelType.toLowerCase(),
                budget_level: budgetMap[budget] || 'medium',
                accommodation: budget === 'Premium' ? 'luxury' : budget === 'Budget' ? 'budget' : 'standard',
                transport: budget === 'Budget' ? 'public' : 'ride-share',
                food_preference: 'mixed',
                interests,
                pace: 'balanced',
            };
            onGenerate(profile);
        }
    };

    const back = () => setStep(s => Math.max(0, s - 1));

    return (
        <div className="wizard-wrap">
            {/* Step progress bar */}
            <div className="wizard-steps">
                {STEPS.map((s, i) => (
                    <div key={s} className={`wizard-step ${i === step ? 'active' : i < step ? 'done' : ''}`}>
                        <div className="wizard-step-dot">
                            {i < step ? '✓' : i + 1}
                        </div>
                        <span className="wizard-step-label">{s}</span>
                        {i < STEPS.length - 1 && <div className="wizard-step-line" />}
                    </div>
                ))}
            </div>

            {/* Card */}
            <div className="wizard-card">
                {/* ── Step 0: FROM ── */}
                {step === 0 && (
                    <div className="wizard-section">
                        <div className="wizard-heading">
                            <span className="wizard-step-icon">🛫</span>
                            <div>
                                <h3>Where are you flying from?</h3>
                                <p>Pick your departure city</p>
                            </div>
                        </div>
                        <div className="wizard-grid">
                            {FROM_CITIES.map(c => (
                                <button
                                    key={c.label}
                                    className={`wizard-chip ${from === c.label ? 'wizard-chip--active' : ''}`}
                                    onClick={() => setFrom(c.label)}
                                >
                                    <span className="wc-emoji">{c.emoji}</span>
                                    <span className="wc-label">{c.label}</span>
                                </button>
                            ))}
                        </div>
                        {/* Custom input fallback */}
                        <div className="wizard-custom-input">
                            <input
                                type="text"
                                placeholder="Or type another city…"
                                value={FROM_CITIES.find(c => c.label === from) ? '' : from}
                                onChange={e => setFrom(e.target.value)}
                            />
                        </div>
                    </div>
                )}

                {/* ── Step 1: TO ── */}
                {step === 1 && (
                    <div className="wizard-section">
                        <div className="wizard-heading">
                            <span className="wizard-step-icon">🛬</span>
                            <div>
                                <h3>Where are you headed?</h3>
                                <p>Pick your destination</p>
                            </div>
                        </div>
                        <div className="wizard-grid">
                            {TO_CITIES.map(c => (
                                <button
                                    key={c.label}
                                    className={`wizard-chip ${to === c.label ? 'wizard-chip--active' : ''}`}
                                    onClick={() => setTo(c.label)}
                                >
                                    <span className="wc-emoji">{c.emoji}</span>
                                    <span className="wc-label">{c.label}</span>
                                </button>
                            ))}
                        </div>
                        <div className="wizard-custom-input">
                            <input
                                type="text"
                                placeholder="Or type another destination…"
                                value={TO_CITIES.find(c => c.label === to) ? '' : to}
                                onChange={e => setTo(e.target.value)}
                            />
                        </div>
                    </div>
                )}

                {/* ── Step 2: DATES ── */}
                {step === 2 && (
                    <div className="wizard-section">
                        <div className="wizard-heading">
                            <span className="wizard-step-icon">📅</span>
                            <div>
                                <h3>When are you travelling?</h3>
                                <p>Select your travel dates</p>
                            </div>
                        </div>
                        <div className="wizard-dates">
                            <div className="wizard-date-group">
                                <label>Departure</label>
                                <input
                                    type="date"
                                    className="wizard-date-input"
                                    value={dateFrom}
                                    min={todayStr()}
                                    onChange={e => { setDateFrom(e.target.value); setDateTo(''); }}
                                />
                                {dateFrom && <span className="wizard-date-display">{formatDate(dateFrom)}</span>}
                            </div>
                            <div className="wizard-date-arrow">→</div>
                            <div className="wizard-date-group">
                                <label>Return</label>
                                <input
                                    type="date"
                                    className="wizard-date-input"
                                    value={dateTo}
                                    min={dateFrom || todayStr()}
                                    onChange={e => setDateTo(e.target.value)}
                                />
                                {dateTo && <span className="wizard-date-display">{formatDate(dateTo)}</span>}
                            </div>
                        </div>
                        {dateFrom && dateTo && (
                            <div className="wizard-duration-pill">
                                ✈️ {Math.max(1, Math.round((new Date(dateTo).getTime() - new Date(dateFrom).getTime()) / 86400000))} nights
                            </div>
                        )}
                    </div>
                )}

                {/* ── Step 3: DETAILS ── */}
                {step === 3 && (
                    <div className="wizard-section">
                        <div className="wizard-heading">
                            <span className="wizard-step-icon">✨</span>
                            <div>
                                <h3>Tell us about your trip</h3>
                                <p>We'll personalise your itinerary</p>
                            </div>
                        </div>

                        <div className="wizard-sub-section">
                            <span className="wizard-sub-label">Who's travelling?</span>
                            <div className="wizard-row">
                                {TRAVEL_TYPES.map(t => (
                                    <button
                                        key={t.label}
                                        className={`wizard-chip wizard-chip--sm ${travelType === t.label ? 'wizard-chip--active' : ''}`}
                                        onClick={() => setTravelType(t.label)}
                                    >
                                        <span className="wc-emoji">{t.emoji}</span>
                                        <span className="wc-label">{t.label}</span>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="wizard-sub-section">
                            <span className="wizard-sub-label">Budget style?</span>
                            <div className="wizard-row">
                                {BUDGETS.map(b => (
                                    <button
                                        key={b.label}
                                        className={`wizard-chip wizard-chip--budget ${budget === b.label ? 'wizard-chip--active' : ''}`}
                                        onClick={() => setBudget(b.label)}
                                    >
                                        <span className="wc-emoji">{b.emoji}</span>
                                        <div>
                                            <span className="wc-label">{b.label}</span>
                                            <span className="wc-sub">{b.sub}</span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="wizard-sub-section">
                            <span className="wizard-sub-label">Interests? <em>(optional — pick any)</em></span>
                            <div className="wizard-grid wizard-grid--small">
                                {INTERESTS.map(i => (
                                    <button
                                        key={i.label}
                                        className={`wizard-chip ${interests.includes(i.label) ? 'wizard-chip--active' : ''}`}
                                        onClick={() => toggleInterest(i.label)}
                                    >
                                        <span className="wc-emoji">{i.emoji}</span>
                                        <span className="wc-label">{i.label}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {/* ── Footer: Back + Next ── */}
                <div className="wizard-footer">
                    {step > 0 && (
                        <button className="wizard-back-btn" onClick={back}>
                            ← Back
                        </button>
                    )}
                    <div style={{ flex: 1 }} />
                    {step === 3 && from && to && (
                        <span className="wizard-summary-pill">
                            {from} → {to}
                        </span>
                    )}
                    <button
                        className={`wizard-next-btn ${!canNext ? 'wizard-next-btn--disabled' : ''} ${isLoading ? 'wizard-next-btn--loading' : ''}`}
                        onClick={next}
                        disabled={!canNext || isLoading}
                    >
                        {isLoading ? (
                            <span className="btn-spinner" />
                        ) : step === 3 ? (
                            <>✈️ Generate My Plan</>
                        ) : (
                            <>Next →</>
                        )}
                    </button>
                </div>
            </div>
        </div>
    );
}
