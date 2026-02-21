// ============================================================
// constraints.js — CommonJS twin of constraints.ts
// ============================================================
// Shared between server-side agents (Node.js, no TypeScript build).
// TypeScript source remains at constraints.ts for the client.
// ============================================================

const CONSTRAINT_TYPE = {
    HARD: 'HARD',
    SOFT: 'SOFT',
};

// ---- Hard Constraints ----------------------------------------
const HARD_CONSTRAINTS = [
    {
        id: 'HC_FLIGHT_DEPARTURE',
        type: 'HARD',
        description: 'Flight / transport departure cannot be moved earlier than its fixed time',
    },
    {
        id: 'HC_HOTEL_CHECKIN',
        type: 'HARD',
        description: 'Hotel check-in cannot happen before the earliest allowed time',
    },
    {
        id: 'HC_DEPENDENCY_ORDER',
        type: 'HARD',
        description: 'Activity marked as dependent must follow its prerequisite',
    },
];

// ---- Soft Constraints ----------------------------------------
const SOFT_CONSTRAINTS = [
    {
        id: 'SC_PREFERRED_TIME',
        type: 'SOFT',
        description: 'Activity has a preferred time window — deviation reduces score',
    },
    {
        id: 'SC_MEAL_BREAK',
        type: 'SOFT',
        description: 'A meal break should occur every 4 hours — skipping reduces score',
    },
    {
        id: 'SC_BUFFER_BETWEEN_ACTIVITIES',
        type: 'SOFT',
        description: 'Minimum 15-minute buffer recommended between activities',
    },
];

const ALL_CONSTRAINTS = [...HARD_CONSTRAINTS, ...SOFT_CONSTRAINTS];

module.exports = {
    CONSTRAINT_TYPE,
    HARD_CONSTRAINTS,
    SOFT_CONSTRAINTS,
    ALL_CONSTRAINTS,
};
