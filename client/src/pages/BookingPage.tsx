import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import VisitMap from '../components/VisitMap';

const FLIGHTS = [
    { id: 'f1', airline: 'Air India', from: 'BLR', to: 'MAA', depart: '06:00 AM', arrive: '07:15 AM', duration: '1h 15m', price: 3200, class: 'Economy', stops: 'Non-stop', tag: 'LOWEST COST' },
    { id: 'f2', airline: 'IndiGo', from: 'BLR', to: 'MAA', depart: '09:30 AM', arrive: '10:50 AM', duration: '1h 20m', price: 2750, class: 'Economy', stops: 'Non-stop' },
    { id: 'f3', airline: 'Vistara', from: 'BLR', to: 'MAA', depart: '03:15 PM', arrive: '04:35 PM', duration: '1h 20m', price: 4900, class: 'Business', stops: 'Non-stop', tag: 'BUSINESS' },
    { id: 'f4', airline: 'SpiceJet', from: 'BLR', to: 'MAA', depart: '07:45 PM', arrive: '09:00 PM', duration: '1h 15m', price: 2100, class: 'Economy', stops: 'Non-stop' },
];

const HOTELS = [
    { id: 'h1', name: 'The Leela Palace', stars: 5, rating: 4.9, location: 'Adyar, Chennai', amenities: ['Pool', 'Spa', 'Gym', 'Restaurant'], pricePerNight: 12000, badge: 'LUXURY' },
    { id: 'h2', name: 'ITC Grand Chola', stars: 5, rating: 4.8, location: 'Guindy, Chennai', amenities: ['Pool', 'Spa', 'Business Center', 'Valet'], pricePerNight: 9500, badge: 'PREMIUM' },
    { id: 'h3', name: 'Taj Coromandel', stars: 5, rating: 4.7, location: 'Nungambakkam, Chennai', amenities: ['Pool', 'Gym', 'Restaurants', 'Bar'], pricePerNight: 8200, badge: 'HERITAGE' },
    { id: 'h4', name: 'Novotel Chennai', stars: 4, rating: 4.4, location: 'Perungudi, Chennai', amenities: ['Pool', 'Gym', 'Restaurant', 'WiFi'], pricePerNight: 4500, badge: 'COMFORT' },
];

const DAYS = [
    {
        label: 'Day 1: Sunday, 22 Feb 2026', items: [
            { type: 'flight', time: '06:00', label: 'Flight to Chennai', sub: 'Air India · BLR → MAA · Economy', price: '₹3,200', tag: 'LOWEST COST' },
            { type: 'place', time: '09:00', label: 'Marina Beach Sunrise Walk', sub: '1.5 hrs · Free Entry' },
            { type: 'place', time: '11:00', label: 'Kapaleeshwarar Temple', sub: '1 hr · Heritage Site' },
            { type: 'food', time: '01:00 PM', label: 'Mylapore Local Lunch', sub: '1 hr · ₹400 avg' },
        ]
    },
    {
        label: 'Day 2: Monday, 23 Feb 2026', items: [
            { type: 'place', time: '09:00', label: 'Government Museum', sub: '2 hrs · ₹15 entry' },
            { type: 'place', time: '12:00', label: 'T.Nagar Shopping District', sub: '2 hrs · Shopping' },
            { type: 'food', time: '04:00 PM', label: 'Murugan Idli Shop', sub: '45 min · Famous local chain' },
        ]
    },
    {
        label: 'Day 3: Tuesday, 24 Feb 2026', items: [
            { type: 'food', time: '10:00', label: 'Madras Dosa House', sub: '1 hr · Breakfast' },
            { type: 'place', time: '12:00', label: 'Express Avenue Mall', sub: '2 hrs · Shopping' },
            { type: 'place', time: '04:00 PM', label: "Elliot's Beach Sunset", sub: '1.5 hrs · Free' },
        ]
    },
];

const ACTIVITIES = [
    { name: 'Marina Beach Walk', duration: '1.5 hrs', price: 'Free', icon: '🏖️', category: 'Nature' },
    { name: 'Kapaleeshwarar Temple Tour', duration: '1 hr', price: '₹15', icon: '🛕', category: 'Heritage' },
    { name: 'Government Museum Visit', duration: '2 hrs', price: '₹15', icon: '🏛️', category: 'Culture' },
    { name: 'Local Food Trail', duration: '3 hrs', price: '₹800', icon: '🍛', category: 'Food' },
    { name: 'T.Nagar Shopping', duration: '2 hrs', price: 'Varies', icon: '🛍️', category: 'Shopping' },
    { name: "Elliot's Beach Sunset", duration: '1.5 hrs', price: 'Free', icon: '🌅', category: 'Nature' },
];

