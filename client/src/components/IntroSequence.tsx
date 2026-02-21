import { useState, useEffect } from 'react';

interface Props {
    onFinish: (data: { fullName: string; preference: string; travelType: string }) => void;
}

type Phase = 'globe' | 'title' | 'profile';

const TOURIST_SPOTS = [
    {
        name: 'Meenakshi Temple',
        country: 'TN, India',
        top: '44.5%', // Precise latitude for Madurai (9.9° N)
        left: '50%',
        img: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?q=80&w=800&auto=format&fit=crop',
        rotation: '71.7%' // Definitive calibration for India (Step 637 verification)
    },
    {
        name: 'Eiffel Tower',
        country: 'France',
        top: '22.9%', // Precise latitude for Paris (48.8° N)
        left: '50%',
        img: 'https://images.unsplash.com/photo-1511739001486-6bfe10ce785f?q=80&w=800&auto=format&fit=crop',
        rotation: '29.5%' // Mathematically calibrated (0° Long + 1.1% shift)
    },
    {
        name: 'Statue of Liberty',
        country: 'USA',
        top: '27.4%', // Precise latitude for NYC (40.7° N)
        left: '50%',
        img: 'https://images.unsplash.com/photo-1605130284535-11dd9eedc58a?q=80&w=800&auto=format&fit=crop',
        rotation: '87.3%' // Mathematically calibrated (0° Long - 41.1% shift)
    },
    {
        name: 'Great Wall',
        country: 'China',
        top: '27.9%', // Precise latitude for China North (39.9° N)
        left: '50%',
        img: 'https://images.unsplash.com/photo-1508804185872-d7badad00f7d?q=80&w=800&auto=format&fit=crop',
        rotation: '92.8%' // Mathematically calibrated (0° Long + 64.4% shift)
    },
    {
        name: 'Pyramids',
        country: 'Egypt',
        top: '33.3%', // Precise latitude for Cairo (30° N)
        left: '50%',
        img: 'https://images.unsplash.com/photo-1503177119275-0aa32b3a9368?q=80&w=800&auto=format&fit=crop',
        rotation: '45.6%' // Mathematically calibrated (0° Long + 17.2% shift)
    },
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
        onFinish(formData);
    };

    return (
        <div className={`intro-overlay phase-${phase}`} style={{
            ['--globe-rotation' as any]: TOURIST_SPOTS[currentSpot]?.rotation
        }}>
            {/* Phase 1: Globe */}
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
                                            // Recovery URL if Unsplash fails - using highly reliable direct CDN
                                            e.currentTarget.src = `https://images.unsplash.com/photo-1548013146-72479768bbaa?q=80&w=600&auto=format&fit=crop`;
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

            {/* Phase 2: Title Reveal */}
            <div className="sequence-title-container">
                <h1 className="travault-cinematic-title">
                    {"TRAVAULT".split('').map((char, i) => (
                        <span key={i} style={{ animationDelay: `${i * 0.1}s` }}>{char}</span>
                    ))}
                </h1>
            </div>

            {/* Phase 3: Profile Form */}
            <div className="sequence-profile-container">
                <form className="intro-profile-card" onSubmit={handleSubmit}>
                    <header className="intro-card-header">
                        <h2>Initialize Your Identity</h2>
                        <p>How should Travault address you?</p>
                    </header>

                    <div className="intro-form-body">
                        <div className="intro-input-group">
                            <label>Full Name</label>
                            <input
                                type="text"
                                required
                                value={formData.fullName}
                                onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                                placeholder="e.g. Smith"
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
                                    className={formData.preference === 'budget' ? 'active' : ''}
                                    onClick={() => setFormData({ ...formData, preference: 'budget' })}
                                >
                                    💰 Budget
                                </button>
                                <button
                                    type="button"
                                    className={formData.preference === 'balanced' ? 'active' : ''}
                                    onClick={() => setFormData({ ...formData, preference: 'balanced' })}
                                >
                                    ✨ Balanced
                                </button>
                                <button
                                    type="button"
                                    className={formData.preference === 'premium' ? 'active' : ''}
                                    onClick={() => setFormData({ ...formData, preference: 'premium' })}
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
