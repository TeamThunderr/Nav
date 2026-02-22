import type { TransportMode } from '../../data/mockItinerary';

interface Props {
    mode: TransportMode;
    travelMins?: number;
}

const MODE_META: Record<TransportMode, { icon: string; label: string; color: string }> = {
    walk: { icon: '🚶', label: 'Walk', color: '#34d399' },
    auto: { icon: '🛺', label: 'Auto', color: '#fbbf24' },
    bus: { icon: '🚌', label: 'Bus', color: '#60a5fa' },
    taxi: { icon: '🚕', label: 'Taxi', color: '#a78bfa' },
    car: { icon: '🚗', label: 'Car', color: '#f472b6' },
};

export default function TransportConnector({ mode, travelMins }: Props) {
    const meta = MODE_META[mode];
    return (
        <div className="transport-connector">
            <div className="tc-line" />
            <div className="tc-pill" style={{ borderColor: meta.color + '55', color: meta.color }}>
                <span className="tc-icon">{meta.icon}</span>
                <span className="tc-label">{meta.label}</span>
                {travelMins !== undefined && travelMins > 0 && (
                    <span className="tc-mins">· {travelMins} min</span>
                )}
            </div>
            <div className="tc-line" />
        </div>
    );
}
