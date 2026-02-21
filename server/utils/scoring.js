// ============================================================
// scoring.js — Resilience Score Formula (Pure Function)
// ============================================================
// Formula (see docs/resilience-score.md):
//   R = Σ [ w_i × (1 - P_disruption_i) × slack_i ] / N
//
// Where:
//   w_i            = importance weight of activity i (0–1)
//   P_disruption_i = probability of disruption from riskAgent (0–1)
//   slack_i        = time buffer after activity i (minutes, normalised)
//   N              = total activities in the scoring window
// ============================================================

/**
 * Calculate resilience score for a set of activities.
 * @param {Array<{ weight: number, pDisruption: number, slackMinutes: number }>} activities
 * @returns {number} Resilience score 0–100
 */
function calculateResilienceScore(activities) {
    if (!activities || activities.length === 0) return 0;

    const N = activities.length;
    const maxSlack = Math.max(...activities.map((a) => a.slackMinutes), 1);

    const sum = activities.reduce((acc, a) => {
        const slackNorm = a.slackMinutes / maxSlack; // normalise to 0–1
        return acc + a.weight * (1 - a.pDisruption) * slackNorm;
    }, 0);

    return Math.round((sum / N) * 100);
}

module.exports = { calculateResilienceScore };
