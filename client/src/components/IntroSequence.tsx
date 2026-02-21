import { useState, useEffect } from 'react';

export interface UserProfile {
    fullName: string;
    nativePlace: string;
    travelType: 'solo' | 'couple' | 'group' | 'friends';
    budgetPreference: 'budget' | 'balanced' | 'premium';
}

interface Props {
    onFinish: (data: { fullName: string; preference: string; travelType: string }) => void;
}

type Phase = 'globe' | 'title' | 'profile';

const TOURIST_SPOTS = [
    {
        name: 'Meenakshi Temple',
        country: 'TN, India',
        top: '44.5%',
        left: '50%',
        img: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?q=80&w=800&auto=format&fit=crop',
        rotation: '71.7%'
    },
    {
        name: 'Doddabetta Peak',
        country: 'Ooty, India',
        top: '43.2%',
        left: '50%',
        img: 'https://images.unsplash.com/photo-1542401886-65d6c61db217?q=80&w=800&auto=format&fit=crop',
        rotation: '71.2%'
    },
    {
        name: 'Eiffel Tower',
        country: 'France',
        top: '22.9%',
        left: '50%',
        img: 'https://images.unsplash.com/photo-1511739001486-6bfe10ce785f?q=80&w=800&auto=format&fit=crop',
        rotation: '29.5%'
    },
    {
        name: 'Statue of Liberty',
        country: 'USA',
        top: '27.4%',
        left: '50%',
        img: 'https://images.unsplash.com/photo-1605130284535-11dd9eedc58a?q=80&w=800&auto=format&fit=crop',
        rotation: '87.3%'
    },
    {
        name: 'Pyramids of Giza',
        country: 'Egypt',
        top: '33.3%',
        left: '50%',
        img: 'https://images.unsplash.com/photo-1503177119275-0aa32b3a9368?q=80&w=800&auto=format&fit=crop',
        rotation: '45.6%'
    },
];

const TRAVEL_TYPES: { value: UserProfile['travelType']; icon: string; label: string }[] = [
    { value: 'solo', icon: '🧍', label: 'Solo' },
    { value: 'couple', icon: '💑', label: 'Couple' },
    { value: 'friends', icon: '👯', label: 'Friends' },
    { value: 'group', icon: '👨‍👩‍👧', label: 'Family' },
];

