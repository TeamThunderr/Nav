import { motion } from 'framer-motion';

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
    cultural: '🏛️',
    nature: '🌿',
    shopping: '🛍️',
};

export { CATEGORY_ICONS };

export default function DayTabs({ days, active, onChange, lockedDays }: Props) {
    return (
        <div className="icp-day-tabs">
            {days.map((day, i) => {
                const isActive = active === i;
                return (
                    <motion.button
                        key={i}
                        className={`icp-day-tab${isActive ? ' icp-day-tab--active' : ''}`}
                        onClick={() => onChange(i)}
                        whileTap={{ scale: 0.95 }}
                    >
                        {isActive && (
                            <motion.span
                                className="icp-day-tab-bg"
                                layoutId="active-day-bg"
                                transition={{ type: 'spring', stiffness: 400, damping: 36 }}
                            />
                        )}
                        <span className="icp-day-tab-label">{day.label}</span>
                        <span className="icp-day-tab-date">{day.date}</span>
                    </motion.button>
                );
            })}
        </div>
    );
}

