// ============================================================
// Constraint definitions — shared between client & server
// ============================================================
// HARD constraints: must never be violated (reorder is rejected)
// SOFT constraints: violation adds penalty to resilience score

export const CONSTRAINT_TYPE = {
    HARD: 'HARD',
    SOFT: 'SOFT',
} as const;

export type ConstraintType = typeof CONSTRAINT_TYPE[keyof typeof CONSTRAINT_TYPE];

export interface Constraint {
    id: string;
    type: ConstraintType;
    description: string;
}

// ---- Hard Constraints ----------------------------------------
export const HARD_CONSTRAINTS: Constraint[] = [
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
export const SOFT_CONSTRAINTS: Constraint[] = [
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

export const ALL_CONSTRAINTS = [...HARD_CONSTRAINTS, ...SOFT_CONSTRAINTS];
