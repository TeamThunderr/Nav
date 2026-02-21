// ============================================================
// edc.js — TRAVAULT Expected Disruption Cost
// ============================================================
// Formula:
//   EDC = P(disruption) × ActivitySensitivity
//
// ActivitySensitivity represents how badly THIS activity type suffers
// when a disruption occurs (e.g. a flight disruption is catastrophic;
// a sightseeing disruption is inconvenient but recoverable).
//
// Sensitivity lookup:
//   flight         → 1.0  (hardest to recover)
//   hotel_checkin  → 0.9
//   adventure      → 0.7
//   transport      → 0.6
//   dining         → 0.4
//   sightseeing    → 0.3
//   accommodation  → 0.2
//   default        → 0.5
//
// Output: EDC in [0, 1]. Higher = more costly disruption expected.
// ============================================================

const { clamp } = require('./riskFormulas');

/** Sensitivity table: how impactful a disruption is for each type */
const ACTIVITY_SENSITIVITY = {
    flight: 1.0,
    hotel_checkin: 0.9,
    adventure: 0.7,
    transport: 0.6,
    dining: 0.4,
    sightseeing: 0.3,
    accommodation: 0.2,
};

const DEFAULT_SENSITIVITY = 0.5;

/**
 * Look up sensitivity for an activity type.
 * @param {string} type
 * @returns {number} sensitivity in [0, 1]
 */
function getSensitivity(type) {
    if (!type) return DEFAULT_SENSITIVITY;
    return ACTIVITY_SENSITIVITY[type.toLowerCase()] ?? DEFAULT_SENSITIVITY;
}

/**
 * Calculate Expected Disruption Cost for a single activity.
 *
 * @param {number} pDisruption       Probability of disruption 0–1 (from riskAgent)
 * @param {string} activityType      Activity type string (e.g. 'flight', 'dining')
 * @returns {{
 *   edc: number,           // 0–1
 *   sensitivity: number,   // looked-up sensitivity
 *   explanation: string
 * }}
 */
function calcEDC(pDisruption, activityType) {
    const p = clamp(pDisruption);
    const sensitivity = getSensitivity(activityType);
    const edc = clamp(p * sensitivity);

    const label = edc >= 0.6 ? 'HIGH' : edc >= 0.3 ? 'MODERATE' : 'LOW';
    const typeLabel = activityType || 'unknown';
    const recoveryNote =
        sensitivity >= 0.8
            ? ' This activity type is very hard to recover from if disrupted.'
            : sensitivity >= 0.5
                ? ' Some recovery options exist if disrupted.'
                : ' Low sensitivity — alternatives are readily available.';

    const explanation =
        `Expected Disruption Cost is ${label} (${edc.toFixed(2)}). ` +
        `P(disruption) = ${p.toFixed(2)}, ` +
        `activity type "${typeLabel}" has sensitivity ${sensitivity.toFixed(2)}.` +
        recoveryNote;

    return { edc, sensitivity, explanation };
}

/**
 * Calculate EDC for every activity in a list.
 * @param {Array<{ id: string, type?: string, pDisruption: number }>} activities
 * @returns {Array<{ activityId: string, edc: number, sensitivity: number, explanation: string }>}
 */
function calcEDCForItinerary(activities) {
    if (!Array.isArray(activities) || activities.length === 0) return [];
    return activities.map((act) => ({
        activityId: act.id,
        ...calcEDC(act.pDisruption ?? 0, act.type),
    }));
}

module.exports = {
    calcEDC,
    calcEDCForItinerary,
    getSensitivity,
    ACTIVITY_SENSITIVITY,
};
