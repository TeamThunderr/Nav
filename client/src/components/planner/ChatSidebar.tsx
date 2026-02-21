import { useState, useRef, useEffect } from 'react';
import { api } from '../../services/api';

interface ChatSidebarProps {
    onUpdatePlan: (newIntent: any) => void;
    initialQuery?: string;
    currentIntent?: any;
}

const SUGGESTIONS = [
    "Add Marina Beach",
    "Show historical places",
    "Make it a budget trip",
    "I'm feeling adventurous",
    "Remove the first activity"
];

export default function ChatSidebar({ onUpdatePlan, initialQuery = '', currentIntent }: ChatSidebarProps) {
    // Load chat history from sessionStorage or start fresh
    const [messages, setMessages] = useState<{ role: 'user' | 'ai'; text: string }[]>(() => {
        const saved = sessionStorage.getItem('travault_chat_history');
        if (saved) return JSON.parse(saved);

        const initialMessages: { role: 'user' | 'ai'; text: string }[] = [];
        if (initialQuery) {
            initialMessages.push({ role: 'user', text: initialQuery });
        }
        initialMessages.push({
            role: 'ai',
            text: "Hi! I've built your itinerary. I can add spots, remove activities, or change the vibe. What's on your mind?"
        });
        return initialMessages;
    });

    const [query, setQuery] = useState('');
    const [isListening, setIsListening] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const recognitionRef = useRef<any>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    // Persist messages whenever they change
    useEffect(() => {
        sessionStorage.setItem('travault_chat_history', JSON.stringify(messages));
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages]);

    useEffect(() => {
        const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        if (!SR) return;
        const rec = new SR();
        rec.continuous = false;
        rec.interimResults = true;
        rec.lang = 'en-IN';
        rec.onresult = (e: any) => {
            const transcript = Array.from(e.results as any[])
                .map((r: any) => r[0].transcript)
                .join('');
            setQuery(transcript);
        };
        rec.onend = () => {
            setIsListening(false);
        };
        recognitionRef.current = rec;
    }, []);

    const handleSend = async (textOverride?: string) => {
        const textToSend = textOverride || query.trim();
        if (!textToSend) return;

        setMessages(prev => [...prev, { role: 'user', text: textToSend }]);
        setQuery('');
        setIsLoading(true);

        try {
            // Include context in the text for the assistant
            const data = await api.parseIntent({
                transcript: textToSend,
                previousIntent: currentIntent
            }) as any;

            const aiComment = data.intent.ai_comment || "I've updated your plan as requested! What else can I do for you?";
            setMessages(prev => [...prev, { role: 'ai', text: aiComment }]);
            onUpdatePlan(data.intent);
        } catch (err) {
            console.error('[ChatSidebar] Request failed:', err);
            setMessages(prev => [...prev, { role: 'ai', text: "I'm having a bit of trouble connecting to my brain, but I'll try my best to help. Could you try rephrasing that?" }]);
        } finally {
            setIsLoading(false);
        }
    };

    const toggleVoice = () => {
        const rec = recognitionRef.current;
        if (!rec) return;
        if (isListening) {
            rec.stop();
        } else {
            setQuery('');
            rec.start();
            setIsListening(true);
        }
    };

    return (
        <div className="chat-sidebar glassy-panel">
            <div className="chat-header">
                <h3><span className="ai-icon">✨</span> Travel Assistant</h3>
            </div>
            <div className="chat-messages" ref={scrollRef}>
                {messages.map((m, i) => (
                    <div key={i} className={`message ${m.role} ${i === messages.length - 1 ? 'fade-in' : ''}`}>
                        <div className="message-bubble">
                            {m.text}
                        </div>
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
                        placeholder={isListening ? '🎙 Listening...' : 'Ask me anything about your trip...'}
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
                        <button className="send-btn" onClick={() => handleSend()} disabled={isLoading || !query.trim()} title="Send Message">
                            <SendIcon />
                        </button>
                    </div>
                </div>
                <div className="suggestion-row">
                    {SUGGESTIONS.map(s => (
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
