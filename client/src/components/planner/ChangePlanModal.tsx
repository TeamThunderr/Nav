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
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content icp-modal" onClick={e => e.stopPropagation()}>
                <div className="icp-modal-header">
                    <h2>Available Places in {city}</h2>
                    <button className="icp-modal-close" onClick={onClose}>×</button>
                </div>
                <div className="icp-modal-body">
                    {isLoading ? (
                        <div style={{ padding: '40px', textAlign: 'center', color: 'rgba(255,255,255,0.4)' }}>
                            <div style={{ width: 32, height: 32, borderRadius: '50%', border: '2px solid rgba(255,255,255,0.1)', borderTopColor: '#00c9ff', animation: 'spin 1s linear infinite', margin: '0 auto 12px' }} />
                            Loading attractions...
                        </div>
                    ) : (
                        <div className="icp-attraction-grid">
                            {cityData?.top_attractions?.map((name: string) => (
                                <div key={name} className="icp-attraction-card">
                                    <div>
                                        <div className="icp-attraction-name">{name}</div>
                                        <div className="icp-attraction-type">{cityData.type || 'Attraction'}</div>
                                    </div>
                                    <button className="icp-add-btn" onClick={() => onAddPlace(name)}>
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
