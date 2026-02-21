interface Props {
    days: { label: string; date: string }[];
    active: number;
    onChange: (i: number) => void;
}

const CATEGORY_ICONS: Record<string, string> = {
    attraction: '🗺️',
    food: '🍽️',
    transit: '🚌',
    hotel: '🏨',
};

export { CATEGORY_ICONS };

export default function DayTabs({ days, active, onChange }: Props) {
    return (
        <div className="day-tabs">
            {days.map((day, i) => (
                <button
                    key={i}
                    className={`day-tab${active === i ? ' day-tab--active' : ''}`}
                    onClick={() => onChange(i)}
                >
                    <span className="day-tab-label">{day.label}</span>
                    <span className="day-tab-date">{day.date}</span>
                </button>
            ))}
        </div>
    );
}
