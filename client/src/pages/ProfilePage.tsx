import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

interface ProfileData {
    fullName: string;
    username: string;
    nativePlace?: string;
    travelType?: 'solo' | 'couple' | 'friends' | 'group';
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

const TRAVEL_TYPE_LABELS: Record<string, string> = {
    solo: '🧍 Solo',
    couple: '💑 Couple',
    friends: '👯 Friends',
    group: '👨‍👩‍👧 Family',
};

/** Load profile from sessionStorage (new key first, legacy fallback) */
function loadProfileFromStorage(): ProfileData {
    try {
        // New key saved by updated IntroSequence
        const raw = sessionStorage.getItem('travault_profile');
        if (raw) {
            const p = JSON.parse(raw);
            return {
                fullName: p.fullName || '',
                username: (p.fullName || '').toLowerCase().replace(/\s+/g, ''),
                nativePlace: p.nativePlace || '',
                travelType: p.travelType || 'solo',
                preference: p.budgetPreference || p.preference || 'balanced',
            };
        }
        // Legacy key
        const legacy = sessionStorage.getItem('user_profile');
        if (legacy) {
            const p = JSON.parse(legacy);
            return {
                fullName: p.fullName || '',
                username: (p.fullName || '').toLowerCase().replace(/\s+/g, ''),
                preference: p.preference || 'balanced',
            };
        }
    } catch { /* ignore */ }
    // Empty defaults — never show "smith" mock data
    return { fullName: '', username: '', preference: 'balanced' };
}

export default function ProfilePage() {
    const navigate = useNavigate();
    const [isEditing, setIsEditing] = useState(false);
    const [isLoaded, setIsLoaded] = useState(false);

    const [profile, setProfile] = useState<ProfileData>(loadProfileFromStorage);
    const [editForm, setEditForm] = useState<ProfileData>({ ...profile });

    useEffect(() => {
        const timer = setTimeout(() => setIsLoaded(true), 100);
        return () => clearTimeout(timer);
    }, []);

    // Keep editForm in sync when profile loads (handles delayed storage reads)
    useEffect(() => {
        setEditForm({ ...profile });
    }, [profile.fullName]);

    const handleUpdate = () => {
        const updated = {
            ...editForm,
            username: editForm.fullName.toLowerCase().replace(/\s+/g, ''),
        };
        setProfile(updated);
        // Persist back so IntroSequence data stays in sync
        sessionStorage.setItem('travault_profile', JSON.stringify({
            fullName: updated.fullName,
            nativePlace: updated.nativePlace || '',
            travelType: updated.travelType || 'solo',
            budgetPreference: updated.preference,
        }));
        sessionStorage.setItem('user_profile', JSON.stringify({ fullName: updated.fullName, preference: updated.preference }));
        setIsEditing(false);
    };

    const handleClear = () => {
        if (window.confirm('Are you sure you want to clear your profile details?')) {
            sessionStorage.removeItem('travault_profile');
            sessionStorage.removeItem('user_profile');
            setProfile({ fullName: '', username: '', preference: 'balanced' });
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
                            <h1 className="display-name">{profile.fullName || 'Set your name →'}</h1>
                            <p className="handle">@{profile.username || 'traveller'}</p>
                            {profile.nativePlace && (
                                <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 4 }}>
                                    📍 {profile.nativePlace}
                                </p>
                            )}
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

                                    <div className="input-field">
                                        <label>Native City</label>
                                        <div className="input-wrap">
                                            <input
                                                type="text"
                                                value={editForm.nativePlace || ''}
                                                onChange={e => setEditForm({ ...editForm, nativePlace: e.target.value })}
                                                placeholder="e.g. Chennai, Coimbatore…"
                                            />
                                            <div className="input-focus-line" />
                                        </div>
                                    </div>

                                    <div className="preference-selector">
                                        <label>Travel Style</label>
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, marginTop: 8 }}>
                                            {(['solo', 'couple', 'friends', 'group'] as const).map(t => (
                                                <button
                                                    key={t}
                                                    type="button"
                                                    className={`travel-type-btn ${editForm.travelType === t ? 'active' : ''}`}
                                                    onClick={() => setEditForm({ ...editForm, travelType: t })}
                                                >
                                                    <span className="tt-icon">{TRAVEL_TYPE_LABELS[t].split(' ')[0]}</span>
                                                    <span className="tt-label">{TRAVEL_TYPE_LABELS[t].split(' ')[1]}</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="preference-selector" style={{ marginTop: 20 }}>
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
                                            <span className="tile-value">{profile.fullName || '—'}</span>
                                        </div>
                                    </div>
                                    <div className="info-tile">
                                        <div className="tile-icon">🔗</div>
                                        <div className="tile-content">
                                            <span className="tile-label">System Handle</span>
                                            <span className="tile-value">@{profile.username || 'traveller'}</span>
                                        </div>
                                    </div>
                                    {profile.nativePlace && (
                                        <div className="info-tile">
                                            <div className="tile-icon">📍</div>
                                            <div className="tile-content">
                                                <span className="tile-label">Native City</span>
                                                <span className="tile-value">{profile.nativePlace}</span>
                                            </div>
                                        </div>
                                    )}
                                    {profile.travelType && (
                                        <div className="info-tile">
                                            <div className="tile-icon">🧳</div>
                                            <div className="tile-content">
                                                <span className="tile-label">Travel Style</span>
                                                <span className="tile-value">{TRAVEL_TYPE_LABELS[profile.travelType]}</span>
                                            </div>
                                        </div>
                                    )}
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





