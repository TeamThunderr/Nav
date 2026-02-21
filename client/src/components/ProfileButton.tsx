// ProfileButton.tsx — Navbar profile icon + dropdown + modal
// No auth. Device-ID based travel profile system.

import { useState, useRef, useEffect } from 'react';
import { useProfile, type TravelStyle } from '../hooks/useProfile';

// ── Travel style config ────────────────────────────────────────
const STYLES: { value: TravelStyle; label: string; sub: string; icon: string }[] = [
    { value: 'budget', label: 'Budget-Friendly', sub: 'Smart savings, local experiences', icon: '💰' },
    { value: 'balanced', label: 'Balanced Comfort', sub: 'Best of both worlds', icon: '✨' },
    { value: 'premium', label: 'Premium Experience', sub: 'Luxury stays & top-tier service', icon: '🏆' },
];

// ── Profile Icon SVG ──────────────────────────────────────────
function ProfileIcon({ hasProfile }: { hasProfile: boolean }) {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" strokeLinecap="round" />
            {hasProfile && (
                <circle cx="19" cy="5" r="3.5" fill="#34d399" stroke="#080b12" strokeWidth="1.5" />
            )}
        </svg>
    );
}

// ── Style badge label ─────────────────────────────────────────
function styleBadge(s: TravelStyle) {
    return STYLES.find(x => x.value === s)?.label ?? s;
}

