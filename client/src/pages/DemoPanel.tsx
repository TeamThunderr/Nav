import { useNavigate } from 'react-router-dom';

const DEMO_LINKS = [
    { label: 'Landing Page', path: '/', icon: '🏠', desc: 'Home & trip search' },
    { label: 'Itinerary Planner', path: '/itinerary', icon: '🗺️', desc: 'Day-by-day activity timeline' },
    { label: 'Live Simulation', path: '/simulation', icon: '⚡', desc: 'Real-time disruption view' },
    { label: 'My Trips', path: '/dashboard', icon: '📋', desc: 'Saved trips & resilience scores' },
    { label: 'Profile', path: '/profile', icon: '👤', desc: 'Identity & travel preferences' },
];

export default function DemoPanel() {
    const navigate = useNavigate();

    return (
        <div className="demo-panel-root">
            <div className="demo-panel-card">
                <header className="demo-panel-header">
                    <div className="demo-panel-logo">🌐</div>
                    <h1>TRAVAULT</h1>
                    <p>Judge / Demo Control Panel</p>
                </header>

                <div className="demo-panel-grid">
                    {DEMO_LINKS.map(link => (
                        <button
                            key={link.path}
                            className="demo-nav-btn"
                            onClick={() => navigate(link.path)}
                        >
                            <span className="demo-nav-icon">{link.icon}</span>
                            <div className="demo-nav-info">
                                <span className="demo-nav-label">{link.label}</span>
                                <span className="demo-nav-desc">{link.desc}</span>
                            </div>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M5 12h14M12 5l7 7-7 7" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </button>
                    ))}
                </div>

                <footer className="demo-panel-footer">
                    <span>Built for NXTGen Hackathon</span>
                </footer>
            </div>
        </div>
    );
}
