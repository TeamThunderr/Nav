import { useState, useEffect } from 'react';
import { api } from '../../services/api';

interface ChangePlanModalProps {
    city: string;
    onClose: () => void;
    onAddPlace: (placeName: string) => void;
}

export default function ChangePlanModal({ city, onClose, onAddPlace }: ChangePlanModalProps) {
    const [cityData, setCityData] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        async function fetchCityData() {
            try {
                const data = await api.getCityData(city) as any;
                setCityData(data);
            } catch (err) {
                console.error('Failed to fetch city data', err);
            } finally {
                setIsLoading(false);
            }
        }
        fetchCityData();
    }, [city]);

    return (
        <div className="modal-overlay">
            <div className="modal-content change-plan-modal">
                <div className="modal-header">
                    <h2>Available Places in {city}</h2>
                    <button className="close-btn" onClick={onClose}>×</button>
                </div>
                <div className="modal-body">
                    {isLoading ? (
                        <div className="loader">Loading attractions...</div>
                    ) : (
                        <div className="attractions-grid">
                            {cityData?.top_attractions?.map((name: string) => (
                                <div key={name} className="attraction-card">
                                    <div className="attraction-info">
                                        <h4>{name}</h4>
                                        <p>{cityData.type}</p>
                                    </div>
                                    <button className="add-btn" onClick={() => onAddPlace(name)}>
                                        Add to Plan
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
