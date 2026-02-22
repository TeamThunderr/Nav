import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

interface Message {
    id: string;
    text: string;
    sender: 'user' | 'ai';
    timestamp: Date;
    showBookingBtn?: boolean;
    isQuickActions?: boolean;
}

const INITIAL_PLAN = `🗺️ Your Detailed 3-Day Chennai Plan is Ready!

📅 Day 1 – Coastal & Heritage
• 08:00 AM – Marina Beach Sunrise Walk
• 10:00 AM – Kapaleeshwarar Temple
• 01:00 PM – Mylapore Local Lunch
• 03:00 PM – San Thome Cathedral

📅 Day 2 – Culture & Museums
• 09:00 AM – Government Museum
• 12:00 PM – T.Nagar Shopping District
• 04:00 PM – Murugan Idli Shop

📅 Day 3 – Food & Farewell
• 10:00 AM – Madras Dosa House
• 12:00 PM – Express Avenue Mall
• 03:00 PM – Elliot's Beach Sunset

✅ Optimised for transit. Total budget estimate: ₹28,500`;

export default function ChatBot() {
    const navigate = useNavigate();
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState<Message[]>([
        {
            id: '1',
            text: "Hi! I'm your AI Travel Assistant. I've scanned your itinerary — your plan is ready below! 🎉",
            sender: 'ai',
            timestamp: new Date()
        },
        {
            id: '2',
            text: INITIAL_PLAN,
            sender: 'ai',
            timestamp: new Date(),
            showBookingBtn: true
        },
        {
            id: '3',
            text: '',
            sender: 'ai',
            timestamp: new Date(),
            isQuickActions: true
        }
    ]);
    const [inputValue, setInputValue] = useState('');
    const [isTyping, setIsTyping] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages, isTyping]);

    const pushAiMsg = (text: string, extra?: Partial<Message>) => {
        const msg: Message = {
            id: Date.now().toString(),
            text,
            sender: 'ai',
            timestamp: new Date(),
            ...extra
        };
        setMessages(prev => [...prev, msg]);
    };

    const handleSend = () => {
        if (!inputValue.trim()) return;
        const userMsg: Message = {
            id: Date.now().toString(),
            text: inputValue,
            sender: 'user',
            timestamp: new Date()
        };
        setMessages(prev => [...prev, userMsg]);
        const captured = inputValue;
        setInputValue('');
        setIsTyping(true);

        setTimeout(() => {
            setIsTyping(false);
            const input = captured.toLowerCase();
            const isAskingForPlan = input.includes('plan') || input.includes('generate') || input.includes('itinerary') || input.includes('update');
            const isGreeting = input.includes('hi') || input.includes('hello') || input.includes('hey');
            const isConfirmation = input.includes('yes') || input.includes('ok') || input.includes('sure') || input.includes('good') || input.includes('great');
            const isBudget = input.includes('budget') || input.includes('cost') || input.includes('price') || input.includes('cheap');
            const isModify = input.includes('change') || input.includes('modify') || input.includes('add') || input.includes('remove') || input.includes('update');

            if (isAskingForPlan || isModify) {
                pushAiMsg(INITIAL_PLAN, { showBookingBtn: true });
            } else if (isGreeting) {
                pushAiMsg("Welcome back! Your plan is already loaded above. Want me to modify any day or adjust the budget?");
            } else if (isBudget) {
                pushAiMsg("💰 Estimated Trip Budget:\n• Flights: ₹3,200 – ₹4,900\n• Hotel (3 nights): ₹9,000 – ₹36,000\n• Food & Local: ~₹3,500\n• Transport: ~₹1,200\n\nTotal Range: ₹16,900 – ₹45,600\n\nWant to stick to a specific budget? I can filter accordingly.");
            } else if (isConfirmation) {
                const opts = [
                    "Excellent! Shall we now lock in your flights and hotel? Click \"Book Flights & Hotel\" to proceed.",
                    "Perfect! The plan is optimised and ready. Head to the booking screen whenever you're ready.",
                    "Great! I'd recommend booking early for best flight prices. Click the booking button below any plan message."
                ];
                pushAiMsg(opts[Math.floor(Math.random() * opts.length)]);
            } else {
                const opts = [
                    "Interesting thought! Want me to re-optimise the itinerary with that in mind?",
                    "Got it. I can adjust Day 2 or Day 3 to include that. Should I regenerate the plan?",
                    "That's a great point! I'll factor that in. Shall I update the full itinerary?"
                ];
                pushAiMsg(opts[Math.floor(Math.random() * opts.length)]);
            }
        }, 1200);
    };

    return (
        <div className={`chatbot-container ${isOpen ? 'cb--open' : ''}`}>
            {/* Floating Trigger */}
            <button
                className="chatbot-trigger"
                onClick={() => setIsOpen(!isOpen)}
                aria-label="Toggle AI Assistant"
            >
                {isOpen ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                        <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                ) : (
                    <div className="cb-trigger-inner">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M21 15a2 2 0 0 1-2 2H7l4-4V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v10z" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M3 20l4-4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span className="cb-trigger-label">AI Assistant</span>
                    </div>
                )}
            </button>

            {/* Chat Window */}
            {isOpen && (
                <div className="chatbot-window">
                    <header className="cb-header">
                        <div className="cb-header-info">
                            <div className="cb-ai-avatar">
                                <span className="cb-pulse" />
                                🤖
                            </div>
                            <div className="cb-title-text">
                                <h3>AI Travel Assistant</h3>
                                <span className="cb-status">● Plan Ready</span>
                            </div>
                        </div>
                    </header>

                    <div className="cb-messages" ref={scrollRef}>
                        {messages.map(msg => (
                            <div key={msg.id} className={`cb-msg-row cb-msg--${msg.sender}`}>
                                {msg.isQuickActions ? (
                                    <div className="cb-quick-actions">
                                        <p className="cb-qa-label">What would you like to do next?</p>
                                        <div className="cb-qa-btns">
                                            <button className="cb-qa-btn cb-qa-btn--primary" onClick={() => navigate('/booking')}>
                                                ✈️ Book Flights & Hotel
                                            </button>
                                            <button className="cb-qa-btn" onClick={() => { setInputValue('modify the plan'); }}>
                                                ✏️ Modify the Itinerary
                                            </button>
                                            <button className="cb-qa-btn" onClick={() => { setInputValue('show budget'); }}>
                                                💰 Show Budget Estimate
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <div className="cb-msg-bubble">
                                            {msg.text.split('\n').map((line, i) => (
                                                <p key={i} style={{ margin: line ? '0 0 6px 0' : '6px 0' }}>{line}</p>
                                            ))}
                                            {msg.showBookingBtn && (
                                                <button className="cb-action-btn" onClick={() => navigate('/booking')}>
                                                    ✈️ Book This Itinerary →
                                                </button>
                                            )}
                                        </div>
                                        <span className="cb-msg-time">
                                            {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                    </>
                                )}
                            </div>
                        ))}
                        {isTyping && (
                            <div className="cb-msg-row cb-msg--ai">
                                <div className="cb-msg-bubble cb--typing">
                                    <span className="dot" />
                                    <span className="dot" />
                                    <span className="dot" />
                                </div>
                            </div>
                        )}
                    </div>

                    <footer className="cb-footer">
                        <div className="cb-input-wrapper">
                            <input
                                type="text"
                                placeholder="Ask to modify, get budget, add places..."
                                value={inputValue}
                                onChange={e => setInputValue(e.target.value)}
                                onKeyDown={e => e.key === 'Enter' && handleSend()}
                            />
                            <button className="cb-send-btn" onClick={handleSend}>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                    <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </button>
                        </div>
                    </footer>
                </div>
            )}
        </div>
    );
}
