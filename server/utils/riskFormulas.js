// ============================================================
// riskFormulas.js — TRAVAULT Sub-Risk Calculators
// ============================================================
// Each function computes ONE sub-risk component for the
// Resilience Score formula:
//
//   R = 100
//     - 0.30 × WeatherRisk
//     - 0.25 × TransitRisk
//     - 0.20 × CrowdRisk
//     - 0.15 × BacktrackingPenalty
//     - 0.10 × FatigueLoad
//
// All output values are in [0, 1].
// Missing / null context → 0 (optimistic safe default).
// ============================================================

/**
 * Clamp a value to [min, max].
 * @param {number} v
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(v, min = 0, max = 1) {
    if (typeof v !== 'number' || isNaN(v)) return min;
    return Math.max(min, Math.min(max, v));
}

// ---- 1. Weather Risk -------------------------------------------
/**
 * Calculate weather-driven disruption risk.
 *
 * Formula: WeatherRisk = clamp(severity × sensitivityMultiplier, 0, 1)
 *   sensitivityMultiplier = 1.5 if activity is weather-sensitive, else 1.0
 *
 * @param {number}  severity        0–1  (0 = clear, 1 = extreme storm)
 * @param {boolean} isSensitive     True for outdoor / transport activities
 * @returns {{ value: number, explanation: string }}
 */
function calcWeatherRisk(severity, isSensitive = false) {
    if (severity == null) {
        return { value: 0, explanation: 'Weather data unavailable — risk assumed clear (0.00).' };
    }
    const multiplier = isSensitive ? 1.5 : 1.0;
    const value = clamp(severity * multiplier);
    const label = value >= 0.7 ? 'HIGH' : value >= 0.4 ? 'MODERATE' : 'LOW';
    const sensitiveNote = isSensitive ? ' Activity is weather-sensitive (×1.5 multiplier applied).' : '';
    return {
        value,
        explanation: `Weather risk is ${label} (${value.toFixed(2)}). Severity input: ${clamp(severity).toFixed(2)}.${sensitiveNote}`,
    };
}

// ---- 2. Transit Risk -------------------------------------------
/**
 * Calculate transit delay–driven risk.
 *
 * Formula: TransitRisk = clamp(actualDelayMin / expectedDurationMin, 0, 1)
 *   A delay equal to the full expected duration = risk of 1.0.
 *
 * @param {number} actualDelayMin    Observed or forecast delay in minutes
 * @param {number} expectedDurationMin  Nominal transit duration in minutes
 * @returns {{ value: number, explanation: string }}
 */
function calcTransitRisk(actualDelayMin, expectedDurationMin) {
    if (actualDelayMin == null || expectedDurationMin == null || expectedDurationMin <= 0) {
        return { value: 0, explanation: 'Transit data unavailable — risk assumed on-time (0.00).' };
    }
    const value = clamp(actualDelayMin / expectedDurationMin);
    const label = value >= 0.7 ? 'HIGH' : value >= 0.4 ? 'MODERATE' : 'LOW';
    return {
        value,
        explanation: `Transit risk is ${label} (${value.toFixed(2)}). Delay: ${actualDelayMin} min vs expected: ${expectedDurationMin} min.`,
    };
}

// ---- 3. Crowd Risk ---------------------------------------------
/**
 * Calculate crowd-driven disruption risk.
 *
 * Formula: CrowdRisk = crowdLevel × (isOutdoor ? 0.8 : 0.6)
 *   Outdoor venues are more exposed to crowd surges.
 *
 * @param {number}  crowdLevel  0–1  (0 = empty, 1 = at capacity)
 * @param {boolean} isOutdoor   True for open-air venues / streets
 * @returns {{ value: number, explanation: string }}
 */
function calcCrowdRisk(crowdLevel, isOutdoor = false) {
    if (crowdLevel == null) {
        return { value: 0, explanation: 'Crowd data unavailable — risk assumed low (0.00).' };
    }
    const factor = isOutdoor ? 0.8 : 0.6;
    const value = clamp(crowdLevel * factor);
    const label = value >= 0.6 ? 'HIGH' : value >= 0.3 ? 'MODERATE' : 'LOW';
    const venueType = isOutdoor ? 'outdoor' : 'indoor';
    return {
        value,
        explanation: `Crowd risk is ${label} (${value.toFixed(2)}) at ${venueType} venue. Crowd level: ${clamp(crowdLevel).toFixed(2)} (factor: ×${factor}).`,
    };
}

// ---- 4. Backtracking Penalty -----------------------------------
/**
 * Calculate penalty for route inefficiencies (backtracking).
 *
 * Formula: BacktrackingPenalty = clamp(totalDetourMin / tripBudgetMin, 0, 1)
 *   A detour that consumes the full trip budget = penalty of 1.0.
 *
 * @param {number} totalDetourMin  Extra minutes wasted on backtracking
 * @param {number} tripBudgetMin   Total available trip time in minutes
 * @returns {{ value: number, explanation: string }}
 */
function calcBacktrackingPenalty(totalDetourMin, tripBudgetMin) {
    if (totalDetourMin == null || tripBudgetMin == null || tripBudgetMin <= 0) {
        return { value: 0, explanation: 'Route data unavailable — backtracking penalty assumed none (0.00).' };
    }
    if (totalDetourMin <= 0) {
        return { value: 0, explanation: 'No backtracking detected. Route is efficient (0.00).' };
    }
    const value = clamp(totalDetourMin / tripBudgetMin);
    const label = value >= 0.5 ? 'SIGNIFICANT' : value >= 0.2 ? 'MODERATE' : 'MINOR';
    return {
        value,
        explanation: `Backtracking penalty is ${label} (${value.toFixed(2)}). Detour: ${totalDetourMin} min out of ${tripBudgetMin} min budget.`,
    };
}

// ---- 5. Fatigue Load -------------------------------------------
// FatigueLoad is computed by fatigueModel.js and passed in here.
// This wrapper just validates and returns with an explanation.
/**
 * Wrap a pre-computed fatigue load value with an explanation.
 *
 * @param {number} fatigueLoad  0–1 (from fatigueModel.computeFatigueLoad)
 * @returns {{ value: number, explanation: string }}
 */
function wrapFatigueLoad(fatigueLoad) {
    if (fatigueLoad == null) {
        return { value: 0, explanation: 'Fatigue data unavailable — load assumed fresh (0.00).' };
    }
    const value = clamp(fatigueLoad);
    const label = value >= 0.7 ? 'HIGH' : value >= 0.4 ? 'MODERATE' : 'LOW';
    const advice = value >= 0.7 ? ' Consider adding a rest break.' : '';
    return {
        value,
        explanation: `Fatigue load is ${label} (${value.toFixed(2)}).${advice}`,
    };
}

module.exports = {
    calcWeatherRisk,
    calcTransitRisk,
    calcCrowdRisk,
    calcBacktrackingPenalty,
    wrapFatigueLoad,
    clamp,
};
