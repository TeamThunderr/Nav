import type { Activity } from '../../data/mockItinerary';

// Category colours (matches map pins)
const CAT_COLOR: Record<string, string> = {
    attraction: '#00a8e6',
    food: '#22c472',
    transit: '#d97706',
    hotel: '#9d3ebe',
};

const CAT_LABEL: Record<string, string> = {
    attraction: 'Attraction',
    food: 'Food & Drink',
    transit: 'Transit',
    hotel: 'Accommodation',
};

// Generate a consistent image for each place using Picsum (seeded by name)
function placeImage(name: string, w = 600, h = 320) {
    const seed = encodeURIComponent(name.toLowerCase().replace(/\s+/g, '-'));
    return `https://picsum.photos/seed/${seed}/${w}/${h}`;
}

interface Props {
    activity: Activity;
    onClose: () => void;
    index?: number;
}

export default function PlacePopup({ activity, onClose, index }: Props) {
    const color = CAT_COLOR[activity.category] ?? '#00c9ff';
    const num = index !== undefined ? index : (parseInt(activity.id.replace(/[^\d]/g, '')) % 10) || 10;

    return (
        <>
            {/* Backdrop (click-outside-to-close) */}
            <div className="popup-backdrop" onClick={onClose} />

            {/* Card */}
            <div className="place-popup">

                {/* Image */}
                <div className="popup-img-wrap">
                    <img
                        src={placeImage(activity.name)}
                        alt={activity.name}
                        className="popup-img"
                        onError={e => {
                            // Fallback gradient if image fails
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                    />
                    {/* Number badge */}
                    <div
                        className="popup-num"
                        style={{ background: color }}
                    >
                        {num}
                    </div>
                    {/* Close btn */}
                    <button className="popup-close" onClick={onClose}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" />
                        </svg>
                    </button>
                </div>

                {/* Body */}
                <div className="popup-body">
                    <div className="popup-meta">
                        <span className="popup-time">{activity.time}</span>
                        {activity.duration && (
                            <span className="popup-duration">{activity.duration}</span>
                        )}
                        <span className="popup-cat" style={{ color }}>
                            {CAT_LABEL[activity.category]}
                        </span>
                    </div>
                    <h3 className="popup-name">{activity.name}</h3>
                    <p className="popup-desc">{activity.description}</p>

                    <div
                        className="popup-bar"
                        style={{ background: color }}
                    />
                </div>
            </div>
        </>
    );
}
