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
 * @param {object[]} activities    - Activity objects
 * @returns {{ valid: boolean, violations: Array }}
 */
function validateConstraints(proposedOrder, activities) {
    // TODO: Implement hard + soft constraint checks
    return {
        valid: true,
        violations: [],
    };
}

module.exports = { validateConstraints };
