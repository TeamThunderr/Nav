import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

interface ProfileData {
    fullName: string;
    username: string;
    preference: 'budget' | 'balanced' | 'premium';
    travelType: 'solo' | 'couple' | 'friends' | 'family';
}

const PREFERENCES = {
    budget: {
        label: 'Budget-Friendly',
        desc: 'Smart savings, local experiences',
        icon: '💰',
        color: '#34d399'
    },
    balanced: {
        label: 'Balanced Comfort',
        desc: 'Best of both worlds',
        icon: '✨',
        color: '#fbbf24'
    },
    premium: {
        label: 'Premium Experience',
        desc: 'Luxury stays & top-tier service',
        icon: '🏆',
        color: '#7c6fff'
    }
};

const TRAVEL_TYPES = {
    solo: { label: 'Solo Explorer', icon: '🧳', desc: 'Free-spirited solo adventure' },
    couple: { label: 'Couple Getaway', icon: '💑', desc: 'Romantic moments together' },
    friends: { label: 'Friends Trip', icon: '🎉', desc: 'Fun adventures with your crew' },
    family: { label: 'Family Vacation', icon: '🏠', desc: 'Creating memories with loved ones' },
};


export default function ProfilePage() {
    const navigate = useNavigate();
    const [isEditing, setIsEditing] = useState(false);
    const [isLoaded, setIsLoaded] = useState(false);

    // Default data
    const [profile, setProfile] = useState<ProfileData>({
        fullName: 'smith',
        username: 'smith',
        preference: 'premium',
        travelType: 'solo' as const,
    });

    // Temp state for editing
    const [editForm, setEditForm] = useState<ProfileData>({ ...profile });

    useEffect(() => {
        // Initial entry animation trigger
        const timer = setTimeout(() => setIsLoaded(true), 100);
        return () => clearTimeout(timer);
    }, []);

    const handleUpdate = () => {
        setProfile(editForm);
        setIsEditing(false);
    };

    const handleClear = () => {
        if (window.confirm('Are you sure you want to clear your profile details?')) {
            setProfile({
                fullName: '',
                username: '',
                preference: 'balanced',
                travelType: 'solo',
            });
        }
    };

    return (
        <div className={`profile-premium-root ${isLoaded ? 'page-loaded' : ''}`}>
            {/* Decorative Background Elements */}
            <div className="profile-bg-glow" style={{ background: PREFERENCES[profile.preference].color }} />
            <div className="profile-floating-orbit" />

            <header className="premium-header">
                <button className="back-circle" onClick={() => navigate('/')} title="Back to Home">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </button>
            </header>

            <main className="premium-main">
                <div className={`profile-container ${isEditing ? 'is-editing' : ''}`}>

                    {/* LEFT SIDEBAR: IDENTITY */}
                    <aside className="profile-sidebar">
                        <div className="avatar-wrapper">
                            <div className="avatar-glow" />
                            <div className="avatar-main">
                                {profile.fullName ? profile.fullName[0].toUpperCase() : '?'}
                            </div>
                            <div className="avatar-ring" />
                        </div>

                        <div className="identity-text">
                            <h1 className="display-name">{profile.fullName || 'Anonymous'}</h1>
                            <p className="handle">@{profile.username || 'user'}</p>
                        </div>

                        <div className="membership-card">
                            <div className="membership-inner">
                                <span className="m-icon">{PREFERENCES[profile.preference].icon}</span>
                                <div className="m-text">
                                    <span className="m-label">AESTHETIC LEVEL</span>
                                    <span className="m-value">{PREFERENCES[profile.preference].label}</span>
                                </div>
                            </div>
                        </div>

                        <div className="membership-card" style={{ marginTop: '10px', background: 'rgba(255,255,255,0.04)' }}>
                            <div className="membership-inner">
                                <span className="m-icon">{TRAVEL_TYPES[profile.travelType].icon}</span>
                                <div className="m-text">
                                    <span className="m-label">TRAVEL STYLE</span>
                                    <span className="m-value">{TRAVEL_TYPES[profile.travelType].label}</span>
                                </div>
                            </div>
                        </div>

                        {!isEditing && (
                            <div className="sidebar-actions">
                                <button className="p-btn p-btn-primary" onClick={() => { setEditForm({ ...profile }); setIsEditing(true); }}>
                                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                        <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" />
                                        <path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                                    </svg>
                                    Edit Identity
                                </button>
                                <button className="p-btn p-btn-ghost" onClick={handleClear}>
                                    Clear Profile
                                </button>
                            </div>
                        )}
                    </aside>

                    {/* MAIN CONTENT: DETAILS / EDIT FORM */}
                    <section className="profile-content">
                        {isEditing ? (
                            <div className="edit-view-container">
                                <header className="content-header">
                                    <h2 className="content-title">Refine Your Soul</h2>
                                    <p className="content-hint">Adjust your preferences for a tailored journey.</p>
                                </header>

                                <div className="content-body">
                                    <div className="input-field">
                                        <label>Full Identity Name</label>
                                        <div className="input-wrap">
                                            <input
                                                type="text"
                                                value={editForm.fullName}
                                                onChange={e => setEditForm({ ...editForm, fullName: e.target.value, username: e.target.value.toLowerCase().replace(/\s/g, '') })}
                                                placeholder="Enter your name..."
                                            />
                                            <div className="input-focus-line" />
                                        </div>
                                    </div>

                                    <div className="preference-selector" style={{ marginTop: '16px' }}>
                                        <label>Travel Type</label>
                                        <div className="modern-pref-grid">
                                            {(Object.entries(TRAVEL_TYPES) as [keyof typeof TRAVEL_TYPES, typeof TRAVEL_TYPES.solo][]).map(([key, item]) => (
                                                <button
                                                    key={key}
                                                    className={`modern-pref-card ${editForm.travelType === key ? 'selected' : ''}`}
                                                    onClick={() => setEditForm({ ...editForm, travelType: key })}
                                                >
                                                    <div className="card-selection-glow" />
                                                    <span className="card-icon">{item.icon}</span>
                                                    <div className="card-info">
                                                        <span className="card-label">{item.label}</span>
                                                        <span className="card-desc">{item.desc}</span>
                                                    </div>
                                                    <div className="card-radio">
                                                        <div className="radio-inner" />
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="preference-selector" style={{ marginTop: '16px' }}>
                                        <label>How should your journey feel?</label>
                                        <div className="modern-pref-grid">
                                            {(Object.entries(PREFERENCES) as [keyof typeof PREFERENCES, typeof PREFERENCES.budget][]).map(([key, item]) => (
                                                <button
                                                    key={key}
                                                    className={`modern-pref-card ${editForm.preference === key ? 'selected' : ''}`}
                                                    onClick={() => setEditForm({ ...editForm, preference: key })}
                                                >
                                                    <div className="card-selection-glow" />
                                                    <span className="card-icon">{item.icon}</span>
                                                    <div className="card-info">
                                                        <span className="card-label">{item.label}</span>
                                                        <span className="card-desc">{item.desc}</span>
                                                    </div>
                                                    <div className="card-radio">
                                                        <div className="radio-inner" />
                                                    </div>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                <footer className="content-footer">
                                    <button className="p-btn p-btn-ghost" onClick={() => setIsEditing(false)}>Discard</button>
                                    <button className="p-btn p-btn-gradient" onClick={handleUpdate}>Save Identity</button>
                                </footer>
                            </div>
                        ) : (
                            <div className="preview-view-container">
                                <div className="info-masonry">
                                    <div className="info-tile tile-large">
                                        <div className="tile-icon">🏷️</div>
                                        <div className="tile-content">
                                            <span className="tile-label">Primary Alias</span>
                                            <span className="tile-value">{profile.fullName}</span>
                                        </div>
                                    </div>
                                    <div className="info-tile">
                                        <div className="tile-icon">🔗</div>
                                        <div className="tile-content">
                                            <span className="tile-label">System Handle</span>
                                            <span className="tile-value">@{profile.username}</span>
                                        </div>
                                    </div>
                                    <div className="info-tile tile-accent" style={{ '--accent-color': PREFERENCES[profile.preference].color } as any}>
                                        <div className="tile-icon">{PREFERENCES[profile.preference].icon}</div>
                                        <div className="tile-content">
                                            <span className="tile-label">Travel Preference</span>
                                            <span className="tile-value">{PREFERENCES[profile.preference].label}</span>
                                        </div>
                                    </div>
                                    <div className="info-tile">
                                        <div className="tile-icon">{TRAVEL_TYPES[profile.travelType].icon}</div>
                                        <div className="tile-content">
                                            <span className="tile-label">Travel Style</span>
                                            <span className="tile-value">{TRAVEL_TYPES[profile.travelType].label}</span>
                                        </div>
                                    </div>
                                    <div className="info-tile tile-wide">
                                        <div className="tile-icon">📄</div>
                                        <div className="tile-content">
                                            <span className="tile-label">Current Soul Description</span>
                                            <span className="tile-value">{PREFERENCES[profile.preference].desc}</span>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </section>
                </div>
            </main>
        </div>
    );
}
