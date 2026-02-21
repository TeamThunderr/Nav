// ResilienceGauge — A flexible gauge that can show resilience or simple completion progress
interface Props {
    score: number;        // 0-100 (determines secondary colors)
    maxScore?: number;
    recovering?: boolean; // true while score is rebounding
    displayValue?: string | number; // Center large text
    subtitle?: string;              // Text below center number
    hideRing?: boolean;             // Hide the circular gauge ring
    hideTitle?: boolean;            // Hide the "Resilience Score" bottom text
}

const R = 72;
const CX = 96;
const CY = 96;
const CIRCUMFERENCE = 2 * Math.PI * R;

function scoreColor(s: number) {
    if (s >= 80) return '#22D3EE'; // cyan — healthy
    if (s >= 60) return '#FBBF24'; // amber — warning
    return '#F87171';              // red — critical
}

export default function ResilienceGauge({
    score,
    maxScore = 100,
    recovering = false,
    displayValue,
    subtitle,
    hideRing = false,
    hideTitle = false
}: Props) {
    const pct = Math.max(0, Math.min(score / maxScore, 1));
    const dash = CIRCUMFERENCE * pct;
    const gap = CIRCUMFERENCE - dash;
    const color = scoreColor(score);

    const finalDisplayValue = displayValue !== undefined ? displayValue : score;
    const finalSubtitle = subtitle !== undefined ? subtitle : (score >= 80 ? 'Resilient' : 'At Risk');

    return (
        <div className={`rg-wrap ${recovering ? 'rg-wrap--recovering' : ''}`}>
            <svg width="192" height="192" viewBox="0 0 192 192" className="rg-svg">
                {!hideRing && (
                    <>
                        {/* Background ring */}
                        <circle
                            cx={CX} cy={CY} r={R}
                            fill="none"
                            stroke="rgba(255,255,255,0.06)"
                            strokeWidth="10"
                        />

                        {/* Progress ring */}
                        <circle
                            cx={CX} cy={CY} r={R}
                            fill="none"
                            stroke={color}
                            strokeWidth="10"
                            strokeLinecap="round"
                            strokeDasharray={`${dash} ${gap}`}
                            strokeDashoffset={CIRCUMFERENCE / 4}
                            style={{
                                transition: 'stroke-dasharray 1.2s cubic-bezier(0.4,0,0.2,1), stroke 0.8s ease',
                                filter: `drop-shadow(0 0 8px ${color})`,
                            }}
                        />

                        {/* Outer glow pulse ring */}
                        <circle
                            cx={CX} cy={CY} r={R}
                            fill="none"
                            stroke={color}
                            strokeWidth="2"
                            opacity="0.35"
                            className="rg-pulse-ring"
                        />
                    </>
                )}

                {/* Main Number - Vertically centered */}
                <text
                    x={CX} y={CY}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill={color}
                    fontSize={hideRing ? "56" : "48"}
                    fontWeight="800"
                    fontFamily="Inter, sans-serif"
                    style={{ transition: 'fill 0.8s ease' }}
                >
                    {finalDisplayValue}
                </text>
            </svg>

            {/* Sub-label moved BELOW the wheel */}
            {finalSubtitle && (
                <div className="rg-subtitle">
                    {finalSubtitle.toUpperCase()}
                </div>
            )}

            {!hideTitle && <p className="rg-title">Resilience Score</p>}
        </div>
    );
}
