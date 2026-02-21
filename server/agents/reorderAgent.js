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
// Rules:
//   - Must NOT reshuffle activities outside the window
//   - Must pass constraintAgent validation before returning
//   - Must increase or maintain resilience score
// ============================================================

const WINDOW_SIZE = 3; // Max activities in local reorder window
const { buildWindow } = require('../utils/windowSelector');
const { validateConstraints } = require('./constraintAgent');

/**
 * Propose a reordered activity window around the disrupted activity.
 * @param {object} itinerary   - Full itinerary
 * @param {string} disruptedId - ID of the disrupted activity
 * @param {number} windowSize  - Local window size (default: WINDOW_SIZE)
 * @returns {{ proposedOrder: string[], windowIds: string[], reason: string }}
 */
function proposeReorder(itinerary, disruptedId, windowSize = WINDOW_SIZE) {
    // TODO: Implement local window reorder logic
    const window = buildWindow(itinerary.activities, disruptedId, windowSize);

    return {
        proposedOrder: window.map((a) => a.id),
        windowIds: window.map((a) => a.id),
        reason: 'Stub — reorder not yet implemented',
    };
}

module.exports = { proposeReorder, WINDOW_SIZE };
