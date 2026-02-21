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

    // "45 min" or "45 mins"
    const minMatch = d.match(/^([\d.]+)\s*min/);
    if (minMatch) return Math.round(Number(minMatch[1]));

    // "1.5 hrs" or "1 hr"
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
    // Clamp to same day (0 – 1439)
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

    // Exclude activities that are already in the day (by name), except the one being edited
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

    /** Compute the total cascade delta and pass it to PlannerPage */
    const handleSave = () => {
        // Delta from start time change (e.g. user manually moved from 10:00 AM → 11:00 AM = +60 min)
        const origTimeMins = parseTimeMins(activity.time);
        const newTimeMins = parseTimeMins(formData.time);
        const timeDelta = newTimeMins - origTimeMins;

        // Delta from duration change (e.g. 1 hr → 2 hrs = +60 min)
        const origDurMins = parseDurationMins(activity.duration);
        const newDurMins = parseDurationMins(formData.duration);
        const durDelta = newDurMins - origDurMins;

        // Total shift for ALL subsequent activities
        const totalDelta = timeDelta + durDelta;

        onSave(formData, totalDelta);
    };

    const isSelected = (name: string) => formData.name === name;

    return (
        <div className="modal-backdrop">
            <div className="modal-card">
                <header className="modal-header">
                    <div>
                        <h2 className="modal-title">Edit Activity</h2>
                        <p className="modal-subtitle">Replacing: <strong>{activity.name}</strong></p>
                    </div>
                    <button className="modal-close" onClick={onClose}>&times;</button>
                </header>

                <div className="modal-body">
                    {!isCustom ? (
                        <div className="modal-select-section">
                            <p className="modal-section-label">Choose a replacement place:</p>
                            <div className="alt-list">
                                {alternatives.length === 0 && (
                                    <p className="modal-empty-msg">No more alternatives available — try adding your own!</p>
                                )}
                                {alternatives.map((alt, i) => (
                                    <button
                                        key={i}
                                        className={`alt-item ${isSelected(alt.name) ? 'alt-item--active' : ''}`}
                                        onClick={() => handleSelectAlternative(alt)}
                                    >
                                        <div className="alt-info">
                                            <span className="alt-name">{alt.name}</span>
                                            <span className="alt-desc text-truncate">{alt.description}</span>
                                        </div>
                                        <span className="alt-duration">{alt.duration}</span>
                                    </button>
                                ))}
                                <button className="alt-add-custom" onClick={() => setIsCustom(true)}>
                                    <span className="alt-add-icon">+</span>
                                    Add Your Own Place
                                </button>
                            </div>

                            {/* Show live preview if a different alternative is selected */}
                            {formData.name !== activity.name && (
                                <div className="modal-preview-bar">
                                    <div className="preview-row">
                                        <span className="preview-label">Selected:</span>
                                        <span className="preview-value">{formData.name}</span>
                                    </div>
                                    <div className="preview-row">
                                        <span className="preview-label">Duration:</span>
                                        <span className="preview-value">{formData.duration}</span>
                                        {parseDurationMins(formData.duration) !== parseDurationMins(activity.duration) && (
                                            <span className="preview-cascade-note">
                                                ⏱ Subsequent events will shift{' '}
                                                {parseDurationMins(formData.duration) > parseDurationMins(activity.duration)
                                                    ? `+${parseDurationMins(formData.duration) - parseDurationMins(activity.duration)} min later`
                                                    : `${parseDurationMins(formData.duration) - parseDurationMins(activity.duration)} min earlier`
                                                }
                                            </span>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="modal-form-section">
                            <div className="modal-form-group">
                                <label>Place Name</label>
                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    placeholder="Enter place name..."
                                />
                            </div>
                            <div className="modal-form-row">
                                <div className="modal-form-group">
                                    <label>Start Time</label>
                                    <input
                                        type="text"
                                        value={formData.time}
                                        onChange={e => setFormData({ ...formData, time: e.target.value })}
                                        placeholder="e.g. 10:00 AM"
                                    />
                                </div>
                                <div className="modal-form-group">
                                    <label>Duration</label>
                                    <input
                                        type="text"
                                        value={formData.duration}
                                        onChange={e => setFormData({ ...formData, duration: e.target.value })}
                                        placeholder="e.g. 1.5 hrs"
                                    />
                                </div>
                            </div>
                            <div className="modal-form-group">
                                <label>Description</label>
                                <textarea
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    placeholder="What will you do here?"
                                    rows={3}
                                />
                            </div>

                            {/* Live cascade preview for custom form */}
                            {(() => {
                                const timeDelta = parseTimeMins(formData.time) - parseTimeMins(activity.time);
                                const durDelta = parseDurationMins(formData.duration) - parseDurationMins(activity.duration);
                                const total = timeDelta + durDelta;
                                if (total === 0) return null;
                                return (
                                    <div className="modal-preview-bar">
                                        <span className="preview-cascade-note" style={{ fontSize: '13px', padding: '4px 10px' }}>
                                            ⏱ Subsequent events will shift{' '}
                                            {total > 0 ? `+${total} min later` : `${total} min earlier`}
                                        </span>
                                    </div>
                                );
                            })()}

                            <button className="modal-back-btn" onClick={() => setIsCustom(false)}>
                                &larr; Back to suggestions
                            </button>
                        </div>
                    )}
                </div>

                <footer className="modal-footer">
                    <button className="modal-btn modal-btn--cancel" onClick={onClose}>Cancel</button>
                    <button
                        className="modal-btn modal-btn--save"
                        onClick={handleSave}
                        disabled={!isCustom && formData.name === activity.name}
                    >
                        {isCustom ? 'Save Changes' : 'Replace Activity'}
                    </button>
                </footer>
            </div>
        </div>
    );
}

// Re-export helpers so PlannerPage can use them
export { parseDurationMins, parseTimeMins, formatTimeMins };