export default function IntroSequence({ onFinish }: Props) {
    const [phase, setPhase] = useState<Phase>('globe');
    const [currentSpot, setCurrentSpot] = useState(0);
    const [formData, setFormData] = useState({ fullName: '', preference: 'balanced', travelType: 'solo' as 'solo' | 'couple' | 'friends' | 'family' });

    useEffect(() => {
        if (phase === 'globe') {
            const spotInterval = setInterval(() => {
                setCurrentSpot(prev => {
                    if (prev === TOURIST_SPOTS.length - 1) {
                        clearInterval(spotInterval);
                        setTimeout(() => setPhase('title'), 3500);
                        return prev;
                    }
                    return prev + 1;
                });
            }, 3500);
            return () => clearInterval(spotInterval);
        }

        if (phase === 'title') {
            const timer = setTimeout(() => setPhase('profile'), 3000);
            return () => clearTimeout(timer);
        }
    }, [phase]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.fullName.trim()) return;
        // Persist profile so the rest of the app can read it
        sessionStorage.setItem('travault_profile', JSON.stringify(formData));
        onFinish(formData);
    };

    return (
        <div className={`intro-overlay phase-${phase}`} style={{
            ['--globe-rotation' as any]: TOURIST_SPOTS[currentSpot]?.rotation
        }}>
            {/* ── Phase 1: Globe ── */}
            <div className="sequence-globe-container">
                <div className="globe-status-overlay">
                    <span className="scanning-dot" />
                    Synchronizing Destinations...
                </div>
                <div className="globe-wrapper">
                    <div className="globe-sphere">
                        <div className="globe-texture-underlay" />
                        <div className="globe-map" />
                        <div className="globe-shadow" />
                    </div>
                    {TOURIST_SPOTS.map((spot, i) => (
                        <div
                            key={spot.name}
                            className={`globe-marker ${currentSpot === i ? 'visible' : ''}`}
                            style={{ top: spot.top, left: spot.left }}
                        >
                            <div className="marker-dot" />
                            <div className="marker-label-wrapper">
                                <div className="marker-img-pop">
                                    <img
                                        src={spot.img}
                                        alt={spot.name}
                                        loading="eager"
                                        onLoad={(e) => (e.currentTarget.style.opacity = '1')}
                                        onError={(e) => {
                                            e.currentTarget.src = 'https://images.unsplash.com/photo-1548013146-72479768bbaa?q=80&w=600&auto=format&fit=crop';
                                        }}
                                        style={{ opacity: 0, transition: 'opacity 0.4s' }}
                                    />
                                    <div className="img-glow" />
                                </div>
                                <div className="marker-label">
                                    <span className="m-name">{spot.name}</span>
                                    <span className="m-country">{spot.country}</span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* ── Phase 2: Title Reveal ── */}
            <div className="sequence-title-container">
                <h1 className="travault-cinematic-title">
                    {"TRAVAULT".split('').map((char, i) => (
                        <span key={i} style={{ animationDelay: `${i * 0.1}s` }}>{char}</span>
                    ))}
                </h1>
                <p className="travault-cinematic-sub">AI-Powered Travel Intelligence</p>
            </div>

            {/* ── Phase 3: Profile Form ── */}
            <div className="sequence-profile-container">
                <form className="intro-profile-card" onSubmit={handleSubmit}>
                    <header className="intro-card-header">
                        <h2>Build Your Travel Identity</h2>
                        <p>So TRAVAULT can personalize every recommendation for you</p>
                    </header>

                    <div className="intro-form-body">
                        {/* Full Name */}
                        <div className="intro-input-group">
                            <label>Your Name</label>
                            <input
                                type="text"
                                required
                                value={formData.fullName}
                                onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                                placeholder="e.g. Libin"
                                autoFocus
                            />
                        </div>

                        <div className="intro-input-group">
                            <label>Travel Type</label>
                            <div className="intro-pref-options intro-travel-type">
                                <button type="button" className={formData.travelType === 'solo' ? 'active' : ''} onClick={() => setFormData({ ...formData, travelType: 'solo' })}>
                                    🧳 Solo
                                </button>
                                <button type="button" className={formData.travelType === 'couple' ? 'active' : ''} onClick={() => setFormData({ ...formData, travelType: 'couple' })}>
                                    💑 Couple
                                </button>
                                <button type="button" className={formData.travelType === 'friends' ? 'active' : ''} onClick={() => setFormData({ ...formData, travelType: 'friends' })}>
                                    🎉 Friends
                                </button>
                                <button type="button" className={formData.travelType === 'family' ? 'active' : ''} onClick={() => setFormData({ ...formData, travelType: 'family' })}>
                                    🏠 Family
                                </button>
                            </div>
                        </div>

                        <div className="intro-input-group">
                            <label>Travel Preference</label>
                            <div className="intro-pref-options">
                                <button
                                    type="button"
                                    className={formData.budgetPreference === 'budget' ? 'active' : ''}
                                    onClick={() => setFormData({ ...formData, budgetPreference: 'budget' })}
                                >
                                    💰 Budget
                                </button>
                                <button
                                    type="button"
                                    className={formData.budgetPreference === 'balanced' ? 'active' : ''}
                                    onClick={() => setFormData({ ...formData, budgetPreference: 'balanced' })}
                                >
                                    ✨ Balanced
                                </button>
                                <button
                                    type="button"
                                    className={formData.budgetPreference === 'premium' ? 'active' : ''}
                                    onClick={() => setFormData({ ...formData, budgetPreference: 'premium' })}
                                >
                                    🏆 Premium
                                </button>
                            </div>
                        </div>
                    </div>

                    <button type="submit" className="intro-submit-btn">
                        Enter Travault
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </button>
                </form>
            </div>
        </div>
    );
}