const ICON_MAP: Record<string, string> = { flight: '✈️', place: '📍', food: '🍽️' };
const TABS = ['Itinerary', 'Transport', 'Hotels', 'Activities', 'Calendar'];

export default function BookingPage() {
    const navigate = useNavigate();
    const [activeTab, setActiveTab] = useState('Itinerary');
    const [selectedFlight, setSelectedFlight] = useState<string | null>(null);
    const [selectedHotel, setSelectedHotel] = useState<string | null>(null);
    const [nights, setNights] = useState(3);
    const [activeDay, setActiveDay] = useState<number | null>(null);
    const [mapFullscreen, setMapFullscreen] = useState(false);

    const flight = FLIGHTS.find(f => f.id === selectedFlight);
    const hotel = HOTELS.find(h => h.id === selectedHotel);
    const total = (flight?.price ?? 0) + (hotel?.pricePerNight ?? 0) * nights;

    const handleBook = () => {
        sessionStorage.setItem('booking', JSON.stringify({ flight, hotel, nights, total }));
        navigate('/booking/details');
    };

    return (
        <div className="bkn-root">
            {/* TOP HEADER */}
            <header className="bkn-header">
                <div className="bkn-header-left">
                    <button className="bkn-back" onClick={() => navigate('/itinerary')}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                    <div>
                        <p className="bkn-plan-by">Plan Generated by AI</p>
                        <h1 className="bkn-dest">Your Destination</h1>
                        <p className="bkn-meta">📅 3 Days, 2 Nights</p>
                    </div>
                </div>
                <div className="bkn-header-filters">
                    <div className="bkn-filter"><span className="bkn-filter-label">LOCATION</span><span className="bkn-filter-val">📍 Chennai, India</span></div>
                    <div className="bkn-filter"><span className="bkn-filter-label">NUMBER OF DAYS</span><span className="bkn-filter-val">📅 3 Days</span></div>
                    <div className="bkn-filter"><span className="bkn-filter-label">TRAVEL STYLE</span><span className="bkn-filter-val">👤 Solo</span></div>
                    <div className="bkn-filter"><span className="bkn-filter-label">TOTAL TRAVELLERS</span><span className="bkn-filter-val">👥 1 Traveller</span></div>
                    <button className="bkn-modify-btn">Modify Search</button>
                </div>
                <button className="bkn-book-hero" onClick={handleBook}>
                    ✈️ Book Flight + Hotel
                </button>
            </header>

            {/* MAIN BODY */}
            <div className="bkn-body">
                {/* LEFT: REAL MAP with all visit pins */}
                <div className="bkn-map-panel">
                    <div className="bkn-map-day-filters">
                        {([null, 1, 2, 3] as (number | null)[]).map(d => (
                            <button
                                key={d ?? 'all'}
                                className={`bkn-day-filter ${activeDay === d ? 'bkn-day-filter--active' : ''}`}
                                onClick={() => setActiveDay(d)}
                            >
                                {d === null ? 'All Days' : `Day ${d}`}
                            </button>
                        ))}
                    </div>
                    <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
                        <VisitMap activeDay={activeDay} />
                        <button className="bkn-view-full-btn" onClick={() => setMapFullscreen(true)}>
                            ⛶ View Fully
                        </button>
                    </div>
                    <div className="bkn-chat-mini">
                        <input type="text" placeholder="Ask about a location..." className="bkn-chat-input" />
                        <button className="bkn-chat-send">→</button>
                    </div>
                </div>

                {/* FULLSCREEN MAP OVERLAY */}
                {mapFullscreen && (
                    <div className="bkn-map-fullscreen" style={{ background: '#0d1117' }}>
                        <div className="bkn-map-fs-header">
                            <span className="bkn-map-fs-title">📍 Chennai Visit Map · {mapFullscreen ? '10 Stops' : ''}</span>
                            <button className="bkn-map-fs-close" onClick={() => setMapFullscreen(false)}>✕ Close Map</button>
                        </div>
                        <div className="bkn-map-fs-filters">
                            {([null, 1, 2, 3] as (number | null)[]).map(d => (
                                <button
                                    key={d ?? 'all'}
                                    className={`bkn-day-filter ${activeDay === d ? 'bkn-day-filter--active' : ''}`}
                                    onClick={() => setActiveDay(d)}
                                >
                                    {d === null ? 'All Days' : `Day ${d}`}
                                </button>
                            ))}
                        </div>
                        <div style={{ flex: 1, minHeight: 0 }}>
                            <VisitMap activeDay={activeDay} />
                        </div>
                    </div>
                )}

                {/* RIGHT: TABS CONTENT */}
                <div className="bkn-right">
                    <div className="bkn-tabs">
                        {TABS.map(t => (
                            <button key={t} className={`bkn-tab ${activeTab === t ? 'bkn-tab--active' : ''}`} onClick={() => setActiveTab(t)}>
                                {t === 'Itinerary' && '📋 '}{t === 'Transport' && '✈️ '}{t === 'Hotels' && '🏨 '}{t === 'Activities' && '🎯 '}{t === 'Calendar' && '📅 '}{t}
                            </button>
                        ))}
                    </div>

                    <div className="bkn-tab-content">
                        {/* ITINERARY TAB */}
                        {activeTab === 'Itinerary' && (
                            <div className="bkn-itinerary">
                                {/* Selection status banner */}
                                <div className="bkn-selection-banner">
                                    <div className={`bkn-sel-item ${selectedFlight ? 'bkn-sel-item--ok' : 'bkn-sel-item--empty'}`}>
                                        <span>{selectedFlight ? `✈️ ${flight?.airline} · ₹${flight?.price.toLocaleString()}` : '✈️ No flight selected'}</span>
                                        <button className="bkn-sel-change" onClick={() => setActiveTab('Transport')}>
                                            {selectedFlight ? 'Change →' : 'Select Flight →'}
                                        </button>
                                    </div>
                                    <div className={`bkn-sel-item ${selectedHotel ? 'bkn-sel-item--ok' : 'bkn-sel-item--empty'}`}>
                                        <span>{selectedHotel ? `🏨 ${hotel?.name} · ₹${hotel?.pricePerNight.toLocaleString()}/night` : '🏨 No hotel selected'}</span>
                                        <button className="bkn-sel-change" onClick={() => setActiveTab('Hotels')}>
                                            {selectedHotel ? 'Change →' : 'Select Hotel →'}
                                        </button>
                                    </div>
                                </div>
                                {DAYS.map((day, di) => (
                                    <div key={di} className="bkn-day-group">
                                        <div className="bkn-day-header">{day.label}</div>
                                        {day.items.map((item, ii) => (
                                            <div key={ii} className="bkn-item">
                                                <div className="bkn-item-icon-col">
                                                    <span className="bkn-item-icon">{ICON_MAP[item.type]}</span>
                                                    {ii < day.items.length - 1 && <div className="bkn-item-line" />}
                                                </div>
                                                <div className="bkn-item-body">
                                                    <div className="bkn-item-row">
                                                        <div>
                                                            <p className="bkn-item-label">{item.label}</p>
                                                            <p className="bkn-item-sub">{item.sub}</p>
                                                        </div>
                                                        {item.type === 'flight' && (
                                                            <div className="bkn-flight-detail">
                                                                {item.tag && <span className="bkn-flight-tag">{item.tag}</span>}
                                                                <div className="bkn-flight-times">
                                                                    <span>06:00 BLR</span>
                                                                    <span className="bkn-arrow">→ 1h 15m →</span>
                                                                    <span>07:15 MAA</span>
                                                                </div>
                                                                <span className="bkn-flight-price">{item.price}</span>
                                                            </div>
                                                        )}
                                                        <div className="bkn-item-actions">
                                                            <button className="bkn-action-btn">🗑</button>
                                                            <button className="bkn-action-btn">Edit</button>
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* TRANSPORT TAB */}
                        {activeTab === 'Transport' && (
                            <div className="bkn-list">
                                <p className="bkn-list-hint">Select your flight · Bengaluru → Chennai · 22 Feb 2026</p>
                                {FLIGHTS.map(f => (
                                    <div key={f.id} className={`bkn-flight-row-card ${selectedFlight === f.id ? 'bkn-selected' : ''}`} onClick={() => setSelectedFlight(f.id)}>
                                        <div className="bkn-fc-left">
                                            {f.tag && <span className="bkn-tag-green">{f.tag}</span>}
                                            <span className="bkn-fc-airline">✈️ {f.airline}</span>
                                        </div>
                                        <div className="bkn-fc-times">
                                            <span className="bkn-fc-time">{f.depart}</span>
                                            <div className="bkn-fc-mid">
                                                <div className="bkn-fc-line" />
                                                <span>{f.duration} · {f.stops}</span>
                                            </div>
                                            <span className="bkn-fc-time">{f.arrive}</span>
                                        </div>
                                        <div className="bkn-fc-right">
                                            <span className="bkn-fc-class">{f.class}</span>
                                            <span className="bkn-fc-price">₹{f.price.toLocaleString()}</span>
                                        </div>
                                        {selectedFlight === f.id && <div className="bkn-tick">✓</div>}
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* HOTELS TAB */}
                        {activeTab === 'Hotels' && (
                            <div className="bkn-list">
                                <div className="bkn-hotel-header">
                                    <p className="bkn-list-hint">Select your hotel in Chennai</p>
                                    <div className="bkn-nights-ctl">
                                        <span>Nights:</span>
                                        <button onClick={() => setNights(n => Math.max(1, n - 1))}>−</button>
                                        <strong>{nights}</strong>
                                        <button onClick={() => setNights(n => n + 1)}>+</button>
                                    </div>
                                </div>
                                {HOTELS.map(h => (
                                    <div key={h.id} className={`bkn-hotel-card ${selectedHotel === h.id ? 'bkn-selected' : ''}`} onClick={() => setSelectedHotel(h.id)}>
                                        <div className="bkn-hc-top">
                                            <div>
                                                <p className="bkn-hc-name">🏨 {h.name}</p>
                                                <p className="bkn-hc-loc">📍 {h.location}</p>
                                                <div className="bkn-hc-stars">{'⭐'.repeat(h.stars)} <span className="bkn-hc-rating">{h.rating}</span></div>
                                            </div>
                                            <span className="bkn-h-badge">{h.badge}</span>
                                        </div>
                                        <div className="bkn-hc-amenities">
                                            {h.amenities.map(a => <span key={a} className="bkn-amenity">{a}</span>)}
                                        </div>
                                        <div className="bkn-hc-price">
                                            <span className="bkn-fc-price">₹{h.pricePerNight.toLocaleString()}</span>
                                            <span className="bkn-hc-total">/ night · ₹{(h.pricePerNight * nights).toLocaleString()} total</span>
                                        </div>
                                        {selectedHotel === h.id && <div className="bkn-tick">✓</div>}
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* ACTIVITIES TAB */}
                        {activeTab === 'Activities' && (
                            <div className="bkn-list">
                                <p className="bkn-list-hint">Recommended activities · Chennai</p>
                                <div className="bkn-activities-grid">
                                    {ACTIVITIES.map((a, i) => (
                                        <div key={i} className="bkn-activity-card">
                                            <span className="bkn-act-icon">{a.icon}</span>
                                            <div>
                                                <p className="bkn-act-name">{a.name}</p>
                                                <p className="bkn-act-sub">{a.duration} · {a.price}</p>
                                            </div>
                                            <span className="bkn-act-cat">{a.category}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* CALENDAR TAB */}
                        {activeTab === 'Calendar' && (
                            <div className="bkn-list">
                                <p className="bkn-list-hint">Trip Timeline · 22 Feb – 24 Feb 2026</p>
                                <div className="bkn-calendar">
                                    {['22 Feb', '23 Feb', '24 Feb'].map((d, i) => (
                                        <div key={d} className="bkn-cal-day">
                                            <div className="bkn-cal-date">
                                                <span className="bkn-cal-num">{22 + i}</span>
                                                <span className="bkn-cal-month">Feb</span>
                                            </div>
                                            <div className="bkn-cal-events">
                                                {DAYS[i]?.items.map((item, ii) => (
                                                    <div key={ii} className={`bkn-cal-event bkn-cal-event--${item.type}`}>
                                                        {ICON_MAP[item.type]} {item.label}
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* BOTTOM BAR */}
            <div className="bkn-bottom-bar">
                <div className="bkn-price-summary">
                    <span className="bkn-price-label">Total Price</span>
                    <button className="bkn-price-detail-btn">Show price summary ▾</button>
                    <span className="bkn-price-total">₹{total > 0 ? total.toLocaleString() : '—'}</span>
                </div>
                <div className="bkn-bottom-actions">
                    {!selectedFlight && <span className="bkn-select-note">Select a flight in Transport tab</span>}
                    {!selectedHotel && <span className="bkn-select-note">Select a hotel in Hotels tab</span>}
                    <button className={`bkn-book-btn ${selectedFlight && selectedHotel ? '' : 'bkn-book-btn--dim'}`} onClick={handleBook}>
                        ✈️ Book Flight + Hotel
                    </button>
                </div>
            </div>
        </div>
    );
}
