interface Props {
    days: { label: string; date: string }[];
    active: number;
    onChange: (i: number) => void;
    /** 0-based indices of days that are locked (future days not yet reached) */
    lockedDays?: Set<number>;
}

const CATEGORY_ICONS: Record<string, string> = {
    attraction: '🗺️',
    food: '🍽️',
    transit: '🚌',
    hotel: '🏨',
};

export { CATEGORY_ICONS };

export default function DayTabs({ days, active, onChange, lockedDays }: Props) {
    return (
        <div className="day-tabs">
            {days.map((day, i) => {
                const isLocked = lockedDays?.has(i) ?? false;
                return (
                    <button
                        key={i}
                        className={`day-tab${active === i ? ' day-tab--active' : ''}${isLocked ? ' day-tab--preview' : ''}`}
                        onClick={() => onChange(i)}
                        title={isLocked ? 'Viewing as preview - complete current day to go live' : undefined}
                    >
                        <span className="day-tab-label">{day.label}</span>
                        <span className="day-tab-date">
                            {isLocked ? '🔒 Preview' : day.date}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

