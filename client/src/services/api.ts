// Centralised API client — all backend calls go through here
// No business logic in this file.
//
// Routing rules:
//   Browser → localhost:3001 (backend)  for ALL requests
//   Backend → 192.168.1.116:11434       for Ollama/LLM calls  (via OLLAMA_URL in server .env)
//
// The frontend NEVER calls Ollama directly.

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

interface SmartPlanIntent {
    city: string;
    start_date?: string;
    end_date?: string;
    budget?: 'LOW' | 'MEDIUM' | 'HIGH';
    travel_style?: 'relaxed' | 'balanced' | 'intense';
    group_type?: string;
    preferred_spots?: string[];
    excluded_spots?: string[];
}

async function apiFetch(path: string, options: RequestInit = {}): Promise<unknown> {
    const res = await fetch(`${API_BASE}${path}`, {
        headers: {
            'Content-Type': 'application/json',
            ...options.headers,
        },
        ...options,
    });

    if (!res.ok) {
        const error = await res.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error((error as { error: string }).error || res.statusText);
    }

    return res.json();
}

export const api = {
    // ── Backend / Itinerary ──────────────────────────────────────────────────
    getItinerary: (id: string) => apiFetch(`/api/itinerary/${id}`),
    suggestReorder: (body: object) => apiFetch('/api/reorder/suggest', { method: 'POST', body: JSON.stringify(body) }),
    acceptReorder: (body: object) => apiFetch('/api/reorder/accept', { method: 'POST', body: JSON.stringify(body) }),
    rejectReorder: (body: object) => apiFetch('/api/reorder/reject', { method: 'POST', body: JSON.stringify(body) }),
    getSampleItinerary: () => apiFetch('/api/simulation/sample'),
    runSimulation: (body: object) => apiFetch('/api/simulation/run', { method: 'POST', body: JSON.stringify(body) }),

    // ── AI / LLM — proxied through backend → Ollama (192.168.1.116:11434) ──
    parseIntent: (body: { transcript: string; previousIntent?: any }) =>
        apiFetch('/api/intent/parse', { method: 'POST', body: JSON.stringify(body) }),

    chatWithAssistant: (body: { message: string; context?: any }) =>
        apiFetch('/api/intent/chat', { method: 'POST', body: JSON.stringify(body) }),

    generatePlan: (body: object) =>
        apiFetch('/api/itinerary/generate-plan', { method: 'POST', body: JSON.stringify(body) }),

    generateAIPlan: (body: object) =>
        apiFetch('/api/itinerary/ai-plan', { method: 'POST', body: JSON.stringify(body) }),

    aiReplan: (body: object) =>
        apiFetch('/api/simulation/ai-replan', { method: 'POST', body: JSON.stringify(body) }),

    getResilienceScore: (body: { activities: any[]; context?: any }) =>
        apiFetch('/api/simulation/score', { method: 'POST', body: JSON.stringify(body) }),

    getCityData: (city: string) =>
        apiFetch(`/api/itinerary/city-data/${city}`),
=========
    parseIntent: (body: { transcript: string; previousIntent?: any }) => apiFetch('/api/intent/parse', { method: 'POST', body: JSON.stringify(body) }),
    chatWithAssistant: (body: { message: string; context?: any }) => apiFetch('/api/intent/chat', { method: 'POST', body: JSON.stringify(body) }),
    generatePlan: (body: object) => apiFetch('/api/itinerary/generate-plan', { method: 'POST', body: JSON.stringify(body) }),
    getCityData: (city: string) => apiFetch(`/api/itinerary/city-data/${city}`),
    /** AI Travel Planner — Ollama-powered, personalized by full user profile */
    generateAIPlan: (body: object) => apiFetch('/api/itinerary/ai-plan', { method: 'POST', body: JSON.stringify(body) }),
    /** TRAVAULT Smart Planner — geographic clusters, weather & budget-aware */
    generateSmartPlan: (intent: SmartPlanIntent) => apiFetch('/api/intent/smart-plan', { method: 'POST', body: JSON.stringify(intent) }),
>>>>>>>>> Temporary merge branch 2
};

