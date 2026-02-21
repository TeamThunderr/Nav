// ============================================================
// reorderAgent.js — TRAVAULT Reorder Agent
// ============================================================
// Responsibility: Propose a locally reordered activity window
//                 when a disruption is detected.
//
// Input:
//   itinerary      {object} — full itinerary
//   disruptedId    {string} — activity ID that is disrupted
//   windowSize     {number} — max activities to consider (default: 3)
//
// Output:
//   { proposedOrder: string[], windowIds: string[], reason: string }
//
// Architecture rules (strictly enforced):
//   - reorderAgent = feasibility engine ONLY (constraint validation)
//   - NO scoring, NO ranking, NO calls to resilienceAgent
//   - Returns the FIRST permutation that passes all HARD constraints
//   - Soft constraint violations are acceptable and do NOT invalidate
//   - If no permutation satisfies hard constraints → returns original order
//   - Must NOT reshuffle activities outside the window
//   - Must-see activities are never removed (enforced by constraintAgent)
// ============================================================

const WINDOW_SIZE = 3;
const { buildWindow } = require('../utils/windowSelector');
const { validateConstraints } = require('./constraintAgent');

/**
 * Generate all permutations of an array (natural generation order).
 * For window size 3: max 6 permutations — O(1) bounded.
 * @param {Array} arr
 * @returns {Array[]} All permutations
 */
function permutations(arr) {
    if (arr.length <= 1) return [arr];
    const result = [];
    for (let i = 0; i < arr.length; i++) {
        const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
        for (const perm of permutations(rest)) {
            result.push([arr[i], ...perm]);
        }
    }
    return result;
}

/**
 * Propose a reordered activity window around the disrupted activity.
 * Returns the FIRST permutation that passes all hard constraints.
 * Scoring and ranking are handled by the controller layer, not here.
 *
 * @param {object} itinerary   - Full itinerary with activities[]
 * @param {string} disruptedId - ID of the disrupted activity
 * @param {number} windowSize  - Local window size (default: WINDOW_SIZE)
 * @returns {{ proposedOrder: string[], windowIds: string[], reason: string }}
 */
function proposeReorder(itinerary, disruptedId, windowSize = WINDOW_SIZE) {
    const activities = itinerary.activities || [];

    // Build local window centered on the disrupted activity
    const window = buildWindow(activities, disruptedId, windowSize);

    if (window.length === 0) {
        return {
            proposedOrder: activities.map((a) => a.id),
            windowIds: [],
            reason: `Activity "${disruptedId}" not found in itinerary`,
        };
    }

    const windowIds = window.map((a) => a.id);

    // Generate all permutations of the window (natural order)
    const allPerms = permutations(windowIds);

    // Iterate in natural generation order — return FIRST hard-valid permutation
    for (const perm of allPerms) {
        const { valid } = validateConstraints(perm, activities);
        // valid === true means no HARD violations (soft violations are acceptable)
        if (valid) {
            const isOriginalOrder = perm.join(',') === windowIds.join(',');
            return {
                proposedOrder: perm,
                windowIds,
                reason: isOriginalOrder
                    ? 'original_order_is_first_valid_permutation'
                    : `reordered_window_first_hard_valid_permutation`,
            };
        }
    }

    // No permutation satisfies hard constraints — return original order
    return {
        proposedOrder: windowIds,
        windowIds,
        reason: 'no_valid_permutation_found',
    };
}

module.exports = { proposeReorder, WINDOW_SIZE };
