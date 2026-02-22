// ============================================================
// SpotEditModal.tsx — TRAVAULT Spot Editor
// ============================================================
// Allows full editing of a single upcoming activity:
//   • Name rename
//   • Start time (12h picker)
//   • Duration (text input + ±15 min quick buttons)
//   • Quick extend: +30 min / +1 hr
//   • Delete spot
// On Save → parent cascades times and re-enriches transport.
// ============================================================

import React, { useState, useCallback } from 'react';
import type { Activity } from '../../data/mockItinerary';

interface Props {
    activity: Activity;
    onSave: (updated: Activity) => void;
    onDelete: (id: string) => void;
    onClose: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function timeToMins(t: string): number {
    const [time, mod] = (t || '09:00 AM').split(' ');
    let [h, m] = time.split(':').map(Number);
    if (mod === 'PM' && h < 12) h += 12;
    if (mod === 'AM' && h === 12) h = 0;
    return h * 60 + (m || 0);
}

function minsToTime(total: number): string {
    const clamped = Math.max(0, Math.min(total, 23 * 60 + 59));
    const h24 = Math.floor(clamped / 60);
    const m = clamped % 60;
    const ampm = h24 < 12 ? 'AM' : 'PM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

function parseDurToMins(dur: string): number {
    if (!dur) return 60;
    const m = dur.match(/(\d+(?:\.\d+)?)\s*(hr|hrs|hour|hours|min|mins)/i);
    if (!m) return 60;
    const val = parseFloat(m[1]);
    return m[2].toLowerCase().startsWith('h') ? Math.round(val * 60) : Math.round(val);
}

function minsToDurStr(mins: number): string {
    if (mins >= 60 && mins % 60 === 0) return `${mins / 60} hr${mins / 60 > 1 ? 's' : ''}`;
    if (mins >= 60) {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return `${h} hr${h > 1 ? 's' : ''} ${m} mins`;
    }
    return `${mins} mins`;
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function SpotEditModal({ activity, onSave, onDelete, onClose }: Props) {
    const [name, setName] = useState(activity.name);
    const [time, setTime] = useState(activity.time || '09:00 AM');
    const [durMins, setDurMins] = useState(parseDurToMins(activity.duration || '1 hr'));
    const [confirmDel, setConfirm] = useState(false);

    // Time picker helpers
    const timeMins = timeToMins(time);
    const changeTime = useCallback((delta: number) => {
        setTime(minsToTime(timeToMins(time) + delta));
    }, [time]);

    const changeDur = useCallback((delta: number) => {
        setDurMins(d => Math.max(15, d + delta));
    }, []);

    const handleSave = useCallback(() => {
        onSave({
            ...activity,
            name: name.trim() || activity.name,
            time,
            duration: minsToDurStr(durMins),
        });
    }, [activity, name, time, durMins, onSave]);

    const handleDelete = useCallback(() => {
        if (confirmDel) onDelete(activity.id);
        else setConfirm(true);
    }, [confirmDel, activity.id, onDelete]);

    const endTime = minsToTime(timeMins + durMins);

    return (
        <div style={overlay}>
            <div style={modal}>
                {/* Header */}
                <div style={header}>
                    <span style={{ fontSize: 18, fontWeight: 700 }}>✏️ Edit Spot</span>
                    <button onClick={onClose} style={closeBtnStyle} aria-label="Close">✕</button>
                </div>

                {/* Name */}
                <label style={label}>Spot name</label>
                <input
                    style={inputStyle}
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Activity name"
                />

                {/* Time */}
                <label style={label}>Start time</label>
                <div style={row}>
                    <button style={stepper} onClick={() => changeTime(-15)}>−15m</button>
                    <div style={timeDisplay}>{time}</div>
                    <button style={stepper} onClick={() => changeTime(15)}>+15m</button>
                    <button style={stepper} onClick={() => changeTime(60)}>+1hr</button>
                </div>

                {/* Duration */}
                <label style={label}>Duration — <span style={{ color: '#a78bfa' }}>{minsToDurStr(durMins)}</span></label>
                <div style={row}>
                    <button style={stepper} onClick={() => changeDur(-15)} disabled={durMins <= 15}>−15m</button>
                    <button style={stepper} onClick={() => changeDur(15)}>+15m</button>
                    <button style={stepper} onClick={() => changeDur(30)}>+30m</button>
                    <button style={stepper} onClick={() => changeDur(60)}>+1hr</button>
                </div>

                {/* Preview */}
                <div style={preview}>
                    🕐 {time} → {endTime} &nbsp;({minsToDurStr(durMins)})
                </div>

                {/* Actions */}
                <div style={actions}>
                    <button style={deleteBtn} onClick={handleDelete}>
                        {confirmDel ? '⚠️ Confirm Delete' : '🗑 Remove Spot'}
                    </button>
                    <div style={{ display: 'flex', gap: 8 }}>
                        <button style={cancelBtn} onClick={onClose}>Cancel</button>
                        <button style={saveBtn} onClick={handleSave}>Save Changes</button>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ── Styles ────────────────────────────────────────────────────────────────────
const overlay: React.CSSProperties = {
    position: 'fixed', inset: 0,
    background: 'rgba(0,0,0,0.65)',
    backdropFilter: 'blur(4px)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 1100,
};

const modal: React.CSSProperties = {
    background: 'linear-gradient(145deg, #1e1e2e, #16213e)',
    border: '1px solid rgba(167,139,250,0.25)',
    borderRadius: 16,
    padding: 28,
    minWidth: 360,
    maxWidth: 440,
    width: '92vw',
    boxShadow: '0 24px 64px rgba(0,0,0,0.6)',
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
    color: '#e2e8f0',
};

const header: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
};

const closeBtnStyle: React.CSSProperties = {
    background: 'none',
    border: 'none',
    color: '#94a3b8',
    fontSize: 18,
    cursor: 'pointer',
    padding: '2px 6px',
    borderRadius: 6,
};

const label: React.CSSProperties = {
    fontSize: 11,
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: 1,
    color: '#94a3b8',
    marginTop: 6,
};

const inputStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 8,
    padding: '9px 12px',
    color: '#e2e8f0',
    fontSize: 14,
    outline: 'none',
    width: '100%',
    boxSizing: 'border-box',
};

const row: React.CSSProperties = {
    display: 'flex',
    gap: 6,
    alignItems: 'center',
    flexWrap: 'wrap',
};

const timeDisplay: React.CSSProperties = {
    background: 'rgba(139,92,246,0.15)',
    border: '1px solid rgba(139,92,246,0.3)',
    borderRadius: 8,
    padding: '6px 12px',
    fontSize: 14,
    fontWeight: 600,
    color: '#c4b5fd',
    minWidth: 90,
    textAlign: 'center',
};

const stepper: React.CSSProperties = {
    background: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 8,
    color: '#e2e8f0',
    padding: '6px 10px',
    fontSize: 12,
    cursor: 'pointer',
    fontWeight: 600,
    transition: 'background 0.15s',
};

const preview: React.CSSProperties = {
    background: 'rgba(139,92,246,0.08)',
    border: '1px solid rgba(139,92,246,0.2)',
    borderRadius: 8,
    padding: '8px 12px',
    fontSize: 13,
    color: '#c4b5fd',
    marginTop: 4,
};

const actions: React.CSSProperties = {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    gap: 8,
    flexWrap: 'wrap',
};

const deleteBtn: React.CSSProperties = {
    background: 'rgba(239,68,68,0.12)',
    border: '1px solid rgba(239,68,68,0.3)',
    borderRadius: 8,
    color: '#f87171',
    padding: '8px 12px',
    fontSize: 12,
    cursor: 'pointer',
    fontWeight: 600,
};

const cancelBtn: React.CSSProperties = {
    background: 'rgba(255,255,255,0.06)',
    border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: 8,
    color: '#94a3b8',
    padding: '8px 16px',
    fontSize: 13,
    cursor: 'pointer',
};

const saveBtn: React.CSSProperties = {
    background: 'linear-gradient(135deg, #7c3aed, #6d28d9)',
    border: 'none',
    borderRadius: 8,
    color: '#fff',
    padding: '8px 18px',
    fontSize: 13,
    fontWeight: 700,
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(124,58,237,0.4)',
};
