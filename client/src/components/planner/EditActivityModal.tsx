import { useState } from 'react';
import type { Activity } from '../../data/mockItinerary';
import { ALTERNATIVE_PLACES } from '../../data/mockItinerary';

interface Props {
    activity: Activity;
    cityName: string;
    /** All activities in the same day so we can exclude already-placed ones */
    dayActivities: Activity[];
    onSave: (updated: Activity, deltaMins: number) => void;
    onClose: () => void;
}

/** Parse "1.5 hrs", "2 hrs", "45 min", "1 hr", "" → total minutes */
function parseDurationMins(dur: string): number {
    if (!dur) return 0;
    const d = dur.toLowerCase().trim();
    const minMatch = d.match(/^([\d.]+)\s*min/);
    if (minMatch) return Math.round(Number(minMatch[1]));
    const hrMatch = d.match(/^([\d.]+)\s*hr/);
    if (hrMatch) return Math.round(Number(hrMatch[1]) * 60);
    return 0;
}

/** Parse "10:00 AM" → total minutes since midnight */
function parseTimeMins(time: string): number {
    const m = time.match(/^(\d+):(\d+)\s*(AM|PM)$/i);
    if (!m) return 0;
    let h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    const period = m[3].toUpperCase();
    if (period === 'PM' && h !== 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return h * 60 + min;
}

/** Format total minutes since midnight → "10:00 AM" */
function formatTimeMins(totalMins: number): string {
    totalMins = Math.max(0, Math.min(1439, totalMins));
    const h24 = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export default function EditActivityModal({ activity, cityName, dayActivities, onSave, onClose }: Props) {
    const [isCustom, setIsCustom] = useState(false);
    const [formData, setFormData] = useState<Activity>({ ...activity });

    const allAlternatives = ALTERNATIVE_PLACES[cityName] || [];
    const existingNames = new Set(
        dayActivities.filter(a => a.id !== activity.id).map(a => a.name.toLowerCase())
    );
    const alternatives = allAlternatives.filter(
        alt => !existingNames.has(alt.name.toLowerCase())
    );

    const handleSelectAlternative = (alt: Omit<Activity, 'id' | 'time'>) => {
        setFormData(prev => ({
            ...prev,
            name: alt.name,
            category: alt.category,
            description: alt.description,
            coords: alt.coords,
            duration: alt.duration,
        }));
    };

    const handleSave = () => {
        const origTimeMins = parseTimeMins(activity.time);
        const newTimeMins = parseTimeMins(formData.time);
        const timeDelta = newTimeMins - origTimeMins;
        const origDurMins = parseDurationMins(activity.duration);
        const newDurMins = parseDurationMins(formData.duration);
        const durDelta = newDurMins - origDurMins;
        const totalDelta = timeDelta + durDelta;
        onSave(formData, totalDelta);
    };

    const isSelected = (name: string) => formData.name === name;

    const timeDelta = parseTimeMins(formData.time) - parseTimeMins(activity.time);
    const durDelta = parseDurationMins(formData.duration) - parseDurationMins(activity.duration);
    const totalShift = timeDelta + durDelta;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content icp-modal" onClick={e => e.stopPropagation()}>
                <div className="icp-modal-header">
                    <div>
                        <h2 style={{ fontSize: '18px', fontWeight: 800 }}>Edit Activity</h2>
                        <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.4)', marginTop: '2px' }}>
                            Replacing <span style={{ color: '#00c9ff' }}>{activity.name}</span>
                        </div>
                    </div>
                    <button className="icp-modal-close" onClick={onClose}>×</button>
                </div>

                <div className="icp-modal-body">
                    {!isCustom ? (
                        <div>
                            <div style={{ fontSize: '12px', fontWeight: 700, color: 'rgba(255,255,255,0.3)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '16px' }}>
                                Suggested Alternatives
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                {alternatives.map((alt, i) => (
                                    <button
                                        key={i}
                                        onClick={() => handleSelectAlternative(alt)}
                                        style={{
                                            display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px',
                                            background: isSelected(alt.name) ? 'rgba(0, 201, 255, 0.1)' : 'rgba(255, 255, 255, 0.03)',
                                            border: `1px solid ${isSelected(alt.name) ? 'rgba(0, 201, 255, 0.3)' : 'rgba(255, 255, 255, 0.08)'}`,
                                            borderRadius: '12px', color: 'inherit', cursor: 'pointer', textAlign: 'left', transition: 'all 0.2s'
                                        }}
                                    >
                                        <div style={{ flex: 1, minWidth: 0 }}>
                                            <div style={{ fontSize: '14px', fontWeight: 700, marginBottom: '2px' }}>{alt.name}</div>
                                            <div style={{ fontSize: '11px', color: 'rgba(255,255,255,0.4)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{alt.description}</div>
                                        </div>
                                        <div style={{ fontSize: '10px', fontWeight: 700, color: '#00c9ff', marginLeft: '12px', background: 'rgba(0,201,255,0.05)', padding: '4px 8px', borderRadius: '6px' }}>{alt.duration}</div>
                                    </button>
                                ))}
                                <button
                                    onClick={() => setIsCustom(true)}
                                    style={{ padding: '12px', border: '1px dashed rgba(255,255,255,0.2)', borderRadius: '12px', background: 'transparent', color: 'rgba(255,255,255,0.6)', cursor: 'pointer', fontSize: '13px' }}
                                >
                                    + Add custom place details
                                </button>
                            </div>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <label style={{ fontSize: '11px', fontWeight: 700, opacity: 0.5 }}>PLACE NAME</label>
                                <input
                                    style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '12px', color: 'white', outline: 'none' }}
                                    value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })}
                                />
                            </div>
                            <div style={{ display: 'flex', gap: '12px' }}>
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <label style={{ fontSize: '11px', fontWeight: 700, opacity: 0.5 }}>START TIME</label>
                                    <input
                                        style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '12px', color: 'white', outline: 'none' }}
                                        value={formData.time} onChange={e => setFormData({ ...formData, time: e.target.value })}
                                    />
                                </div>
                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    <label style={{ fontSize: '11px', fontWeight: 700, opacity: 0.5 }}>DURATION</label>
                                    <input
                                        style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '12px', color: 'white', outline: 'none' }}
                                        value={formData.duration} onChange={e => setFormData({ ...formData, duration: e.target.value })}
                                    />
                                </div>
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                <label style={{ fontSize: '11px', fontWeight: 700, opacity: 0.5 }}>DESCRIPTION</label>
                                <textarea
                                    style={{ width: '100%', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '10px', padding: '12px', color: 'white', outline: 'none', resize: 'none' }}
                                    rows={3} value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })}
                                />
                            </div>
                            <button onClick={() => setIsCustom(false)} style={{ background: 'none', border: 'none', color: '#00c9ff', fontSize: '12px', fontWeight: 600, cursor: 'pointer', textAlign: 'left', width: 'fit-content' }}>
                                ← Back to suggestions
                            </button>
                        </div>
                    )}

                    {totalShift !== 0 && (
                        <div style={{ marginTop: '20px', padding: '12px', background: 'rgba(251, 191, 36, 0.05)', border: '1px solid rgba(251, 191, 36, 0.1)', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '14px' }}>⏱</span>
                            <span style={{ fontSize: '12px', color: '#fbbf24', fontWeight: 600 }}>
                                Subsequent events will shift {totalShift > 0 ? `+${totalShift} min later` : `${totalShift} min earlier`}
                            </span>
                        </div>
                    )}
                </div>

                <div style={{ padding: '20px 24px', borderTop: '1px solid rgba(255,255,255,0.06)', display: 'flex', gap: '12px' }}>
                    <button onClick={onClose} style={{ flex: 1, padding: '12px', borderRadius: '12px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: 'white', fontWeight: 700, cursor: 'pointer' }}>
                        Cancel
                    </button>
                    <button
                        onClick={handleSave}
                        disabled={!isCustom && formData.name === activity.name}
                        style={{ flex: 1, padding: '12px', borderRadius: '12px', background: '#00c9ff', color: 'white', border: 'none', fontWeight: 700, cursor: 'pointer', opacity: (!isCustom && formData.name === activity.name) ? 0.4 : 1 }}
                    >
                        {isCustom ? 'Save Changes' : 'Replace Activity'}
                    </button>
                </div>
            </div>
        </div>
    );
}

export { parseDurationMins, parseTimeMins, formatTimeMins };