// ── Main ProfileButton component ──────────────────────────────
export default function ProfileButton() {
    const { profile, loading, saving, welcome, saveProfile, clearProfile } = useProfile();
    const [dropOpen, setDropOpen] = useState(false);
    const [modalOpen, setModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);

    // Form state
    const [name, setName] = useState('');
    const [style, setStyle] = useState<TravelStyle>('balanced');
    const [formError, setFormError] = useState('');

    const dropRef = useRef<HTMLDivElement>(null);

    // Close dropdown on outside click
    useEffect(() => {
        function handler(e: MouseEvent) {
            if (dropRef.current && !dropRef.current.contains(e.target as Node)) {
                setDropOpen(false);
            }
        }
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    // Open modal with correct state
    const openCreate = () => {
        setName('');
        setStyle('balanced');
        setFormError('');
        setIsEditing(false);
        setDropOpen(false);
        setModalOpen(true);
    };

    const openEdit = () => {
        if (profile) {
            setName(profile.full_name);
            setStyle(profile.travel_style);
        }
        setFormError('');
        setIsEditing(true);
        setDropOpen(false);
        setModalOpen(true);
    };

    const handleProfileClick = () => {
        if (loading) return;
        if (!profile) { openCreate(); return; }
        setDropOpen(prev => !prev);
    };

    const handleSave = async () => {
        if (!name.trim()) { setFormError('Please enter your name.'); return; }
        setFormError('');
        try {
            await saveProfile(name.trim(), style);
            setModalOpen(false);
        } catch {
            setFormError('Failed to save. Please try again.');
        }
    };

    const handleClear = async () => {
        await clearProfile();
        setDropOpen(false);
    };

    return (
        <>
            {/* ── Welcome toast ─────────────────────────────────── */}
            {welcome && (
                <div className="profile-toast" role="status">
                    {welcome}
                </div>
            )}

            {/* ── Navbar button + dropdown ──────────────────────── */}
            <div className="profile-nav-wrap" ref={dropRef}>
                <button
                    className={`profile-nav-btn ${profile ? 'profile-nav-btn--active' : ''}`}
                    onClick={handleProfileClick}
                    title={profile ? profile.full_name : 'Create profile'}
                    type="button"
                    disabled={loading}
                >
                    <ProfileIcon hasProfile={!!profile} />
                    {profile && (
                        <span className="profile-nav-name">
                            {profile.full_name.split(' ')[0]}
                        </span>
                    )}
                </button>

                {/* Dropdown */}
                {dropOpen && profile && (
                    <div className="profile-dropdown" role="menu">
                        {/* Header */}
                        <div className="profile-drop-header">
                            <div className="profile-drop-avatar">
                                {profile.full_name.charAt(0).toUpperCase()}
                            </div>
                            <div>
                                <div className="profile-drop-name">{profile.full_name}</div>
                                <div className="profile-drop-style">
                                    {STYLES.find(s => s.value === profile.travel_style)?.icon}{' '}
                                    {styleBadge(profile.travel_style)}
                                </div>
                            </div>
                        </div>

                        <div className="profile-drop-divider" />

                        {/* Actions */}
                        <button className="profile-drop-item" onClick={openEdit} role="menuitem">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                            </svg>
                            Edit Profile
                        </button>
                        <button className="profile-drop-item profile-drop-item--danger" onClick={handleClear} role="menuitem">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                <path d="M10 11v6M14 11v6" />
                            </svg>
                            Clear Profile
                        </button>
                    </div>
                )}
            </div>

            {/* ── Modal ─────────────────────────────────────────── */}
            {modalOpen && (
                <div className="profile-backdrop" onClick={() => setModalOpen(false)}>
                    <div
                        className="profile-modal"
                        onClick={e => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label={isEditing ? 'Edit Travel Profile' : 'Create Travel Profile'}
                    >
                        {/* Glow accent */}
                        <div className="profile-modal-glow" />

                        {/* Close */}
                        <button className="profile-modal-close" onClick={() => setModalOpen(false)} aria-label="Close">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
                            </svg>
                        </button>

                        {/* Header */}
                        <div className="profile-modal-header">
                            <div className="profile-modal-icon">
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#6c8fff" strokeWidth="1.8">
                                    <circle cx="12" cy="8" r="4" />
                                    <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" strokeLinecap="round" />
                                </svg>
                            </div>
                            <div>
                                <h2 className="profile-modal-title">
                                    {isEditing ? 'Edit Profile' : 'Create Travel Profile'}
                                </h2>
                                <p className="profile-modal-sub">
                                    {isEditing
                                        ? 'Update your preferences anytime.'
                                        : 'Personalise your TRAVAULT experience.'}
                                </p>
                            </div>
                        </div>

                        {/* Name field */}
                        <div className="profile-field">
                            <label className="profile-label" htmlFor="profile-name">Full Name</label>
                            <input
                                id="profile-name"
                                className="profile-input"
                                type="text"
                                value={name}
                                onChange={e => { setName(e.target.value); setFormError(''); }}
                                placeholder="e.g. Arjun Kumar"
                                autoFocus
                                autoComplete="off"
                                maxLength={60}
                            />
                        </div>

                        {/* Travel style */}
                        <div className="profile-field">
                            <label className="profile-label">How would you like to travel?</label>
                            <div className="profile-style-grid">
                                {STYLES.map(s => (
                                    <button
                                        key={s.value}
                                        type="button"
                                        className={`profile-style-card ${style === s.value ? 'profile-style-card--selected' : ''}`}
                                        onClick={() => setStyle(s.value)}
                                    >
                                        <span className="profile-style-icon">{s.icon}</span>
                                        <span className="profile-style-label">{s.label}</span>
                                        <span className="profile-style-sub">{s.sub}</span>
                                        {style === s.value && (
                                            <span className="profile-style-check">
                                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6c8fff" strokeWidth="3">
                                                    <polyline points="20 6 9 17 4 12" />
                                                </svg>
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {formError && <p className="profile-error">{formError}</p>}

                        {/* Save */}
                        <button
                            className={`profile-save-btn ${saving ? 'profile-save-btn--loading' : ''}`}
                            onClick={() => void handleSave()}
                            disabled={saving}
                            type="button"
                        >
                            {saving
                                ? <><span className="btn-spinner" />Saving…</>
                                : isEditing ? 'Update Profile' : 'Save Profile'}
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}
