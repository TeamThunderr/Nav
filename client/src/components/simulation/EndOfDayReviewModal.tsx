import { useState } from 'react';
import type { Day } from '../../data/mockItinerary';
import type { EndOfDayReview } from '../../data/tripControl.types';

interface Props {
    dayIndex: number;
    dayLabel: string;
    nextDay: Day | null;
    onSubmit: (review: EndOfDayReview) => void;
    onClose: () => void;
}

const STAR_LABELS = ['', 'Terrible', 'Below Average', 'Okay', 'Great', 'Amazing!'];

export default function EndOfDayReviewModal({ dayIndex, dayLabel, nextDay, onSubmit, onClose }: Props) {
    const [rating, setRating] = useState(0);
    const [hovered, setHovered] = useState(0);
    const [notes, setNotes] = useState('');
    const [changeRequested, setChangeRequested] = useState(false);

    const handleSubmit = () => {
        if (rating === 0) return;
        const review: EndOfDayReview = {
            dayIndex,
            dayLabel,
            rating,
            notes,
            changeRequested,
            submittedAt: new Date().toISOString(),
        };

        // Persist to sessionStorage
        try {
            const existing = JSON.parse(sessionStorage.getItem('travault_reviews') || '[]') as EndOfDayReview[];
            const updated = [...existing.filter(r => r.dayIndex !== dayIndex), review];
            sessionStorage.setItem('travault_reviews', JSON.stringify(updated));
        } catch { /* ignore */ }

        onSubmit(review);
    };

    const displayStar = hovered || rating;

    return (
        <div className="eod-backdrop">
            <div className="eod-card">

                {/* Header */}
                <div className="eod-header">
                    <div className="eod-badge">🌙 End of {dayLabel}</div>
                    <h2 className="eod-title">How was your day?</h2>
                    <p className="eod-subtitle">Your experience helps fine‑tune future plans.</p>
                </div>

                {/* Stars */}
                <div className="eod-stars">
                    {[1, 2, 3, 4, 5].map(n => (
                        <button
                            key={n}
                            className={`eod-star ${n <= displayStar ? 'eod-star--on' : ''}`}
                            onClick={() => setRating(n)}
                            onMouseEnter={() => setHovered(n)}
                            onMouseLeave={() => setHovered(0)}
                        >
                            ★
                        </button>
                    ))}
                </div>
                {displayStar > 0 && (
                    <p className="eod-star-label">{STAR_LABELS[displayStar]}</p>
                )}

                {/* Notes */}
                <textarea
                    className="eod-notes"
                    placeholder="Anything to note about today? (optional)"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    rows={3}
                />

                {/* Next day preview */}
                {nextDay && (
                    <div className="eod-next-day">
                        <p className="eod-next-label">📅 Tomorrow — {nextDay.label} · {nextDay.date}</p>
                        <div className="eod-next-list">
                            {nextDay.activities.slice(0, 4).map(act => (
                                <div key={act.id} className="eod-next-item">
                                    <span className="eod-next-time">{act.time}</span>
                                    <span className="eod-next-name">{act.name}</span>
                                </div>
                            ))}
                            {nextDay.activities.length > 4 && (
                                <p className="eod-next-more">+{nextDay.activities.length - 4} more stops</p>
                            )}
                        </div>

                        <label className="eod-change-row">
                            <input
                                type="checkbox"
                                checked={changeRequested}
                                onChange={e => setChangeRequested(e.target.checked)}
                                className="eod-change-check"
                            />
                            <span>I'd like to adjust tomorrow's plan</span>
                        </label>
                    </div>
                )}

                {/* Actions */}
                <div className="eod-actions">
                    <button
                        className={`eod-submit-btn ${rating === 0 ? 'eod-submit-btn--disabled' : ''}`}
                        onClick={handleSubmit}
                        disabled={rating === 0}
                    >
                        {nextDay ? 'Save & Preview Tomorrow' : 'Wrap Up Trip 🎉'}
                    </button>
                    <button className="eod-skip-btn" onClick={onClose}>
                        Skip for now
                    </button>
                </div>

            </div>
        </div>
    );
}
