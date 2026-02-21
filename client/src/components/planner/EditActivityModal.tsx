import { useState } from 'react';
import type { Activity } from '../../data/mockItinerary';
import { ALTERNATIVE_PLACES } from '../../data/mockItinerary';

interface Props {
    activity: Activity;
    cityName: string;
    onSave: (updated: Activity) => void;
    onClose: () => void;
}

export default function EditActivityModal({ activity, cityName, onSave, onClose }: Props) {
    const [isCustom, setIsCustom] = useState(false);
    const [formData, setFormData] = useState<Activity>({ ...activity });

    const alternatives = ALTERNATIVE_PLACES[cityName] || [];

    const handleSelectAlternative = (alt: Omit<Activity, 'id' | 'time'>) => {
        setFormData({
            ...formData,
            name: alt.name,
            category: alt.category,
            description: alt.description,
            coords: alt.coords,
            duration: alt.duration
        });
    };

    return (
        <div className="modal-backdrop">
            <div className="modal-card">
                <header className="modal-header">
                    <h2 className="modal-title">Edit Activity</h2>
                    <button className="modal-close" onClick={onClose}>&times;</button>
                </header>

                <div className="modal-body">
                    {!isCustom ? (
                        <div className="modal-select-section">
                            <p className="modal-section-label">Choose an alternative place:</p>
                            <div className="alt-list">
                                {alternatives.map((alt, i) => (
                                    <button
                                        key={i}
                                        className={`alt-item ${formData.name === alt.name ? 'alt-item--active' : ''}`}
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
                                    <label>Time</label>
                                    <input
                                        type="text"
                                        value={formData.time}
                                        onChange={e => setFormData({ ...formData, time: e.target.value })}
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
                            <button className="modal-back-btn" onClick={() => setIsCustom(false)}>
                                &larr; Back to suggestions
                            </button>
                        </div>
                    )}
                </div>

                <footer className="modal-footer">
                    <button className="modal-btn modal-btn--cancel" onClick={onClose}>Cancel</button>
                    <button className="modal-btn modal-btn--save" onClick={() => onSave(formData)}>
                        Save Changes
                    </button>
                </footer>
            </div>
        </div>
    );
}
