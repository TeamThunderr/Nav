// ============================================================
// preferenceEngine.js — TRAVAULT Preference Learning Engine
// ============================================================
// Implements the Architect's learning rule:
//
//   NewWeight = OldWeight + α × Feedback
//
// Where:
//   OldWeight  = current preference weight for a [userId, category]
//   α          = learning rate (0.05 — conservative, prevents thrashing)
//   Feedback   = +1 (user accepted reorder) | −1 (user rejected)
//   NewWeight  = clamped to [0.0, 1.0]
//
// Storage: In-memory Map keyed by userId.
// Design note: Structured for easy swap to Supabase persistence.
//
// Categories tracked (mirrors activity types + general preferences):
//   'adventure', 'dining', 'sightseeing', 'transport', 'accommodation'
//   'reorder_accept'  — general openness to reordering
//   default weight    = 0.5 (neutral starting point)
// ============================================================

const { clamp } = require('./riskFormulas');

/** Conservative learning rate — one accept/reject shifts weight by 5% */
const LEARNING_RATE = 0.05;

/** Starting weight for all unknown preferences */
const DEFAULT_WEIGHT = 0.5;

/** Accepted feedback values */
const FEEDBACK = {
    ACCEPT: +1,
    REJECT: -1,
};

/**
 * In-memory preference store.
 * Structure: Map<userId, Map<category, weight>>
 * @type {Map<string, Map<string, number>>}
 */
const store = new Map();

/**
 * Get (or initialise) the preference map for a user.
 * @param {string} userId
 * @returns {Map<string, number>}
 */
function getUserMap(userId) {
    if (!store.has(userId)) {
        store.set(userId, new Map());
    }
    return store.get(userId);
}

/**
 * Retrieve the current weight for a user+category pair.
 * @param {string} userId
 * @param {string} category
 * @returns {number} weight in [0, 1]
 */
function getWeight(userId, category) {
    const weights = getUserMap(userId);
    return weights.get(category) ?? DEFAULT_WEIGHT;
}

/**
 * Get all stored weights for a user.
 * @param {string} userId
 * @returns {Object.<string, number>}  Plain object for JSON serialisation
 */
function getWeights(userId) {
    const weights = getUserMap(userId);
    if (weights.size === 0) return { _note: 'No preferences learned yet — all weights at default (0.5).' };
    return Object.fromEntries(weights);
}

/**
 * Apply the learning rule:
 *   NewWeight = clamp(OldWeight + α × Feedback, 0, 1)
 *
 * @param {string}  userId    Traveller identifier
 * @param {string}  category  Activity type or preference category being updated
 * @param {number}  feedback  +1 (accept) or −1 (reject)
 * @param {number}  [alpha]   Override learning rate (defaults to LEARNING_RATE)
 * @returns {{
 *   userId: string,
 *   category: string,
 *   oldWeight: number,
 *   newWeight: number,
 *   delta: number,
 *   explanation: string
 * }}
 */
function updateWeight(userId, category, feedback, alpha = LEARNING_RATE) {
    if (!userId || !category) {
        throw new Error('preferenceEngine.updateWeight: userId and category are required.');
    }

    const validFeedback = [FEEDBACK.ACCEPT, FEEDBACK.REJECT];
    if (!validFeedback.includes(feedback)) {
        throw new Error(`preferenceEngine.updateWeight: feedback must be +1 or −1, got ${feedback}.`);
    }

    const weights = getUserMap(userId);
    const oldWeight = weights.get(category) ?? DEFAULT_WEIGHT;
    const delta = alpha * feedback;
    const newWeight = clamp(oldWeight + delta);

    weights.set(category, newWeight);

    const action = feedback === FEEDBACK.ACCEPT ? 'accepted' : 'rejected';
    const direction = feedback === FEEDBACK.ACCEPT ? 'increased' : 'decreased';
    const convergenceNote =
        newWeight >= 0.95
            ? ' Weight near ceiling — strong preference established.'
            : newWeight <= 0.05
                ? ' Weight near floor — strong aversion established.'
                : '';

    const explanation =
        `Preference updated: You ${action} this reorder. ` +
        `Weight for "${category}" ${direction} by ${Math.abs(delta).toFixed(3)} ` +
        `(${oldWeight.toFixed(3)} → ${newWeight.toFixed(3)}, α=${alpha}).` +
        convergenceNote;

    return {
        userId,
        category,
        oldWeight,
        newWeight,
        delta,
        explanation,
    };
}

/**
 * Batch-update weights for multiple categories at once.
 * Useful when a reorder affects several activity types.
 *
 * @param {string}   userId
 * @param {string[]} categories  Activity types involved in the reorder
 * @param {number}   feedback    +1 or −1
 * @returns {Array<ReturnType<updateWeight>>}
 */
function updateWeightBatch(userId, categories, feedback) {
    if (!Array.isArray(categories) || categories.length === 0) return [];
    return categories.map((cat) => updateWeight(userId, cat, feedback));
}

/**
 * Reset all preferences for a user (e.g., "Start Fresh" button).
 * @param {string} userId
 * @returns {{ explanation: string }}
 */
function resetWeights(userId) {
    store.delete(userId);
    return { explanation: `All preferences for user "${userId}" have been reset to defaults (0.5).` };
}

module.exports = {
    updateWeight,
    updateWeightBatch,
    getWeight,
    getWeights,
    resetWeights,
    LEARNING_RATE,
    DEFAULT_WEIGHT,
    FEEDBACK,
};
