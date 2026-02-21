// Centralised API client — all backend calls go through here
// No business logic in this file.

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001';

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
    getItinerary: (id: string) => apiFetch(`/api/itinerary/${id}`),
    suggestReorder: (body: object) => apiFetch('/api/reorder/suggest', { method: 'POST', body: JSON.stringify(body) }),
    acceptReorder: (body: object) => apiFetch('/api/reorder/accept', { method: 'POST', body: JSON.stringify(body) }),
    rejectReorder: (body: object) => apiFetch('/api/reorder/reject', { method: 'POST', body: JSON.stringify(body) }),
    getSampleItinerary: () => apiFetch('/api/simulation/sample'),
    runSimulation: (body: object) => apiFetch('/api/simulation/run', { method: 'POST', body: JSON.stringify(body) }),
    parseIntent: (body: { transcript: string; previousIntent?: any }) => apiFetch('/api/intent/parse', { method: 'POST', body: JSON.stringify(body) }),
    chatWithAssistant: (body: { message: string; context?: any }) => apiFetch('/api/intent/chat', { method: 'POST', body: JSON.stringify(body) }),
    generatePlan: (body: object) => apiFetch('/api/itinerary/generate-plan', { method: 'POST', body: JSON.stringify(body) }),
    getCityData: (city: string) => apiFetch(`/api/itinerary/city-data/${city}`),
};
