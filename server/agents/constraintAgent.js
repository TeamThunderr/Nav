// ============================================================
// constraintAgent.js — TRAVAULT Constraint Agent
// ============================================================
// Responsibility: Validate a proposed activity order against
//                 hard and soft constraints.
//
// Input:
//   proposedOrder {string[]} — ordered activity IDs
//   activities    {object[]} — activity objects with constraint metadata
//
// Output:
//   { valid: boolean, violations: Array<{ constraintId, type, message }> }
//
// Constraint types:
//   HARD — must never be violated (reorder is rejected)
//   SOFT — violation adds a penalty to the resilience score
// ============================================================

const { HARD_CONSTRAINTS, SOFT_CONSTRAINTS } = require('../../shared/constants/constraints.js');

/**
 * Validate a proposed order against all constraints.
 * @param {string[]} proposedOrder - Ordered activity IDs
 * @param {object[]} activities    - Activity objects (full, not just in window)
 * @returns {{ valid: boolean, violations: Array }}
 */
function validateConstraints(proposedOrder, activities) {
    const violations = [];

    // Build lookup map for fast access
    const activityMap = {};
    for (const a of activities) {
        activityMap[a.id] = a;
    }

    // Index of each activity in the proposed order
    const orderIndex = {};
    for (let i = 0; i < proposedOrder.length; i++) {
        orderIndex[proposedOrder[i]] = i;
    }

    // ── HARD: HC_MUST_SEE ──────────────────────────────────────────
    // Must-see activities must remain present in the proposed order
    for (const id of Object.keys(activityMap)) {
        const activity = activityMap[id];
        if (activity.mustSee && !(id in orderIndex)) {
            violations.push({
                constraintId: 'HC_MUST_SEE',
                type: 'HARD',
                message: `Must-see activity "${activity.name || id}" is missing from the proposed order`,
            });
        }
    }

    // ── HARD: HC_DEPENDENCY_ORDER ──────────────────────────────────
    // An activity with a dependsOn field must appear AFTER its prerequisite
    for (const id of proposedOrder) {
        const activity = activityMap[id];
        if (!activity) continue;
        if (activity.dependsOn) {
            const prereqId = activity.dependsOn;
            const prereqIdx = orderIndex[prereqId];
            const selfIdx = orderIndex[id];
            // If the prerequisite is in the proposed order and violates ordering
            if (prereqIdx !== undefined && prereqIdx >= selfIdx) {
                violations.push({
                    constraintId: 'HC_DEPENDENCY_ORDER',
                    type: 'HARD',
                    message: `Activity "${activity.name || id}" must come after "${(activityMap[prereqId] && activityMap[prereqId].name) || prereqId
                        }"`,
                });
            }
        }
    }

    // ── HARD: HC_FLIGHT_DEPARTURE ──────────────────────────────────
    // Activities flagged as fixedTime (flights/transport) cannot be moved
    // earlier than original; detect by comparing order position with original
    for (const id of proposedOrder) {
        const activity = activityMap[id];
        if (!activity) continue;
        if (activity.fixedTime && activity.originalIndex !== undefined) {
            const newIdx = orderIndex[id];
            if (newIdx < activity.originalIndex) {
                violations.push({
                    constraintId: 'HC_FLIGHT_DEPARTURE',
                    type: 'HARD',
                    message: `Fixed-time activity "${activity.name || id}" cannot be moved earlier`,
                });
            }
        }
    }

    // ── SOFT: SC_BUFFER_BETWEEN_ACTIVITIES ────────────────────────
    // Consecutive activities should have at least 15 min of slack
    for (let i = 0; i < proposedOrder.length - 1; i++) {
        const current = activityMap[proposedOrder[i]];
        if (current && current.slackMinutes !== undefined && current.slackMinutes < 15) {
            violations.push({
                constraintId: 'SC_BUFFER_BETWEEN_ACTIVITIES',
                type: 'SOFT',
                message: `Activity "${current.name || current.id}" has less than 15 min buffer (${current.slackMinutes} min)`,
            });
        }
    }

    // Proposal is valid only if no HARD violations exist
    const valid = violations.every((v) => v.type !== 'HARD');

    return { valid, violations };
}

module.exports = { validateConstraints };
