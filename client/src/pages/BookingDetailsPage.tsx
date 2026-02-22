import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

const TABS = ['Package', 'Passengers', 'Customise', 'Payment', 'Confirm'];

const FAKE_TRAVELLER = {
    firstName: 'Sanjay',
    lastName: 'Balan',
    dob: '15 Mar 1998',
    passport: 'L9834217',
    nationality: 'Indian',
    email: 'sanjay.balan@gmail.com',
    phone: '+91 98765 43210',
    meal: 'Vegetarian',
    seat: '14A (Window)',
    insurance: true,
    baggage: '20KG'
};

const FAKE_CARD = {
    number: '•••• •••• •••• 4821',
    holder: 'Sanjay Balan',
    expiry: '08 / 27',
    cvv: '•••',
    bank: 'HDFC Bank',
    type: 'Visa Debit'
};

export default function BookingDetailsPage() {
    const navigate = useNavigate();
    const booking = JSON.parse(sessionStorage.getItem('booking') ?? '{}');
    const { flight, hotel, nights = 3, total = 0 } = booking;
    const [activeTab, setActiveTab] = useState(0);
    const [confirmed, setConfirmed] = useState(false);

    const bookingRef = 'TRVLT-' + 'A9X2K7';

    const handleNext = () => {
        if (activeTab < TABS.length - 1) setActiveTab(t => t + 1);
        else setConfirmed(true);
    };

    if (confirmed) {
        return (
            <div className="bk-root bk-confirmed">
                <div className="bk-confirm-card">
                    <div className="bk-confirm-icon">✅</div>
                    <h2>Booking Confirmed!</h2>
                    <p>Your trip to Chennai is all set. A confirmation has been sent to <strong>{FAKE_TRAVELLER.email}</strong>.</p>
                    <div className="bk-confirm-ref">
                        <span>Booking Reference</span>
                        <strong>{bookingRef}</strong>
                    </div>
                    <div className="bk-confirm-summary">
                        {flight && <p>✈️ {flight.airline} – {flight.from} → {flight.to} · {flight.depart}</p>}
                        {hotel && <p>🏨 {hotel.name} · {nights} nights</p>}
                        <p>👤 {FAKE_TRAVELLER.firstName} {FAKE_TRAVELLER.lastName}</p>
                        <p>Total Paid: ₹{(total || 28500).toLocaleString()}</p>
                    </div>
                    <button className="bk-continue-btn" onClick={() => navigate('/simulation')}>
                        🚀 Start Live Trip →
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="bk-root">
            {/* Header */}
            <header className="bk-header">
                <button className="bk-back" onClick={() => activeTab === 0 ? navigate('/booking') : setActiveTab(t => t - 1)}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M19 12H5M12 5l-7 7 7 7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {activeTab === 0 ? 'Back' : 'Previous'}
                </button>
                <div className="bk-title-group">
                    <h1>Complete Your Booking</h1>
                    <p>Chennai · 3 Days · 1 Traveller</p>
                </div>
                {/* 5-Tab progress */}
                <div className="bkd-tabs">
                    {TABS.map((tab, i) => (
                        <button
                            key={tab}
                            className={`bkd-tab ${i === activeTab ? 'bkd-tab--active' : ''} ${i < activeTab ? 'bkd-tab--done' : ''}`}
                            onClick={() => i < activeTab && setActiveTab(i)}
                        >
                            <span className="bkd-tab-num">{i < activeTab ? '✓' : i + 1}</span>
                            <span className="bkd-tab-label">{tab}</span>
                        </button>
                    ))}
                </div>
            </header>

            <div className="bkd-body">
                {/* LEFT: Tab Content */}
                <div className="bkd-content">

                    {/* TAB 1: PACKAGE */}
                    {activeTab === 0 && (
                        <div className="bkd-panel">
                            <h2 className="bkd-panel-title">📦 Your Package</h2>
                            <div className="bkd-info-card">
                                <div className="bkd-badge-row">
                                    <span className="bk-badge" style={{ color: '#22D3EE', borderColor: '#22D3EE', background: 'rgba(34,211,238,0.1)' }}>AI-Curated Plan</span>
                                    <span className="bkd-dest">Bengaluru → Chennai</span>
                                </div>
                                <h3 className="bkd-pkg-name">3-Day Chennai Heritage & Coastal Experience</h3>
                                <p className="bkd-pkg-sub">1 ticket · Includes airfare, taxes, hotel & fees</p>
                            </div>

                            <div className="bkd-section-title">Flight Included</div>
                            <div className="bkd-info-card">
                                <div className="bkd-row">
                                    <span>✈️ {flight?.airline ?? 'Air India'}</span>
                                    <span className="bkd-pill">{flight?.class ?? 'Economy'}</span>
                                </div>
                                <div className="bkd-flight-row">
                                    <div>
                                        <span className="bkd-time">{flight?.depart ?? '06:00 AM'}</span>
                                        <span className="bkd-iata">{flight?.from ?? 'BLR'}</span>
                                    </div>
                                    <div className="bkd-line-center">
                                        <div className="bkd-dash-line" />
                                        <span>{flight?.duration ?? '1h 15m'}</span>
                                    </div>
                                    <div>
                                        <span className="bkd-time">{flight?.arrive ?? '07:15 AM'}</span>
                                        <span className="bkd-iata">{flight?.to ?? 'MAA'}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="bkd-section-title">Hotel Included</div>
                            <div className="bkd-info-card">
                                <div className="bkd-row">
                                    <span>🏨 {hotel?.name ?? 'The Leela Palace'}</span>
                                    <span className="bkd-pill">{hotel?.badge ?? 'Luxury'}</span>
                                </div>
                                <p className="bkd-sub-text">📍 {hotel?.location ?? 'Adyar, Chennai'} · {nights} nights</p>
                                <p className="bkd-sub-text">Check-in: 22 Feb · Check-out: 25 Feb</p>
                            </div>

                            <button className="bk-continue-btn bkd-cta" onClick={handleNext}>Continue to Passengers →</button>
                        </div>
                    )}

                    {/* TAB 2: PASSENGERS */}
                    {activeTab === 1 && (
                        <div className="bkd-panel">
                            <h2 className="bkd-panel-title">👤 Traveller 1 – Primary</h2>
                            <div className="bkd-info-card">
                                <div className="bkd-prefill-tag">⚡ Quick Fill from Saved Travellers</div>
                                <div className="bkd-saved-list">
                                    <div className="bkd-saved-item bkd-saved-item--selected">Sanjay (You) – Age 27</div>
                                    <div className="bkd-saved-item">Priya Balan – Age 32</div>
                                    <div className="bkd-saved-item">Rajan Balan – Age 58</div>
                                </div>
                            </div>

                            <div className="bkd-form-grid">
                                <div className="bkd-field"><label>First Name</label><div className="bkd-readonly">{FAKE_TRAVELLER.firstName}</div></div>
                                <div className="bkd-field"><label>Last Name</label><div className="bkd-readonly">{FAKE_TRAVELLER.lastName}</div></div>
                                <div className="bkd-field"><label>Date of Birth</label><div className="bkd-readonly">{FAKE_TRAVELLER.dob}</div></div>
                                <div className="bkd-field"><label>Passport Number</label><div className="bkd-readonly">{FAKE_TRAVELLER.passport}</div></div>
                                <div className="bkd-field"><label>Nationality</label><div className="bkd-readonly">{FAKE_TRAVELLER.nationality}</div></div>
                                <div className="bkd-field"><label>Email</label><div className="bkd-readonly">{FAKE_TRAVELLER.email}</div></div>
                                <div className="bkd-field"><label>Phone</label><div className="bkd-readonly">{FAKE_TRAVELLER.phone}</div></div>
                                <div className="bkd-field"><label>Meal Preference</label><div className="bkd-readonly">🥦 {FAKE_TRAVELLER.meal}</div></div>
                            </div>

                            <button className="bk-continue-btn bkd-cta" onClick={handleNext}>Continue to Customise →</button>
                        </div>
                    )}

                    {/* TAB 3: CUSTOMISE */}
                    {activeTab === 2 && (
                        <div className="bkd-panel">
                            <h2 className="bkd-panel-title">✨ Customise Your Trip</h2>
                            <div className="bkd-addon-list">
                                <div className="bkd-addon bkd-addon--selected">
                                    <div className="bkd-addon-left">
                                        <span className="bkd-addon-icon">🛡️</span>
                                        <div><p className="bkd-addon-name">Travel Insurance</p><p className="bkd-addon-sub">Covers cancellation, medical & delays</p></div>
                                    </div>
                                    <div className="bkd-addon-right"><span className="bkd-addon-price">₹499</span><span className="bkd-checkmark">✓ Added</span></div>
                                </div>
                                <div className="bkd-addon bkd-addon--selected">
                                    <div className="bkd-addon-left">
                                        <span className="bkd-addon-icon">🧳</span>
                                        <div><p className="bkd-addon-name">Extra Baggage – 20KG</p><p className="bkd-addon-sub">Check-in luggage allowance</p></div>
                                    </div>
                                    <div className="bkd-addon-right"><span className="bkd-addon-price">₹700</span><span className="bkd-checkmark">✓ Added</span></div>
                                </div>
                                <div className="bkd-addon bkd-addon--selected">
                                    <div className="bkd-addon-left">
                                        <span className="bkd-addon-icon">💺</span>
                                        <div><p className="bkd-addon-name">Seat Selection – 14A Window</p><p className="bkd-addon-sub">Pre-assigned window seat</p></div>
                                    </div>
                                    <div className="bkd-addon-right"><span className="bkd-addon-price">₹250</span><span className="bkd-checkmark">✓ Added</span></div>
                                </div>
                                <div className="bkd-addon">
                                    <div className="bkd-addon-left">
                                        <span className="bkd-addon-icon">🚗</span>
                                        <div><p className="bkd-addon-name">Airport Transfer</p><p className="bkd-addon-sub">Pick-up from Chennai Airport</p></div>
                                    </div>
                                    <div className="bkd-addon-right"><span className="bkd-addon-price">₹800</span><span className="bkd-add-btn">+ Add</span></div>
                                </div>
                            </div>
                            <button className="bk-continue-btn bkd-cta" onClick={handleNext}>Continue to Payment →</button>
                        </div>
                    )}

                    {/* TAB 4: PAYMENT */}
                    {activeTab === 3 && (
                        <div className="bkd-panel">
                            <h2 className="bkd-panel-title">💳 Payment Method</h2>
                            <div className="bkd-info-card bkd-card-preview">
                                <div className="bkd-card-chip">⬛</div>
                                <div className="bkd-card-number">{FAKE_CARD.number}</div>
                                <div className="bkd-card-row">
                                    <div><span className="bkd-card-label">Card Holder</span><span className="bkd-card-val">{FAKE_CARD.holder}</span></div>
                                    <div><span className="bkd-card-label">Expires</span><span className="bkd-card-val">{FAKE_CARD.expiry}</span></div>
                                </div>
                                <div className="bkd-card-brand">{FAKE_CARD.type} · {FAKE_CARD.bank}</div>
                            </div>

                            <div className="bkd-form-grid">
                                <div className="bkd-field"><label>Card Number</label><div className="bkd-readonly">{FAKE_CARD.number}</div></div>
                                <div className="bkd-field"><label>Cardholder Name</label><div className="bkd-readonly">{FAKE_CARD.holder}</div></div>
                                <div className="bkd-field"><label>Expiry</label><div className="bkd-readonly">{FAKE_CARD.expiry}</div></div>
                                <div className="bkd-field"><label>CVV</label><div className="bkd-readonly">{FAKE_CARD.cvv}</div></div>
                            </div>

                            <div className="bkd-payment-alts">
                                <div className="bkd-alt-pay">🏦 Net Banking</div>
                                <div className="bkd-alt-pay">📱 UPI / GPay</div>
                                <div className="bkd-alt-pay">💰 EMI Plans</div>
                            </div>

                            <div className="bkd-secure-note">🔒 256-bit SSL encrypted. Your payment is fully secure.</div>
                            <button className="bk-continue-btn bkd-cta" onClick={handleNext}>Pay ₹{(total || 28500).toLocaleString()} & Confirm →</button>
                        </div>
                    )}

                    {/* TAB 5: CONFIRM */}
                    {activeTab === 4 && (
                        <div className="bkd-panel bkd-confirm-panel">
                            <div className="bkd-confirm-icon-lg">🎉</div>
                            <h2 className="bkd-panel-title" style={{ textAlign: 'center' }}>Everything looks great!</h2>
                            <p className="bkd-confirm-sub">Please review your booking one last time before we confirm.</p>
                            <div className="bkd-review-list">
                                <div className="bkd-review-item"><span>✈️ Flight</span><span>{flight?.airline ?? 'Air India'} · {flight?.depart ?? '06:00'} → {flight?.arrive ?? '07:15'}</span></div>
                                <div className="bkd-review-item"><span>🏨 Hotel</span><span>{hotel?.name ?? 'The Leela Palace'} · {nights} nights</span></div>
                                <div className="bkd-review-item"><span>👤 Traveller</span><span>{FAKE_TRAVELLER.firstName} {FAKE_TRAVELLER.lastName}</span></div>
                                <div className="bkd-review-item"><span>🛡️ Insurance</span><span>Included</span></div>
                                <div className="bkd-review-item"><span>💺 Seat</span><span>{FAKE_TRAVELLER.seat}</span></div>
                                <div className="bkd-review-item bkd-review-total"><span>💳 Total Charged</span><span>₹{(total || 28500).toLocaleString()}</span></div>
                            </div>
                            <button className="bk-continue-btn bkd-cta" onClick={handleNext}>✅ Confirm Booking</button>
                        </div>
                    )}
                </div>

                {/* RIGHT: Order Summary (always visible) */}
                <div className="bk-summary bk-details-summary">
                    <h2>Order Summary</h2>
                    {flight && (
                        <div className="bk-summary-group">
                            <span className="bk-summary-label">Flight</span>
                            <div className="bk-summary-item">
                                <p className="bk-si-main">✈️ {flight.airline}</p>
                                <p>{flight.from} → {flight.to}</p>
                                <p>{flight.depart} · {flight.class}</p>
                                <span className="bk-summary-price">₹{(flight.price || 3200).toLocaleString()}</span>
                            </div>
                        </div>
                    )}
                    {hotel && (
                        <div className="bk-summary-group">
                            <span className="bk-summary-label">Hotel</span>
                            <div className="bk-summary-item">
                                <p className="bk-si-main">🏨 {hotel.name}</p>
                                <p>📍 {hotel.location}</p>
                                <p>{nights} nights</p>
                                <span className="bk-summary-price">₹{((hotel.pricePerNight || 12000) * nights).toLocaleString()}</span>
                            </div>
                        </div>
                    )}
                    <div className="bkd-extras-summary">
                        <span className="bk-summary-label">Add-ons</span>
                        <p>🛡️ Insurance · ₹499</p>
                        <p>🧳 Extra Baggage · ₹700</p>
                        <p>💺 Seat – 14A · ₹250</p>
                    </div>
                    <div className="bk-summary-divider" />
                    <div className="bk-summary-total">
                        <span>Grand Total</span>
                        <span>₹{(total || 28500).toLocaleString()}</span>
                    </div>
                    <div className="bk-guarantee">
                        <span>🔒 Secure & Encrypted</span>
                        <span>Free cancellation within 24hrs</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
