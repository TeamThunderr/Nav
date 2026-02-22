import { useState, useEffect } from 'react';

interface Props {
    currentMins: number;
    isVirtual: boolean;
    onToggleVirtual: (val: boolean) => void;
    onSetTime: (mins: number) => void;
    onSync: () => void;
}

function minutesToTime(totalMins: number): string {
    const clamped = Math.max(0, Math.min(totalMins, 23 * 60 + 59));
    const h24 = Math.floor(clamped / 60);
    const m = clamped % 60;
    const ampm = h24 < 12 ? 'AM' : 'PM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

export default function DemoControl({ currentMins, isVirtual, onToggleVirtual, onSetTime, onSync }: Props) {
    const [inputValue, setInputValue] = useState(minutesToTime(currentMins));

    useEffect(() => {
        if (!isVirtual) {
            setInputValue(minutesToTime(currentMins));
        }
    }, [currentMins, isVirtual]);

    const handleJump = (delta: number) => {
        if (!isVirtual) onToggleVirtual(true);
        onSetTime(currentMins + delta);
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setInputValue(e.target.value);
    };

    const handleInputBlur = () => {
        // Simple parser for HH:MM AM/PM
        const match = inputValue.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
        if (match) {
            let h = parseInt(match[1]);
            const m = parseInt(match[2]);
            const ampm = match[3].toUpperCase();
            if (ampm === 'PM' && h < 12) h += 12;
            if (ampm === 'AM' && h === 12) h = 0;
            const newMins = h * 60 + m;
            if (!isVirtual) onToggleVirtual(true);
            onSetTime(newMins);
        } else {
            setInputValue(minutesToTime(currentMins));
        }
    };

    return (
        <div className="dc-wrap">
            <div className="dc-header">
                <span className="dc-icon">⏱</span>
                <span className="dc-label">Demo Simulation Clock</span>
                <div className={`dc-status-pill ${isVirtual ? 'virtual' : 'live'}`}>
                    {isVirtual ? 'VIRTUAL' : 'LIVE'}
                </div>
            </div>

            <div className="dc-body">
                <input
                    className="dc-time-input"
                    value={inputValue}
                    onChange={handleInputChange}
                    onBlur={handleInputBlur}
                    onKeyDown={(e) => e.key === 'Enter' && handleInputBlur()}
                />

                <div className="dc-actions">
                    <button className="dc-jump-btn" onClick={() => handleJump(-60)}>-1h</button>
                    <button className="dc-jump-btn" onClick={() => handleJump(60)}>+1h</button>
                    <button
                        className="dc-sync-btn"
                        onClick={onSync}
                        title="Reconcile with itinerary"
                    >
                        Sync
                    </button>
                    <button
                        className={`dc-mode-btn ${!isVirtual ? 'active' : ''}`}
                        onClick={() => onToggleVirtual(false)}
                    >
                        Live
                    </button>
                </div>
                {isVirtual && (
                    <div className="dc-hint">
                        Un-synced from real device time.
                    </div>
                )}
            </div>
        </div>
    );
}
