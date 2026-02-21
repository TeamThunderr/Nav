// ============================================================
// resilienceAgent.js — TRAVAULT Resilience Agent
// ============================================================
// Responsibility: Compute the resilience score for an itinerary.
//
// Input:
//   itinerary {object} — full itinerary with activities array
//   risks     {Array}  — output from riskAgent per activity
//
// Output:
//   { score: number (0–100), breakdown: Array<ScoreComponent> }
//
// Formula (see docs/resilience-score.md):
//   R = Σ [ w_i × (1 - P_disruption_i) × slack_i_norm ] / N
//
// Soft constraint penalty:
//   Each soft violation on an activity reduces that activity's w_i by 10%.
// ============================================================

const { calculateResilienceScore } = require('../utils/scoring');
const { validateConstraints } = require('./constraintAgent');

/**
 * Compute resilience score for a full itinerary.
 * @param {object} itinerary - Full itinerary object with activities[]
 * @param {Array}  risks     - Risk assessments from riskAgent (one per activity)
 * @returns {{ score: number, breakdown: Array }}
 */
function scoreItinerary(itinerary, risks) {
    const activities = itinerary.activities || [];
    if (activities.length === 0) return { score: 0, breakdown: [] };

    // Build a risk map keyed by activityId for O(1) lookup
    const riskMap = {};
    for (const r of risks) {
        riskMap[r.activityId] = r;
    }

    // Check soft constraint violations to apply weight penalties
    const proposedOrder = activities.map((a) => a.id);
    const { violations } = validateConstraints(proposedOrder, activities);

    // Count soft violations per activity
    const softViolationCount = {};
    for (const v of violations) {
        if (v.type === 'SOFT') {
            // Soft violations reference the activity via message; we penalise all activities
            // equally for global soft violations. Per-activity violations are keyed separately.
            // Using a global key here since SC_BUFFER applies to consecutive pairs.
            softViolationCount['_global'] = (softViolationCount['_global'] || 0) + 1;
        }
    }

    // Build merged activity list for scoring
    const maxSlack = Math.max(...activities.map((a) => a.slackMinutes || 0), 1);

    const breakdown = activities.map((activity) => {
        const risk = riskMap[activity.id] || { pDisruption: 0.05 };
        const softPenaltyFactor = 1 - 0.10 * (softViolationCount['_global'] || 0);
        const effectiveWeight = Math.max(0, (activity.weight || 0.5) * softPenaltyFactor);
        const slackNorm = (activity.slackMinutes || 0) / maxSlack;
        const contribution = effectiveWeight * (1 - risk.pDisruption) * slackNorm;

        return {
            activityId: activity.id,
            activityName: activity.name,
            weight: activity.weight || 0.5,
            effectiveWeight: Math.round(effectiveWeight * 100) / 100,
            pDisruption: risk.pDisruption,
            slackMinutes: activity.slackMinutes || 0,
            slackNorm: Math.round(slackNorm * 100) / 100,
            contribution: Math.round(contribution * 1000) / 1000,
            riskFactors: risk.factors || [],
        };
    });

    // Use canonical scoring util
    const scoringInput = activities.map((activity, i) => ({
        weight: breakdown[i].effectiveWeight,
        pDisruption: breakdown[i].pDisruption,
        slackMinutes: activity.slackMinutes || 0,
    }));

    const score = calculateResilienceScore(scoringInput);

    return { score, breakdown };
}

module.exports = { scoreItinerary };
