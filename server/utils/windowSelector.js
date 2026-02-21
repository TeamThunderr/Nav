// ============================================================
// windowSelector.js — Local Reorder Window Builder
// ============================================================
// Builds a bounded window of activities around a disrupted activity.
// The window is symmetric where possible (before + after).
// Activities OUTSIDE the window are never touched.
// ============================================================

/**
 * Build a local reorder window around the disrupted activity.
 * @param {object[]} activities  - Full ordered activities array
 * @param {string}   disruptedId - ID of the disrupted activity
 * @param {number}   windowSize  - Max window size (bounded)
 * @returns {object[]} Subset of activities within the window
 */
function buildWindow(activities, disruptedId, windowSize) {
    const idx = activities.findIndex((a) => a.id === disruptedId);
    if (idx === -1) return [];

    const half = Math.floor(windowSize / 2);
    const start = Math.max(0, idx - half);
    const end = Math.min(activities.length - 1, idx + half);

    return activities.slice(start, end + 1);
}

module.exports = { buildWindow };
