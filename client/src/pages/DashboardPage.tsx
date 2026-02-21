import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import TravelLoader from '../components/TravelLoader';

interface Trip {
    id: string;
    destination: string;
    dates: string;
    resilienceScore: number;
    lastUpdated: string;
    imageUrl: string;
}

const MOCK_TRIPS: Trip[] = [
    {
        id: 'trip_1',
        destination: 'Chennai, India',
        dates: 'Mar 12 - Mar 15, 2026',
        resilienceScore: 88,
        lastUpdated: '2 hours ago',
        imageUrl: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?auto=format&fit=crop&w=800&q=80',
    },
    {
        id: 'trip_2',
        destination: 'Tokyo, Japan',
        dates: 'Apr 05 - Apr 12, 2026',
        resilienceScore: 94,
        lastUpdated: '1 day ago',
        imageUrl: 'https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=800&q=80',
    },
];

export default function DashboardPage() {
    const navigate = useNavigate();
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // Simulate loading trips from a backend
        const timer = setTimeout(() => setIsLoading(false), 1500);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="db-root">
            <header className="db-header">
                <div className="db-header-left">
                    <button className="db-back" onClick={() => navigate('/')}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M19 12H5M12 5l-7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </button>
                    <div>
                        <h1 className="db-title">My Trips</h1>
                        <p className="db-subtitle">Monitor and manage your active itineraries</p>
                    </div>
                </div>
            </header>

            <main className="db-content">
                <div className="db-grid">
                    {MOCK_TRIPS.map((trip) => (
                        <div key={trip.id} className="trip-card" onClick={() => navigate('/simulation')}>
                            <div className="trip-image-wrap">
                                <img src={trip.imageUrl} alt={trip.destination} className="trip-image" />
                                <div className="trip-overlay">
                                    <div className="trip-badge">ACTIVE</div>
                                </div>
                            </div>

                            <div className="trip-info">
                                <div className="trip-main">
                                    <h3 className="trip-dest">{trip.destination}</h3>
                                    <p className="trip-dates">{trip.dates}</p>
                                </div>

                                <div className="trip-stats">
                                    <div className="trip-score">
                                        <div className="score-ring">
                                            <svg width="36" height="36" viewBox="0 0 36 36">
                                                <circle cx="18" cy="18" r="16" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="3" />
                                                <circle cx="18" cy="18" r="16" fill="none" stroke="#22D3EE" strokeWidth="3"
                                                    strokeDasharray={`${(trip.resilienceScore / 100) * 100} 100`}
                                                    strokeLinecap="round"
                                                    transform="rotate(-90 18 18)"
                                                />
                                            </svg>
                                            <span className="score-val">{trip.resilienceScore}</span>
                                        </div>
                                        <div className="score-info">
                                            <span className="score-label">Resilience</span>
                                            <span className="score-status">Healthy</span>
                                        </div>
                                    </div>

                                    <div className="trip-updated">
                                        <span className="update-label">Last Updated</span>
                                        <span className="update-time">{trip.lastUpdated}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))}

                    <div className="trip-card trip-card--add" onClick={() => navigate('/')}>
                        <div className="add-content">
                            <div className="add-icon">
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M12 5v14M5 12h14" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </div>
                            <p className="add-label">Plan New Trip</p>
                        </div>
                    </div>
                </div>
            </main>

            <TravelLoader isVisible={isLoading} message="Synchronizing your global itineraries" />
        </div>
    );
}
