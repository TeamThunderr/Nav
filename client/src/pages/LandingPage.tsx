import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import IntroSequence from '../components/IntroSequence';
import MapboxBackground from '../components/MapboxBackground';
import TravelLoader from '../components/TravelLoader';

const SUGGESTIONS = [
    'Trip to Chennai from Oct 2-4',
    'Weekend in Ooty from Nov 15-17',
    'Mumbai city break Oct 20-22',
    'Explore Jaipur from Dec 1-3',
];

// â”€â”€ Typewriter placeholder â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function useCyclingPlaceholder(items: string[], speed = 65, pause = 2200) {
    const [text, setText] = useState('');
    const [itemIdx, setItemIdx] = useState(0);
    const [charIdx, setCharIdx] = useState(0);
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        const current = items[itemIdx];
        const delay = deleting ? 28 : charIdx === current.length ? pause : speed;
        const t = setTimeout(() => {
            if (!deleting) {
                if (charIdx < current.length) { setText(current.slice(0, charIdx + 1)); setCharIdx(c => c + 1); }
                else setDeleting(true);
            } else {
                if (charIdx > 0) { setText(current.slice(0, charIdx - 1)); setCharIdx(c => c - 1); }
                else { setDeleting(false); setItemIdx(i => (i + 1) % items.length); }
            }
        }, delay);
        return () => clearTimeout(t);
    }, [charIdx, deleting, itemIdx, items, speed, pause]);

    return text;
}



// â”€â”€ Feature icons (duotone style) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

// â”€â”€ Main Landing Page â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
// Module-level flag: resets on every browser refresh, persists during SPA nav
let _introShown = false;

export default function LandingPage() {
    const navigate = useNavigate();
    const [showIntro, setShowIntro] = useState(() => !_introShown);

    const [onboardingFinished, setOnboardingFinished] = useState(false);
    const [query, setQuery] = useState('');
    const [isListening, setIsListening] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);
    const recognitionRef = useRef<any>(null);
    const placeholder = useCyclingPlaceholder(SUGGESTIONS);

    useEffect(() => {
        const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (SR) {
            const rec = new SR();
            rec.continuous = false;
            rec.interimResults = true;
            rec.lang = 'en-IN';
            rec.onresult = (e: any) => {
                const transcript = Array.from(e.results as any[])
                    .map((r: any) => r[0].transcript)
                    .join('');
                setQuery(transcript);
            };
            rec.onend = () => setIsListening(false);
            recognitionRef.current = rec;
        }
    }, []);

    const toggleVoice = () => {
        const rec = recognitionRef.current;
        if (!rec) return;
        if (isListening) { rec.stop(); setIsListening(false); }
        else { rec.start(); setIsListening(true); }
    };

    const handleGenerate = async () => {
        const trimmed = query.trim();
        if (!trimmed) { setError('Please describe your trip first.'); inputRef.current?.focus(); return; }
        setError('');
        setIsLoading(true);
        sessionStorage.setItem('travault_query', trimmed);
        // Extended loading time to show the premium globe loader
        await new Promise(r => setTimeout(r, 2200));
        setIsLoading(false);
        navigate('/itinerary');
    };

    const handleKeyDown = (e: React.KeyboardEvent) => { if (e.key === 'Enter') handleGenerate(); };

    const handleOnboardingFinish = (data: { fullName: string; preference: string }) => {
        // Mark as shown for this page-load (in-memory, not storage)
        _introShown = true;
        sessionStorage.setItem('user_profile', JSON.stringify(data));

        // Trigger exit animation
        setOnboardingFinished(true);

        // Wait for exit animation to finish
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

            {/* â”€â”€ Mapbox dark map underlay (fixed, blurred, dimmed) â”€â”€ */}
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

            {/* â”€â”€ Hero â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
            <main className="landing-main">
                <div className="hero-wrapper">

                    <div className="hero-tag">
                        <span className="tag-dot" />
                        Real-time adaptive travel intelligence
                    </div>

                    <h1 className="hero-title">
                        Your trip,{' '}
                        <span className="gradient-text">rewritten</span>
                        <br />
                        in real-time.
                    </h1>

                    <p className="hero-sub">
                        Describe where you want to go. TRAVAULT builds a smart itinerary that
                        automatically adapts to weather, crowds &amp; delays - keeping you on
                        track without manual replanning.
                    </p>

                    {/* â”€â”€ Glassmorphism Input Card â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
                    <div className={`glass-card ${isListening ? 'glass-card--listening' : ''}`}>
                        <div className="glass-inner">
                            <span className="input-plane">
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                                    <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
                                        fill="#00c9ff" opacity="0.9" />
                                </svg>
                            </span>

                            <input
                                ref={inputRef}
                                type="text"
                                className="trip-input"
                                value={query}
                                onChange={e => { setQuery(e.target.value); setError(''); }}
                                onKeyDown={handleKeyDown}
                                placeholder={placeholder || 'Describe your trip...'}
                                autoComplete="off"
                                spellCheck={false}
                            />

                            {/* Voice btn */}
                            <button
                                className={`voice-btn ${isListening ? 'voice-btn--active' : ''}`}
                                onClick={toggleVoice}
                                title={isListening ? 'Stop' : 'Speak your trip'}
                                type="button"
                            >
                                {isListening ? <MicOnIcon /> : <MicOffIcon />}
                            </button>

                            {/* Generate btn */}
                            <button
                                className={`generate-btn ${isLoading ? 'generate-btn--loading' : ''}`}
                                onClick={handleGenerate}
                                disabled={isLoading}
                                type="button"
                            >
                                {isLoading
                                    ? <span className="btn-spinner" />
                                    : <><span>Generate Plan</span><ArrowIcon /></>
                                }
                            </button>
                        </div>

                        {error && <p className="input-error">{error}</p>}


                        {/* Suggestion chips */}
                        <div className="suggestions">
                            <span className="suggestions-label">Try â†’</span>
                            {SUGGESTIONS.map(s => (
                                <button
                                    key={s}
                                    className="chip"
                                    onClick={() => { setQuery(s); inputRef.current?.focus(); }}
                                    type="button"
                                >
                                    {s}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* â”€â”€ Duotone Feature Cards â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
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

// â”€â”€ Icon Components â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
function MicOffIcon() {
    return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="23" />
            <line x1="8" y1="23" x2="16" y2="23" />
        </svg>
    );
}

function MicOnIcon() {
    return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" stroke="currentColor" fill="none" strokeWidth="1.8" />
            <line x1="12" y1="19" x2="12" y2="23" stroke="currentColor" strokeWidth="1.8" />
            <line x1="8" y1="23" x2="16" y2="23" stroke="currentColor" strokeWidth="1.8" />
        </svg>
    );
}

function ArrowIcon() {
    return (
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M5 12h14M12 5l7 7-7 7" />
        </svg>
    );
}

