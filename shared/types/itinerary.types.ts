// ============================================================
// Itinerary TypeScript interfaces — shared between client & server
// ============================================================

export interface Activity {
    id: string;
    name: string;
    startTime: string;        // ISO 8601 or "HH:MM"
    durationMin: number;      // Duration in minutes
    slackMinutes: number;     // Buffer time after activity
    weight: number;           // Importance weight 0–1
    location?: string;
    notes?: string;
    constraints?: string[];   // Constraint IDs that apply
}

export interface Itinerary {
    id: string;
    userId: string;
    name: string;
    date: string;             // ISO 8601 date
    activities: Activity[];
    resilienceScore?: number; // 0–100, computed by resilienceAgent
    createdAt?: string;
    updatedAt?: string;
}

export interface ReorderProposal {
    itineraryId: string;
    disruptedActivityId: string;
    windowIds: string[];
    proposedOrder: string[];  // Activity IDs in proposed order
    reason: string;
}

export type FeedbackAction = 'accept' | 'reject';
