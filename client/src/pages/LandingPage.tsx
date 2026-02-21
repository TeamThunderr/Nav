import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import IntroSequence from '../components/IntroSequence';
import MapboxBackground from '../components/MapboxBackground';
import TravelLoader from '../components/TravelLoader';
import TripSearchBar, { TripSearchData } from '../components/TripSearchBar';
import { api } from '../services/api';

// ── Feature icons (duotone style) ──────────────────────────────
const FEATURES = [
    {
        icon: (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M20 17.58A5 5 0 0 0 18 8h-1.26A8 8 0 1 0 4 16.25" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" />
                <path d="M13 12l2 2-4 4" stroke="#00c9ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        ),
        label: 'Weather',
        sub: 'Live monitoring',
    },
    {
        icon: (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="8" r="3" stroke="#00c9ff" strokeWidth="1.5" />
                <path d="M6 20v-1a6 6 0 0 1 12 0v1" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="19" cy="8" r="2" stroke="#00c9ff" strokeWidth="1.2" opacity="0.6" />
                <path d="M21 14a4 4 0 0 1 0 6" stroke="#34d399" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" />
            </svg>
        ),
        label: 'Crowds',
        sub: 'Real-time density',
    },
    {
        icon: (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <rect x="3" y="11" width="18" height="9" rx="2" stroke="#00c9ff" strokeWidth="1.5" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" />
                <circle cx="12" cy="15" r="2" fill="#00c9ff" opacity="0.8" />
            </svg>
        ),
        label: 'Transit',
        sub: 'Live delay alerts',
    },
    {
        icon: (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path d="M4 4v5h.582m15.356 2A8.001 8 0 0 0 4.582 9m0 0H9" stroke="#34d399" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M20 20v-5h-.581m0 0a8.003 8 0 0 1-15.357-2m15.357 2H15" stroke="#00c9ff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        ),
        label: 'Auto-Replan',
        sub: 'Zero intervention',
    },
];

// ── Intent type ─────────────────────────────────────────────────
interface TripIntent {
    city: string | null;
    start_date: string | null;
    end_date: string | null;
    group_type: string | null;
    travel_style: string | null;
    confidence: number;
}

// ── Main Landing Page ───────────────────────────────────────────
// Module-level flag: resets on every browser refresh, persists during SPA nav
let _introShown = false;

export default function LandingPage() {
    const navigate = useNavigate();
    const [showIntro, setShowIntro] = useState(() => {
        return !sessionStorage.getItem('onboarding_complete');
    });
    const [onboardingFinished, setOnboardingFinished] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [loadingMsg, setLoadingMsg] = useState('');
    const [error, setError] = useState('');

    // ── Core generate from TripSearchBar structured data ─────────────────
    const runGenerate = async (data: TripSearchData) => {
        setError('');
        setIsLoading(true);
        try {
            setLoadingMsg('🗺️ Building your itinerary…');
            const intent: TripIntent = {
                city: data.city,
                start_date: data.start_date,
                end_date: data.end_date,
                group_type: data.group_type,
                travel_style: data.travel_style,
                confidence: 1.0,
                ...({ pace: data.pace, budget: data.budget, travellers: data.travellers } as any),
            };
            const plan = await api.generatePlan(intent);
            const queryStr = `${data.city} · ${data.numDays} nights · ${data.travel_style} · ${data.group_type}`;
            sessionStorage.setItem('travault_query', queryStr);
            sessionStorage.setItem('travault_intent', JSON.stringify(intent));
            sessionStorage.setItem('travault_plan', JSON.stringify(plan));
            navigate('/itinerary');
        } catch (err: any) {
            console.error('[LandingPage] Failed to generate plan:', err);
            setError(err?.message?.includes('not found')
                ? `City not found. Try: Chennai, Ooty, Jaipur, Mumbai…`
                : 'Something went wrong. Make sure the server and Ollama are running.'
            );
        } finally {
            setIsLoading(false);
            setLoadingMsg('');
        }
    };

    const handleOnboardingFinish = (data: any) => {
        sessionStorage.setItem('onboarding_complete', 'true');
        sessionStorage.setItem('travault_profile', JSON.stringify(data));
        sessionStorage.setItem('user_profile', JSON.stringify({ fullName: data.fullName, preference: data.budgetPreference }));
        setOnboardingFinished(true);
        setTimeout(() => {
            setShowIntro(false);
        }, 1200);
    };

    return (
        <div className="landing-root">
            {showIntro && (
                <div className={`intro-container ${onboardingFinished ? 'onboarding-finished' : ''}`}>
                    <IntroSequence onFinish={handleOnboardingFinish} />
                </div>
            )}

            {/* ── Mapbox dark map underlay (fixed, blurred, dimmed) ── */}
            <MapboxBackground />
            {/* Gradient overlay keeps UI text readable */}
            <div className="landing-bg" />

            {/* Navigation Overlay */}
            <header className="lp-header glass" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100, display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '30px 40px' }}>
                <div className="landing-logo">
                    <div className="logo-mark">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                            <path d="M12 2L2 7l10 5 10-5-10-5z" fill="#00c9ff" opacity="0.9" />
                            <path d="M2 17l10 5 10-5" stroke="#34d399" strokeWidth="2" strokeLinecap="round" />
                            <path d="M2 12l10 5 10-5" stroke="#00c9ff" strokeWidth="2" strokeLinecap="round" opacity="0.5" />
                        </svg>
                    </div>
                    TRAVAULT
                </div>
                <div className="landing-nav-actions" style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                    <button className="lp-dashboard-btn" onClick={() => navigate('/dashboard')}>
                        My Trips
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </button>
                    <button className="lp-profile-btn" onClick={() => navigate('/profile')} title="My Profile">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                            <circle cx="12" cy="7" r="4" />
                        </svg>
                    </button>
                </div>
            </header>

            {/* ── Hero ─────────────────────────────────────────────── */}
            <main className="landing-main">
                <div className="hero-wrapper">

                    <div className="hero-tag">
                        <span className="tag-dot" />
                        Real-time adaptive travel intelligence
                    </div>

                    <h1 className="hero-title">
                        Your trip,{' '}
                        <span className="gradient-text">reimagined</span>
                        <br />
                        in real-time.
                    </h1>

                    <p className="hero-sub">
                        Pick your city, dates &amp; vibe. TRAVAULT builds a smart itinerary that
                        automatically adapts to weather, crowds &amp; delays — keeping you on
                        track without manual replanning.
                    </p>

                    {/* ── Premium Trip Search Bar ───────────────────────────────────── */}
                    <TripSearchBar
                        onGenerate={runGenerate}
                        isLoading={isLoading}
                        loadingMsg={loadingMsg}
                    />
                    {error && <p className="input-error" style={{ textAlign: 'center', marginTop: 8 }}>⚠ {error}</p>}

                    {/* Duotone Feature Cards */}
                    <div className="feature-grid">
                        {FEATURES.map(f => (
                            <div key={f.label} className="feature-card">
                                <div className="feature-icon">{f.icon}</div>
                                <div className="feature-text">
                                    <span className="feature-label">{f.label}</span>
                                    <span className="feature-sub">{f.sub}</span>
                                </div>
                            </div>
                        ))}
                    </div>

                </div>
            </main>

            <TravelLoader isVisible={isLoading} message="Architecting your perfect journey" />
        </div>
    );
}
