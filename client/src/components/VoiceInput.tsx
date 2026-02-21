import { useState, useRef, useCallback } from 'react';
import type { CSSProperties } from 'react';
import { api } from '../services/api';

// ---------- Web Speech API type shims ----------
interface SpeechRecognitionEvent extends Event {
    results: SpeechRecognitionResultList;
}
interface SpeechRecognitionErrorEvent extends Event {
    error: string;
}
interface SpeechRecognitionInstance extends EventTarget {
    lang: string;
    interimResults: boolean;
    continuous: boolean;
    start(): void;
    stop(): void;
    onresult: ((e: SpeechRecognitionEvent) => void) | null;
    onerror: ((e: SpeechRecognitionErrorEvent) => void) | null;
    onend: (() => void) | null;
}
declare global {
    interface Window {
        SpeechRecognition: new () => SpeechRecognitionInstance;
        webkitSpeechRecognition: new () => SpeechRecognitionInstance;
    }
}

// ---------- Types ----------
interface TripIntent {
    city: string | null;
    start_date: string | null;
    end_date: string | null;
    group_type: string | null;
    travel_style: string | null;
    confidence: number;
}
interface ParseResult {
    transcript: string;
    intent: TripIntent;
}

// ---------- Styles ----------
const s: Record<string, CSSProperties> = {
    card: { background: '#1a1d2e', border: '1px solid #2d3150', borderRadius: 16, padding: '2rem', maxWidth: 540, margin: '2rem auto', display: 'flex', flexDirection: 'column', gap: '1.25rem', fontFamily: 'Inter, sans-serif' },
    title: { fontSize: '1.4rem', color: '#e8eaf6', margin: 0 },
    subtitle: { color: '#7b82b5', margin: 0, fontSize: '0.9rem' },
    micBtn: { padding: '0.75rem 2.5rem', borderRadius: 50, border: 'none', color: '#fff', fontWeight: 700, fontSize: '1rem', cursor: 'pointer', transition: 'background 0.2s' },
    txBox: { background: 'rgba(255,255,255,0.04)', borderRadius: 8, padding: '0.75rem 1rem', border: '1px solid #2d3150' },
    txText: { margin: '0.25rem 0 0', color: '#e8eaf6', fontSize: '0.95rem', fontStyle: 'italic' },
    label: { fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#7b82b5' },
    muted: { color: '#7b82b5', fontSize: '0.9rem', margin: 0 },
    errorText: { color: '#f47068', fontSize: '0.9rem', margin: 0 },
    resultBox: { background: 'rgba(108,143,255,0.06)', border: '1px solid rgba(108,143,255,0.2)', borderRadius: 10, padding: '1rem' },
    resultHdr: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' },
    grid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' },
    field: { display: 'flex', flexDirection: 'column', gap: 2 },
    fieldKey: { fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#7b82b5' },
    fieldVal: { fontSize: '0.95rem', fontWeight: 500 },
    manualRow: { display: 'flex', gap: '0.5rem' },
    input: { flex: 1, background: 'rgba(255,255,255,0.05)', border: '1px solid #2d3150', borderRadius: 8, padding: '0.55rem 0.85rem', color: '#e8eaf6', fontSize: '0.9rem', outline: 'none' },
    parseBtn: { padding: '0.55rem 1.1rem', background: '#6c8fff', border: 'none', borderRadius: 8, color: '#fff', fontWeight: 600, cursor: 'pointer', fontSize: '0.9rem' },
};

function confidenceColor(c: number) {
    return c >= 0.8 ? '#4caf82' : c >= 0.5 ? '#f5a623' : '#f47068';
}

// ---------- Component ----------
export default function VoiceInput() {
    const [listening, setListening] = useState(false);
    const [transcript, setTranscript] = useState('');
    const [result, setResult] = useState<ParseResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const recogRef = useRef<SpeechRecognitionInstance | null>(null);

    const SpeechRecognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

    const parseText = useCallback(async (text: string) => {
        if (!text.trim()) return;
        setLoading(true);
        setError(null);
        try {
            const data = await api.parseIntent({ transcript: text }) as ParseResult;
            setResult(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Parse failed');
        } finally {
            setLoading(false);
        }
    }, []);

    const startListening = useCallback(() => {
        if (!SpeechRecognition) { setError('Browser does not support voice input. Use Chrome or Edge.'); return; }
        setError(null); setResult(null); setTranscript('');
        const recog = new SpeechRecognition();
        recog.lang = 'en-IN';
        recog.interimResults = true;
        recog.continuous = false;
        recogRef.current = recog;
        recog.onresult = (e: SpeechRecognitionEvent) => {
            const text = Array.from(e.results).map((r) => r[0].transcript).join(' ');
            setTranscript(text);
        };
        recog.onerror = (e: SpeechRecognitionErrorEvent) => { setError(`Mic error: ${e.error}`); setListening(false); };
        recog.onend = () => setListening(false);
        recog.start();
        setListening(true);
    }, [SpeechRecognition]);

    const stopAndParse = useCallback(() => {
        recogRef.current?.stop();
        setListening(false);
        setTimeout(() => setTranscript((t) => { void parseText(t); return t; }), 400);
    }, [parseText]);

    const fields: [string, string | null][] = [
        ['City', result?.intent.city ?? null],
        ['Start', result?.intent.start_date ?? null],
        ['End', result?.intent.end_date ?? null],
        ['Group', result?.intent.group_type ?? null],
        ['Style', result?.intent.travel_style ?? null],
    ];

    return (
        <div style={s.card}>
            <h2 style={s.title}>🎙️ Voice Trip Planner</h2>
            <p style={s.subtitle}>Speak your trip — AI extracts city, dates, group type instantly</p>

            <button
                onClick={listening ? stopAndParse : startListening}
                disabled={loading}
                style={{ ...s.micBtn, background: listening ? '#f47068' : '#6c8fff' }}
            >
                {listening ? '⏹ Stop & Parse' : '🎙 Speak Now'}
            </button>

            {(transcript || listening) && (
                <div style={s.txBox}>
                    <span style={s.label}>Heard</span>
                    <p style={s.txText}>{transcript || '…listening'}</p>
                </div>
            )}

            {loading && <p style={s.muted}>⚡ Parsing intent with Gemini…</p>}
            {error && <p style={s.errorText}>⚠ {error}</p>}

            {result && (
                <div style={s.resultBox}>
                    <div style={s.resultHdr}>
                        <span style={s.label}>Extracted Intent</span>
                        <span style={{ fontSize: '0.85rem', fontWeight: 700, color: confidenceColor(result.intent.confidence) }}>
                            {Math.round(result.intent.confidence * 100)}% confidence
                        </span>
                    </div>
                    <div style={s.grid}>
                        {fields.map(([k, v]) => (
                            <div key={k} style={s.field}>
                                <span style={s.fieldKey}>{k}</span>
                                <span style={{ ...s.fieldVal, color: v ? '#e8eaf6' : '#7b82b5' }}>{v ?? '—'}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Manual text fallback */}
            {!listening && (
                <div style={s.manualRow}>
                    <input
                        style={s.input}
                        placeholder="Or type your trip plan…"
                        value={transcript}
                        onChange={(e) => setTranscript(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && void parseText(transcript)}
                    />
                    <button style={s.parseBtn} onClick={() => void parseText(transcript)} disabled={loading}>
                        Parse
                    </button>
                </div>
            )}
        </div>
    );
}
