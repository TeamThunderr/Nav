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
//   {
//     score:       number (0–100),
//     breakdown:   Array<ScoreComponent>,
//     components:  object,   // averaged sub-risks across all activities
//     explanation: object    // from explainer.js
//   }
//
// Formula (Architect spec — authoritative):
//   Per activity:
//     R_i = 100
//         - 0.30 × WeatherRisk_i
//         - 0.25 × TransitRisk_i
//         - 0.20 × CrowdRisk_i
//         - 0.15 × BacktrackingPenalty_i
//         - 0.10 × FatigueLoad_i
//
//   Final score:  R = average(R_i) across all activities  [0–100]
//
// Note: The legacy scoring.js formula (Σ[w × (1−P) × slack] / N)
// is preserved in utils/scoring.js for reorderAgent comparison.
// ============================================================

const { clamp } = require('../utils/riskFormulas');
const { explainResilienceScore } = require('../utils/explainer');

// Architect-specified deduction weights (mirror riskAgent weights)
const DEDUCTION_WEIGHTS = {
    weatherRisk: 0.30,
    transitRisk: 0.25,
    crowdRisk: 0.20,
    backtrackingPenalty: 0.15,
    fatigueLoad: 0.10,
};

/**
 * Compute resilience score for a full itinerary.
 *
 * @param {object} itinerary - Full itinerary object (with .activities array)
 * @param {Array}  risks     - Risk assessments from riskAgent
 *   Each element: { activityId, pDisruption, components, factors, explanation }
 *
 * @returns {{
 *   score:      number,
 *   breakdown:  Array<{activityId, activityName, R_i, components, explanation}>,
 *   components: object,          // averaged components across activities
 *   explanation: object          // structured explanation from explainer.js
 * }}
 */
function scoreItinerary(itinerary, risks) {
    if (!itinerary || !Array.isArray(itinerary.activities) || itinerary.activities.length === 0) {
        return {
            score: 0,
            breakdown: [],
            components: {},
            explanation: {
                headline: '⚠️ No activities found — score cannot be computed.',
                detail: 'Add activities to your itinerary to get a resilience score.',
                severity: 'WARNING',
            },
        };
    }

    // Build a quick lookup: activityId → risk object
    const riskMap = new Map((risks || []).map((r) => [r.activityId, r]));

    const breakdown = [];
    const componentSums = {
        weatherRisk: 0,
        transitRisk: 0,
        crowdRisk: 0,
        backtrackingPenalty: 0,
        fatigueLoad: 0,
    };

    for (const activity of itinerary.activities) {
        const risk = riskMap.get(activity.id) || {};
        const comp = risk.components || {};

        // R_i = 100 − Σ(weight_j × risk_j)
        const deduction =
            DEDUCTION_WEIGHTS.weatherRisk * (comp.weatherRisk ?? 0) +
            DEDUCTION_WEIGHTS.transitRisk * (comp.transitRisk ?? 0) +
            DEDUCTION_WEIGHTS.crowdRisk * (comp.crowdRisk ?? 0) +
            DEDUCTION_WEIGHTS.backtrackingPenalty * (comp.backtrackingPenalty ?? 0) +
            DEDUCTION_WEIGHTS.fatigueLoad * (comp.fatigueLoad ?? 0);

        const R_i = clamp(100 - deduction * 100, 0, 100);

        breakdown.push({
            activityId: activity.id,
            activityName: activity.name ?? activity.id,
            R_i: Math.round(R_i),
            pDisruption: risk.pDisruption ?? 0,
            components: comp,
            riskExplanation: risk.explanation ?? 'Risk data unavailable.',
        });

        // Accumulate component sums for averaging
        for (const key of Object.keys(componentSums)) {
            componentSums[key] += comp[key] ?? 0;
        }
    }

    const N = itinerary.activities.length;
    const score = Math.round(breakdown.reduce((sum, b) => sum + b.R_i, 0) / N);

    // Average components across activities (for explainer)
    const avgComponents = {};
    for (const [key, total] of Object.entries(componentSums)) {
        avgComponents[key] = Math.round((total / N) * 100) / 100;
    }

    const explanation = explainResilienceScore(score, avgComponents);

    return {
        score,
        breakdown,
        components: avgComponents,
        explanation,
    };
}

module.exports = { scoreItinerary, DEDUCTION_WEIGHTS };
