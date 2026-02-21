// ============================================================
// riskAgent.js — TRAVAULT Risk Agent
// ============================================================
// Responsibility: Calculate disruption probability per activity.
//
// Input:
//   activity {object} — single itinerary activity
//   context  {object} — weather, traffic, time-of-day signals
//
// Output:
//   { activityId: string, pDisruption: number (0–1), factors: string[] }
// ============================================================

/**
 * Calculate disruption probability for a single activity.
 * @param {object} activity - The activity object from the itinerary
 * @param {object} context - Environmental context (weather, traffic, etc.)
 * @returns {{ activityId: string, pDisruption: number, factors: string[] }}
 */
function calculateRisk(activity, context) {
  // TODO: Implement probabilistic risk model
  // Stub returns neutral risk
  return {
    activityId: activity.id,
    pDisruption: 0.1,
    factors: [],
  };
}

module.exports = { calculateRisk };
