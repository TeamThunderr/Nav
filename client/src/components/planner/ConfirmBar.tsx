import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface CostEstimation {
    transport_to_destination?: string;
    stay_total?: string;
    food_estimate?: string;
    local_transport?: string;
    entry_fees?: string;
    buffer?: string;
    estimated_total?: string;
}

interface Props {
    cityName: string;
    totalDays: number;
    totalActivities: number;
    costData: {
        total: number;
        stay: number;
        food: number;
        transport: number;
        tickets: number;
        raw?: CostEstimation | null;
    };
    onConfirm: () => void;
}

export default function ConfirmBar({ costData, onConfirm }: Props) {
    const [isConfirming, setIsConfirming] = useState(false);
    const [showBreakdown, setShowBreakdown] = useState(false);

    const handleConfirm = async () => {
        setIsConfirming(true);
        await new Promise(r => setTimeout(r, 800));
        onConfirm();
        setIsConfirming(false);
    };

    const formatCurrency = (val: number) =>
        '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(val);

    // Prefer raw strings from AI cost_estimation
    const raw = costData.raw;
    const stayLabel = raw?.stay_total || formatCurrency(costData.stay);
    const transportLabel = raw?.local_transport || formatCurrency(costData.transport);
    const foodLabel = raw?.food_estimate || formatCurrency(costData.food);
    const ticketsLabel = raw?.entry_fees || formatCurrency(costData.tickets);
    const totalLabel = raw?.estimated_total || formatCurrency(costData.total);

    return (
        <motion.div
            className="icp-control-bar"
            initial={{ opacity: 0, y: 100 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8, duration: 0.6, type: 'spring', stiffness: 200, damping: 25 }}
        >
            {/* Left: Metadata / Parameters (Visual only here, edited in header) */}
            <div className="icp-control-inputs">
                <div className="icp-control-group">
                    <span className="icp-control-label">ESTIMATED STAY</span>
                    <span style={{ fontSize: '13px', fontWeight: 600 }}>{stayLabel}</span>
                </div>
                <div className="icp-divider" style={{ background: 'rgba(255,255,255,0.08)' }} />
                <div className="icp-control-group">
                    <span className="icp-control-label">LOCAL TRANSPORT</span>
                    <span style={{ fontSize: '13px', fontWeight: 600 }}>{transportLabel}</span>
                </div>
            </div>

            {/* Right: Cost & Action */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
                <div className="icp-cost-summary" onClick={() => setShowBreakdown(!showBreakdown)}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'flex-end' }}>
                        <span className="icp-control-label" style={{ color: showBreakdown ? 'var(--accent)' : undefined }}>
                            {showBreakdown ? 'CLOSE BREAKDOWN' : 'VIEW BREAKDOWN'}
                        </span>
                        <svg
                            width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"
                            style={{ transform: showBreakdown ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
                        >
                            <path d="M6 9l6 6 6-6" />
                        </svg>
                    </div>
                    <div className="icp-cost-total">
                        {totalLabel}
                        <span style={{ fontSize: '12px', fontWeight: 500, opacity: 0.4, marginLeft: '6px' }}>EST. TOTAL</span>
                    </div>

                    <AnimatePresence>
                        {showBreakdown && (
                            <motion.div
                                className="icp-cost-breakdown"
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                            >
                                <div className="icp-cost-item"><span>Stay</span> <span>{stayLabel}</span></div>
                                <div className="icp-cost-item"><span>Food & Dining</span> <span>{foodLabel}</span></div>
                                <div className="icp-cost-item"><span>Local Transport</span> <span>{transportLabel}</span></div>
                                <div className="icp-cost-item"><span>Entry Tickets</span> <span>{ticketsLabel}</span></div>
                                {raw?.buffer && <div className="icp-cost-item"><span>Buffer</span> <span>{raw.buffer}</span></div>}
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                <motion.button
                    className="icp-confirm-btn"
                    onClick={handleConfirm}
                    disabled={isConfirming}
                    whileHover={{ scale: 1.05, boxShadow: '0 0 30px rgba(0, 201, 255, 0.4)' }}
                    whileTap={{ scale: 0.95 }}
                    style={{
                        background: 'linear-gradient(135deg, #00c9ff 0%, #0072ff 100%)',
                        color: 'white', border: 'none', borderRadius: '16px',
                        padding: '16px 40px', fontSize: '15px', fontWeight: 800,
                        cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px',
                        boxShadow: '0 8px 32px rgba(0,201,255,0.2)'
                    }}
                >
                    {isConfirming ? 'Securing Plan...' : 'Confirm Itinerary'}
                    {!isConfirming && (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                            <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    )}
                </motion.button>
            </div>
        </motion.div>
    );
}
