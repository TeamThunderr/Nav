import { useState } from 'react';
import { motion, AnimatePresence, Variants } from 'framer-motion';
import type { Activity } from '../../data/mockItinerary';
import { CATEGORY_ICONS } from './DayTabs';

interface Props {
    activities: Activity[];
    hoveredId: string | null;
    onHover: (id: string | null) => void;
    onEdit: (activity: Activity) => void;
    mode?: 'planning' | 'explore';
}

const CAT_COLOR: Record<string, string> = {
    attraction: '#00c9ff',
    food: '#34d399',
    transit: '#fbbf24',
    hotel: '#f472b6',
    cultural: '#a78bfa',
    nature: '#4ade80',
    shopping: '#fb923c',
};

const container: Variants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.08 } },
};
const cardVariant: Variants = {
    hidden: { opacity: 0, y: 30 },
    show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] } },
};

export default function ItineraryTimeline({ activities, hoveredId, onHover, onEdit, mode = 'planning' }: Props) {
    const [expandedId, setExpandedId] = useState<string | null>(null);

    if (!activities.length) {
        return (
            <div className="itl-empty" style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                gap: 12, padding: '60px 40px', textAlign: 'center'
            }}>
                <span style={{ fontSize: 36 }}>🤖</span>
                <div style={{ color: 'rgba(255,255,255,0.7)', fontWeight: 700, fontSize: 15 }}>
                    No activities generated for this day
                </div>
                <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 13, maxWidth: 320, lineHeight: 1.6 }}>
                    The AI may have truncated its response. Click&nbsp;
                    <strong style={{ color: '#00c9ff' }}>Refresh&nbsp;AI&nbsp;Plan</strong>&nbsp;
                    in the top bar to regenerate the full itinerary.
                </div>
            </div>
        );
    }

    const isExplore = mode === 'explore';

    return (
        <motion.div
            className={`itl-list ${isExplore ? 'itl-list--compact' : ''}`}
            variants={container}
            initial="hidden"
            animate="show"
        >
            {activities.map((act, i) => {
                const color = CAT_COLOR[act.category] ?? '#00c9ff';
                const isActive = hoveredId === act.id;
                const isExpanded = expandedId === act.id;
                const isLast = i === activities.length - 1;

                return (
                    <motion.div
                        key={act.id}
                        variants={cardVariant}
                        className={`itl-item ${isActive ? ' itl-item--active' : ''} ${isExplore ? 'itl-card--compact' : ''} ${isExpanded ? 'itl-item--expanded' : ''}`}
                        onMouseEnter={() => !isExplore && onHover(act.id)}
                        onMouseLeave={() => !isExplore && onHover(null)}
                        onClick={() => !isExplore && setExpandedId(isExpanded ? null : act.id)}
                        style={{ '--cat-color': color, cursor: isExplore ? 'default' : 'pointer' } as any}
                    >
                        {/* Step indicator column - Hidden in explore mode */}
                        {!isExplore && (
                            <div className="itl-step">
                                <motion.div
                                    className="itl-num"
                                    style={{ background: color, boxShadow: isActive ? `0 0 12px ${color}88` : undefined }}
                                    animate={isActive || isExpanded ? { scale: 1.15 } : { scale: 1 }}
                                >
                                    {i + 1}
                                </motion.div>
                                {!isLast && <div className="itl-connector" style={{ opacity: isExpanded ? 0.3 : 1 }} />}
                            </div>
                        )}

                        {/* Card Content */}
                        <div className="itl-card" style={{ padding: isExplore ? '12px' : '24px 32px' }}>
                            <div className="itl-card-top">
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                    <span className="itl-time" style={{ fontSize: isExplore ? '11px' : '14px', fontWeight: 800 }}>{act.time}</span>
                                    {!isExplore && <div className="icp-divider" style={{ height: '12px', background: 'rgba(255,255,255,0.1)' }} />}
                                    <span style={{ fontSize: isExplore ? '14px' : '18px' }}>{CATEGORY_ICONS[act.category]}</span>
                                </div>
                                {!isExplore && (
                                    <button className="itl-edit" onClick={e => { e.stopPropagation(); onEdit(act); }}>
                                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                            <path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z" />
                                        </svg>
                                    </button>
                                )}
                            </div>

                            <div className="itl-name" style={{
                                fontSize: isExplore ? '14px' : '22px',
                                fontWeight: 800,
                                marginTop: '4px',
                                letterSpacing: '-0.02em',
                                color: isActive || isExpanded ? 'white' : 'rgba(255,255,255,0.9)'
                            }}>
                                {act.name}
                            </div>

                            {!isExpanded && <div className="itl-desc" style={{ marginTop: '8px', opacity: 0.6, fontSize: '14px', lineHeight: 1.5 }}>{act.description}</div>}

                            {/* Human-Centric Metadata - Simplified */}
                            {!isExplore && !isExpanded && (
                                <div style={{ display: 'flex', gap: '16px', marginTop: '16px' }}>
                                    <span style={{ fontSize: '11px', fontWeight: 700, opacity: 0.4, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                        ⏱ {act.duration} exploration
                                    </span>
                                    <span style={{ fontSize: '11px', fontWeight: 700, color: color, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                        {act.category.replace('_', ' ')}
                                    </span>
                                </div>
                            )}

                            {/* EXPANDED GUIDE VIEW */}
                            <AnimatePresence>
                                {isExpanded && (
                                    <motion.div
                                        className="itl-guide"
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: 'auto' }}
                                        exit={{ opacity: 0, height: 0 }}
                                    >
                                        <div className="itl-guide-section">
                                            <span className="itl-guide-label">The Story</span>
                                            <p className="itl-guide-text">
                                                {act.name} isn't just a stop; it's a chapter of local heritage. Historically, this site served as the primary gathering point for artisans. As you walk through the corridors, notice the intricate woodwork which remains virtually untouched since the early 19th century.
                                            </p>
                                        </div>

                                        <div className="itl-guide-grid">
                                            <div className="itl-guide-section">
                                                <span className="itl-guide-label">Why This Stop Now?</span>
                                                <p className="itl-guide-text" style={{ fontSize: '13px' }}>
                                                    We've placed this in the {act.time.includes('AM') ? 'morning' : 'afternoon'} to catch the softest light for photography and avoid the typical midday rush, ensuring a calm, premium experience.
                                                </p>
                                            </div>
                                            <div className="itl-guide-section">
                                                <span className="itl-guide-label">Insider Tips</span>
                                                <ul className="itl-guide-text" style={{ fontSize: '13px', paddingLeft: '16px' }}>
                                                    <li>Look for the hidden courtyard on the left.</li>
                                                    <li>The local spice tea here is legendary.</li>
                                                    <li>Best photo spot is by the stone archway.</li>
                                                </ul>
                                            </div>
                                        </div>

                                        <div className="itl-guide-section" style={{ borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '16px', marginBottom: 0 }}>
                                            <span className="itl-guide-label">Next Stop: Perspective</span>
                                            <p className="itl-guide-text" style={{ fontSize: '13px' }}>
                                                It's a gentle 12-minute stroll to your next location. We recommend taking the bypass through the botanical trail—it's much quieter and offers stunning valley views.
                                            </p>
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </motion.div>
                );
            })}
        </motion.div>
    );
}
