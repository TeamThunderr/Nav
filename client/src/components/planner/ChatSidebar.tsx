import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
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

function buildSuggestions(cityName?: string): string[] {
    const city = cityName || 'your destination';
    return [
        `What's the weather like in ${city}?`,
        `Add a scenic viewpoint`,
        `Switch to budget restaurants`,
        `Best local food in ${city}`,
    ];
}

export default function ChatSidebar({ onUpdatePlan, initialQuery = '', currentIntent, itinerary }: ChatSidebarProps) {
    const resolvedCity = itinerary?.cityName || currentIntent?.city || '';

    const getItinerarySummary = () => {
        if (!itinerary?.days) return '';
        const lines: string[] = [`Trip to ${resolvedCity}.`];
        itinerary.days.forEach((day: any) => {
            lines.push(`--- ${day.label} (${day.date}) ---`);
            day.activities.forEach((act: any) => lines.push(`  • ${act.time}: ${act.name} (${act.duration})`));
        });
        return lines.join('\n');
    };

    const getLiveContext = () => {
        const profile = (() => {
            try { return JSON.parse(sessionStorage.getItem('travault_profile') || '{}'); } catch { return {}; }
        })();
        const parts: string[] = [];
        if (profile.fullName) parts.push(`Traveller: ${profile.fullName}`);
        if (profile.travelType) parts.push(`Type: ${profile.travelType}`);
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
                ? `Hi! I've built your ${resolvedCity} itinerary. I can add spots, swap restaurants, or answer any questions. What's on your mind?`
                : "Hi! I've built your itinerary. I can swap restaurants or change the vibe. What's on your mind?"
        });
        return initial;
    });

    const [query, setQuery] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    const suggestions = buildSuggestions(resolvedCity);

    useEffect(() => {
        sessionStorage.setItem('travault_chat_history', JSON.stringify(messages));
        if (scrollRef.current) scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
    }, [messages]);

    const handleSend = async (textOverride?: string) => {
        const textToSend = textOverride || query.trim();
        if (!textToSend) return;

        setMessages(prev => [...prev, { role: 'user', text: textToSend }]);
        setQuery('');
        setIsLoading(true);

        try {
            if (isPlanChangeRequest(textToSend)) {
                const data = await api.parseIntent({
                    transcript: textToSend,
                    previousIntent: { ...currentIntent, city: resolvedCity }
                }) as any;

                const aiComment = data.intent?.ai_comment || `Done! I've updated your ${resolvedCity} plan.`;
                setMessages(prev => [...prev, { role: 'ai', text: aiComment }]);
                onUpdatePlan({ ...data.intent, city: resolvedCity });
            } else {
                const liveCtx = getLiveContext();
                const summary = getItinerarySummary();

                const data = await api.chatWithAssistant({
                    message: textToSend,
                    context: {
                        city: resolvedCity,
                        days: itinerary?.days?.length,
                        itinerarySummary: summary ? (liveCtx ? `${liveCtx}\n\n${summary}` : summary) : liveCtx
                    }
                }) as any;

                setMessages(prev => [...prev, { role: 'ai', text: data.reply }]);
            }
        } catch (err) {
            setMessages(prev => [...prev, { role: 'ai', text: "I'm having trouble connecting. Try again?" }]);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="ics-root">
            <div className="ics-messages" ref={scrollRef}>
                <AnimatePresence initial={false}>
                    {messages.map((m, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.3, ease: 'easeOut' }}
                            className={`ics-msg ics-msg--${m.role}`}
                        >
                            <div className="ics-bubble">{m.text}</div>
                        </motion.div>
                    ))}
                    {isLoading && (
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="ics-msg ics-msg--ai"
                        >
                            <div className="ics-bubble ics-thinking">
                                <span /> <span /> <span />
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            <div className="ics-footer">
                <div className="ics-suggestions">
                    {suggestions.map(s => (
                        <motion.button
                            key={s}
                            className="ics-chip"
                            onClick={() => handleSend(s)}
                            disabled={isLoading}
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                        >
                            {s}
                        </motion.button>
                    ))}
                </div>

                <div className="ics-input-wrap">
                    <input
                        type="text"
                        placeholder="Type or ask anything..."
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleSend()}
                        disabled={isLoading}
                        autoFocus
                    />
                    <button className="ics-send" onClick={() => handleSend()} disabled={isLoading || !query.trim()}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                            <path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                    </button>
                </div>
            </div>

            <style>{`
                .ics-root { display: flex; flex-direction: column; height: 100%; }
                .ics-messages { flex: 1; overflow-y: auto; padding: 24px; display: flex; flex-direction: column; gap: 16px; scrollbar-width: none; }
                .ics-messages::-webkit-scrollbar { display: none; }

                .ics-msg { display: flex; width: 100%; }
                .ics-msg--user { justify-content: flex-end; }
                .ics-msg--ai { justify-content: flex-start; }

                .ics-bubble {
                    max-width: 85%;
                    padding: 12px 16px;
                    border-radius: 18px;
                    font-size: 14px;
                    line-height: 1.5;
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.1);
                }

                .ics-msg--user .ics-bubble { background: var(--accent); color: #fff; border-bottom-right-radius: 4px; }
                .ics-msg--ai .ics-bubble { background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.08); color: var(--text); border-bottom-left-radius: 4px; }

                .ics-thinking { display: flex; gap: 4px; padding: 14px 18px; }
                .ics-thinking span { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); animation: ics-think 1.4s infinite; }
                .ics-thinking span:nth-child(2) { animation-delay: 0.2s; }
                .ics-thinking span:nth-child(3) { animation-delay: 0.4s; }

                @keyframes ics-think {
                    0%, 100% { opacity: 0.3; transform: scale(0.8); }
                    50% { opacity: 1; transform: scale(1.1); }
                }

                .ics-footer {
                    padding: 24px 24px 52px; /* Significantly elevated for accessibility */
                    background: rgba(8, 11, 18, 0.85);
                    backdrop-filter: blur(24px);
                    -webkit-backdrop-filter: blur(24px);
                    border-top: 1px solid rgba(255, 255, 255, 0.1);
                    z-index: 100;
                    margin-top: auto;
                }
                .ics-suggestions {
                    display: flex;
                    overflow-x: auto;
                    gap: 10px;
                    margin-bottom: 20px;
                    scrollbar-width: none;
                    padding: 4px 2px;
                }
                .ics-suggestions::-webkit-scrollbar { display: none; }
                .ics-chip {
                    flex-shrink: 0;
                    padding: 8px 16px;
                    border-radius: 12px;
                    background: rgba(255, 255, 255, 0.04);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    color: rgba(255, 255, 255, 0.6);
                    font-size: 11px;
                    font-weight: 700;
                    cursor: pointer;
                    white-space: nowrap;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                }
                .ics-chip:hover {
                    background: rgba(0, 201, 255, 0.08);
                    border-color: rgba(0, 201, 255, 0.2);
                    color: var(--accent);
                    transform: translateY(-2px);
                }

                .ics-input-wrap {
                    display: flex;
                    align-items: center;
                    gap: 12px;
                    background: rgba(255, 255, 255, 0.03);
                    border: 1px solid rgba(255, 255, 255, 0.08);
                    border-radius: 18px;
                    padding: 6px 6px 6px 18px;
                    transition: all 0.3s;
                    box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.15);
                }
                .ics-input-wrap:focus-within {
                    border-color: rgba(0, 201, 255, 0.3);
                    box-shadow: 0 0 20px rgba(0, 201, 255, 0.1), inset 0 2px 4px rgba(0, 0, 0, 0.1);
                }
                .ics-input-wrap input {
                    flex: 1;
                    height: 48px;
                    background: none;
                    border: none;
                    color: #fff;
                    font-size: 14px;
                    font-weight: 500;
                }
                .ics-input-wrap input::placeholder { color: rgba(255, 255, 255, 0.25); }
                .ics-input-wrap input:focus { outline: none; }

                .ics-send {
                    width: 48px;
                    height: 48px;
                    border-radius: 14px;
                    background: linear-gradient(135deg, #00c9ff 0%, #0072ff 100%);
                    color: #fff;
                    border: none;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                    box-shadow: 0 4px 12px rgba(0, 201, 255, 0.2);
                    flex-shrink: 0;
                }
                .ics-send:hover:not(:disabled) {
                    transform: scale(1.04);
                    box-shadow: 0 8px 20px rgba(0, 201, 255, 0.35);
                }
                .ics-send:active:not(:disabled) { transform: scale(0.96); }
                .ics-send:disabled {
                    opacity: 0.2;
                    background: rgba(255, 255, 255, 0.1);
                    box-shadow: none;
                }
            `}</style>
        </div>
    );
}
