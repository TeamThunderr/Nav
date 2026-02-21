import { useState, useRef, useEffect } from 'react';
import { api } from '../../services/api';

interface ChatSidebarProps {
    onUpdatePlan: (newIntent: any) => void;
    initialQuery?: string;
    currentIntent?: any;
    itinerary?: any;
}

const PLAN_CHANGE_KEYWORDS = [
    'add', 'remove', 'delete', 'change', 'update', 'replace', 'swap',
    'budget', 'luxury', 'slow', 'fast', 'adventur', 'relax', 'romantic',
    'historical', 'temple', 'beach', 'food', 'restaurant', 'hotel', 'avoid',
    'instead', 'prefer', 'show me', 'include', 'exclude', 'skip',
    'move', 'shift', 'reorder', 'rearrange', 'different'
];

function isPlanChangeRequest(text: string): boolean {
    const lower = text.toLowerCase();
    return PLAN_CHANGE_KEYWORDS.some(kw => lower.includes(kw));
}

/** Build dynamic quick-chip suggestions based on the current city */
function buildSuggestions(cityName?: string): string[] {
    const city = cityName || 'your destination';
    return [
        `What's the weather like in ${city}?`,
        `Best local food in ${city}`,
        `Add a scenic viewpoint`,
        `Switch to budget restaurants`,
        `What time does Day 1 start?`,
    ];
}

