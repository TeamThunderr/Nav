// ── TRAVAULT Live Trip Control — Shared Event-Driven Contracts ──────────────
// All AI suggestions flow through these types. No silent state mutation.

import type { Activity } from './mockItinerary';

// ── Disruption Event ─────────────────────────────────────────────────────────
export type DisruptionType = 'late_start' | 'transit_delay' | 'crowd_report' | 'weather' | 'manual_edit';

export interface LateStartPayload { plannedStart: string; actualStart: string; delayMins: number; }
export interface TransitDelayPayload { etaDriftMins: number; affectedFromId: string; }
export interface CrowdReportPayload { activityId: string; crowdLevel: 'moderate' | 'high'; }
export interface WeatherPayload { condition: 'rain' | 'heatwave'; affectedIds: string[]; }

export type DisruptionPayload =
    | LateStartPayload
    | TransitDelayPayload
    | CrowdReportPayload
    | WeatherPayload;

export interface DisruptionEvent {
    id: string;
    type: DisruptionType;
    payload: DisruptionPayload;
    timestamp: string; // ISO
}

// ── AI Proposal ──────────────────────────────────────────────────────────────
// Generated deterministically from a DisruptionEvent.
// NEVER applied to state until user explicitly accepts.

export type ProposalAction =
    | 'reorder'       // shift activities around
    | 'swap'          // replace one activity with an alternative
    | 'compress'      // shorten buffer between activities
    | 'drop';         // remove a low-priority activity

export interface AIProposal {
    id: string;
    sourceEventId: string;
    type: DisruptionType;
    title: string;           // e.g. "Late Start Recovery"
    reason: string;          // plain English — shown to user
    explanation: string;     // deeper "Ask Why" content
    impact: {
        resilienceDelta: number;   // positive = improvement
        delayMinutes: number;      // how much delay this adds
        activitiesPreserved: number;
    };
    action: ProposalAction;
    newOrder?: string[];           // activity IDs in new order (for reorder)
    swapTargetId?: string;         // activity ID being replaced (for swap)
    swapAlternative?: Omit<Activity, 'id' | 'time'>; // replacement activity
    willCreateVersion: number;     // e.g. 2 meaning "Version 2"
}

// ── Itinerary Version ────────────────────────────────────────────────────────
// Immutable snapshot created each time user accepts a proposal.

export interface ItineraryVersion {
    version: number;
    acceptedAt: string;         // ISO timestamp
    reason: string;             // plain English summary
    resilienceScore: number;
    disruptionType: DisruptionType;
    snapshot: Activity[];       // full ordered list at time of accept
}

// ── End-of-Day Review ────────────────────────────────────────────────────────
// Captured at the end of each day and persisted to sessionStorage.

export interface EndOfDayReview {
    dayIndex: number;           // 0-based
    dayLabel: string;           // e.g. "Day 1"
    rating: number;             // 1–5 stars
    notes: string;
    changeRequested: boolean;   // did user request changes to next day?
    submittedAt: string;        // ISO timestamp
}

