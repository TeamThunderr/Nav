import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import TravelLoader from '../TravelLoader';

interface Props {
    cityName: string;
    totalDays: number;
    totalActivities: number;
    onConfirm: () => void;
}

export default function ConfirmBar({ cityName, totalDays, totalActivities, onConfirm }: Props) {
    const navigate = useNavigate();
    const [isConfirming, setIsConfirming] = useState(false);

    const handleConfirm = async () => {
        setIsConfirming(true);
        sessionStorage.setItem('confirmed', 'true');
        onConfirm();

        // Reveal the premium travel loader before simulation
        await new Promise(r => setTimeout(r, 1800));
        setIsConfirming(false);
        navigate('/simulation');
    };

    return (
        <div className="confirm-bar">
            <div className="confirm-bar-info">
                <span className="confirm-city">{cityName}</span>
                <span className="confirm-meta">{totalDays} days · {totalActivities} activities</span>
            </div>

            <div className="confirm-bar-actions">
                <div className="realtime-badge">
                    <span className="realtime-dot" />
                    Real-time engine will activate on confirm
                </div>
                <button className="confirm-btn" onClick={handleConfirm}>
                    Confirm Trip
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                </button>
            </div>

            <TravelLoader isVisible={isConfirming} message="Synchronizing with local conditions..." />
        </div>
    );
}