export default function ChatSidebar({ onUpdatePlan, initialQuery = '', currentIntent, itinerary }: ChatSidebarProps) {
    // ── Resolved city from the ACTUAL itinerary (fixes Chennai bug) ──
    const resolvedCity = itinerary?.cityName || currentIntent?.city || '';

    // Build a readable plan summary for LLM context
    const getItinerarySummary = () => {
        if (!itinerary?.days) return '';
        const lines: string[] = [`Trip to ${resolvedCity}.`];
        itinerary.days.forEach((day: any) => {
            lines.push(`--- ${day.label} (${day.date}) ---`);
            day.activities.forEach((act: any) => lines.push(`  • ${act.time}: ${act.name} (${act.duration})`));
        });
        return lines.join('\n');
    };

    // Build a weather/crowd context string from the itinerary metadata if available
    const getLiveContext = () => {
        const profile = (() => {
            try { return JSON.parse(sessionStorage.getItem('travault_profile') || '{}'); } catch { return {}; }
        })();
        const parts: string[] = [];
        if (profile.fullName) parts.push(`Traveller: ${profile.fullName}`);
        if (profile.travelType) parts.push(`Travel type: ${profile.travelType}`);
        if (profile.nativePlace) parts.push(`Native: ${profile.nativePlace}`);
        if (profile.budgetPreference) parts.push(`Budget: ${profile.budgetPreference}`);
        return parts.join(', ');
    };

    const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>(() => {
        const saved = sessionStorage.getItem('travault_chat_history');
        if (saved) return JSON.parse(saved);
        const initial: { role: 'user' | 'ai'; text: string }[] = [];
        if (initialQuery) initial.push({ role: 'user', text: initialQuery });
        initial.push({
            role: 'ai',
            text: resolvedCity
                ? `Hi! I've built your ${resolvedCity} itinerary. I can add spots, remove activities, swap restaurants, or answer any questions. What's on your mind?`
                : "Hi! I've built your itinerary. I can add spots, remove activities, or change the vibe. What's on your mind?"
        });
        return initial;
    });

    const [query, setQuery] = useState('');
    const [isListening, setIsListening] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const recognitionRef = useRef<any>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    const suggestions = buildSuggestions(resolvedCity);

    useEffect(() => {
        sessionStorage.setItem('travault_chat_history', JSON.stringify(messages));
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [messages]);

    useEffect(() => {
        const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SR) return;
        const rec = new SR();
        rec.continuous = false;
        rec.interimResults = true;
        rec.lang = 'en-IN';
        rec.onresult = (e: any) => {
            const transcript = Array.from(e.results as any[]).map((r: any) => r[0].transcript).join('');
            setQuery(transcript);
        };
        rec.onend = () => setIsListening(false);
        recognitionRef.current = rec;
    }, []);

    const handleSend = async (textOverride?: string) => {
        const textToSend = textOverride || query.trim();
        if (!textToSend) return;

        setMessages(prev => [...prev, { role: 'user', text: textToSend }]);
        setQuery('');
        setIsLoading(true);

        try {
            if (isPlanChangeRequest(textToSend)) {
                // Re-parse intent and regenerate the plan
                const data = await api.parseIntent({
                    transcript: textToSend,
                    previousIntent: { ...currentIntent, city: resolvedCity }
                }) as any;

                const aiComment = data.intent?.ai_comment && data.intent.ai_comment !== "I've updated your plan!"
                    ? data.intent.ai_comment
                    : `Done! I've updated your ${resolvedCity} plan. Anything else you'd like to adjust?`;

                setMessages(prev => [...prev, { role: 'ai', text: aiComment }]);
                onUpdatePlan({ ...data.intent, city: resolvedCity });
            } else {
                // Casual travel conversation with full context
                const liveCtx = getLiveContext();
                const summary = getItinerarySummary();

                const data = await api.chatWithAssistant({
                    message: textToSend,
                    context: {
                        city: resolvedCity,
                        days: itinerary?.days?.length,
                        itinerarySummary: summary
                            ? (liveCtx ? `${liveCtx}\n\n${summary}` : summary)
                            : liveCtx
                    }
                }) as any;

                setMessages(prev => [...prev, { role: 'ai', text: data.reply }]);
            }

        } catch (err) {
            console.error('[ChatSidebar] Request failed:', err);
            setMessages(prev => [...prev, {
                role: 'ai',
                text: "I'm having a bit of trouble connecting right now. Could you try again?"
            }]);
        } finally {
            setIsLoading(false);
        }
    };

    const toggleVoice = () => {
        const rec = recognitionRef.current;
        if (!rec) return;
        if (isListening) { rec.stop(); } else { setQuery(''); rec.start(); setIsListening(true); }
    };

    return (
        <div className="chat-sidebar glassy-panel">
            <div className="chat-header">
                <h3><span className="ai-icon">✨</span> Travel Assistant
                    {resolvedCity && <span className="chat-city-tag">{resolvedCity}</span>}
                </h3>
            </div>
            <div className="chat-messages" ref={scrollRef}>
                {messages.map((m, i) => (
                    <div key={i} className={`message ${m.role} ${i === messages.length - 1 ? 'fade-in' : ''}`}>
                        <div className="message-bubble">{m.text}</div>
                    </div>
                ))}
                {isLoading && (
                    <div className="message ai">
                        <div className="message-bubble thinking-dots">
                            <span>.</span><span>.</span><span>.</span>
                        </div>
                    </div>
                )}
            </div>
            <div className="chat-input-area">
                <div className="chat-input-container glass-inner-sidebar">
                    <input
                        type="text"
                        placeholder={isListening ? '🎙 Listening...' : `Ask about your ${resolvedCity || 'trip'}...`}
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleSend()}
                        disabled={isLoading}
                        autoFocus
                    />
                    <div className="input-actions">
                        <button className={`voice-btn ${isListening ? 'active' : ''}`} onClick={toggleVoice} title="Voice Input">
                            <MicIcon />
                        </button>
                        <button className="send-btn" onClick={() => handleSend()} disabled={isLoading || !query.trim()} title="Send">
                            <SendIcon />
                        </button>
                    </div>
                </div>
                <div className="suggestion-row">
                    {suggestions.map(s => (
                        <button key={s} className="chip" onClick={() => handleSend(s)} disabled={isLoading}>
                            {s}
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}

function MicIcon() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="23" />
            <line x1="8" y1="23" x2="16" y2="23" />
        </svg>
    );
}

function SendIcon() {
    return (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="22" y1="2" x2="11" y2="13" />
            <polygon points="22 2 15 22 11 13 2 9 22 2" />
        </svg>
    );
}
