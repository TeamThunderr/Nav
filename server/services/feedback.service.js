// ============================================================
// feedback.service.js — TRAVAULT Feedback Service
// ============================================================
// Handles human Accept / Reject decisions on reorder proposals.
//
//  Accept → commits reordered itinerary to DB + updates preferences
//  Reject → logs rejection + penalises relevant preference weights
// ============================================================

const supabaseService = require('./supabase.service');
const { updateWeightBatch, FEEDBACK } = require('../utils/preferenceEngine');
const { explainFeedback } = require('../utils/explainer');

/**
 * Commit a reorder proposal the user has accepted.
 * Also updates preference weights positively for activity types involved.
 *
 * @param {string}   itineraryId   Target itinerary
 * @param {string[]} proposedOrder Ordered activity IDs to commit
 * @param {object}   [opts]        Optional metadata
 * @param {string}   [opts.userId]          User making the decision
 * @param {string[]} [opts.activityTypes]   Types of activities in the reorder window
 * @returns {Promise<{
 *   success: boolean,
 *   itineraryId: string,
 *   committed: string[],
 *   preferenceUpdates: Array,
 *   explanations: string[]
 * }>}
 */
async function acceptReorder(itineraryId, proposedOrder, opts = {}) {
    const { userId = 'anonymous', activityTypes = [] } = opts;

    // 1. Persist the new order to DB
    // TODO: uncomment when Supabase schema includes activity ordering
    // await supabaseService.updateItinerary(itineraryId, { activityOrder: proposedOrder });

    // 2. Log a feedback event for analytics
    // await supabaseService.logFeedbackEvent({ itineraryId, action: 'accept', proposedOrder, userId });

    // 3. Update preference weights — positive signal for all activity types in window
    const preferenceUpdates = updateWeightBatch(userId, activityTypes, FEEDBACK.ACCEPT);

    // Also update the general reorder-acceptance preference
    const generalUpdate = require('../utils/preferenceEngine').updateWeight(
        userId, 'reorder_accept', FEEDBACK.ACCEPT
    );
    preferenceUpdates.push(generalUpdate);

    const explanations = preferenceUpdates.map((u) => explainFeedback(u));

    return {
        success: true,
        itineraryId,
        committed: proposedOrder,
        preferenceUpdates,
        explanations,
    };
}

/**
 * Log a rejection and penalise relevant preference weights.
 *
 * @param {string}   itineraryId
 * @param {object}   [opts]
 * @param {string}   [opts.userId]
 * @param {string[]} [opts.activityTypes]
 * @returns {Promise<{
 *   success: boolean,
 *   itineraryId: string,
 *   action: string,
 *   preferenceUpdates: Array,
 *   explanations: string[]
 * }>}
 */
async function rejectReorder(itineraryId, opts = {}) {
    const { userId = 'anonymous', activityTypes = [] } = opts;

    // 1. Log rejection event for analytics
    // await supabaseService.logFeedbackEvent({ itineraryId, action: 'reject', userId });

    // 2. Negative preference signal for all activity types in window
    const preferenceUpdates = updateWeightBatch(userId, activityTypes, FEEDBACK.REJECT);

    // Also update the general reorder-acceptance preference
    const generalUpdate = require('../utils/preferenceEngine').updateWeight(
        userId, 'reorder_accept', FEEDBACK.REJECT
    );
    preferenceUpdates.push(generalUpdate);

    const explanations = preferenceUpdates.map((u) => explainFeedback(u));

    return {
        success: true,
        itineraryId,
        action: 'rejected',
        preferenceUpdates,
        explanations,
    };
}

module.exports = { acceptReorder, rejectReorder };
