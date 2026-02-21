// ============================================================
// fatigueModel.js — TRAVAULT Fatigue / Energy Model
// ============================================================
// Tracks traveller energy over the day using accumulated activity
// intensity. Produces FatigueLoad (0–1) for use in riskFormulas.
//
// Formula:
//   EnergyBudget = 100  (full energy at day start)
//   FatigueAccumulated += durationMin × intensityFactor
//   EnergyRemaining    = EnergyBudget − FatigueAccumulated
//   FatigueLoad        = 1 − clamp(EnergyRemaining / EnergyBudget, 0, 1)
//
// intensityFactor by activity type:
//   transport     → 0.5
//   sightseeing   → 0.8
//   adventure     → 1.5
//   dining        → 0.2
//   accommodation → 0.0  (rest / check-in restores nothing but costs nothing)
//   default       → 1.0
// ============================================================

const { clamp } = require('./riskFormulas');

/** Energy budget for a full day (arbitrary unit, 1 unit = 1 minute at intensity 1.0) */
const ENERGY_BUDGET = 100;

/**
 * Intensity factor lookup per activity type.
 * Controls how quickly each activity type drains energy.
 */
const INTENSITY_FACTOR = {
    transport: 0.5,
    sightseeing: 0.8,
    adventure: 1.5,
    dining: 0.2,
    accommodation: 0.0,
    rest: -0.5,       // A deliberate rest actually reduces accumulated fatigue
};

const DEFAULT_INTENSITY = 1.0;

/**
 * Get the intensity factor for an activity type.
 * @param {string} type
 * @returns {number}
 */
function getIntensityFactor(type) {
    if (!type) return DEFAULT_INTENSITY;
    return INTENSITY_FACTOR[type.toLowerCase()] ?? DEFAULT_INTENSITY;
}

/**
 * Compute FatigueLoad for a traveller given an ordered list of activities
 * completed so far in the day.
 *
 * @param {Array<{ durationMin: number, type?: string, name?: string }>} activities
 *   Activities in chronological order (completed or upcoming in the window).
 * @returns {{
 *   fatigueLoad: number,        // 0–1
 *   energyRemaining: number,    // 0–100
 *   fatigueAccumulated: number, // raw fatigue units
 *   breakdown: Array<{ name: string, type: string, contribution: number }>,
 *   explanation: string
 * }}
 */
function computeFatigueLoad(activities) {
    if (!Array.isArray(activities) || activities.length === 0) {
        return {
            fatigueLoad: 0,
            energyRemaining: ENERGY_BUDGET,
            fatigueAccumulated: 0,
            breakdown: [],
            explanation: 'No activities logged yet. Traveller is fully rested (Fatigue Load: 0.00).',
        };
    }

    const breakdown = [];
    let fatigueAccumulated = 0;

    for (const act of activities) {
        const dur = typeof act.durationMin === 'number' ? act.durationMin : 0;
        const factor = getIntensityFactor(act.type);
        const contribution = dur * factor;
        fatigueAccumulated += contribution;

        breakdown.push({
            name: act.name || act.id || 'Unknown',
            type: act.type || 'default',
            durationMin: dur,
            intensityFactor: factor,
            contribution: Math.round(contribution * 10) / 10,
        });
    }

    // Fatigue cannot go below 0 (rest activities can only bring it back to 0)
    fatigueAccumulated = Math.max(0, fatigueAccumulated);

    const energyRemaining = Math.max(0, ENERGY_BUDGET - fatigueAccumulated);
    const fatigueLoad = clamp(1 - energyRemaining / ENERGY_BUDGET);

    // Generate plain-English explanation
    const label = fatigueLoad >= 0.7 ? 'HIGH' : fatigueLoad >= 0.4 ? 'MODERATE' : 'LOW';
    const restAdvice = fatigueLoad >= 0.7
        ? ' A rest break is strongly recommended before the next intensive activity.'
        : fatigueLoad >= 0.4
            ? ' Monitor energy levels — a short break may help.'
            : ' Energy levels are healthy.';

    const highCostActivities = breakdown
        .filter((a) => a.contribution >= 20)
        .map((a) => `${a.name} (${a.contribution} units)`)
        .join(', ');

    const explanation =
        `Fatigue load is ${label} (${fatigueLoad.toFixed(2)}). ` +
        `Energy remaining: ${energyRemaining.toFixed(0)} / ${ENERGY_BUDGET} units.` +
        (highCostActivities ? ` High-cost activities: ${highCostActivities}.` : '') +
        restAdvice;

    return {
        fatigueLoad,
        energyRemaining,
        fatigueAccumulated,
        breakdown,
        explanation,
    };
}

module.exports = {
    computeFatigueLoad,
    getIntensityFactor,
    ENERGY_BUDGET,
    INTENSITY_FACTOR,
};
