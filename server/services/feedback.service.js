// Feedback Service — handles human Accept / Reject decisions
// Accept: commits reordered itinerary to DB and logs event
// Reject: logs rejection event, keeps original order

const supabaseService = require('./supabase.service');

/**
 * Accept a proposed reorder — persist the new activity order and log the event.
 * @param {string}   itineraryId   - Target itinerary
 * @param {string[]} proposedOrder - Accepted activity IDs in new order
 * @returns {{ success: boolean, itineraryId: string, committed: string[], feedback: object }}
 */
async function acceptReorder(itineraryId, proposedOrder) {
    // 1. Persist activity sort order in DB
    let orderResult;
    try {
        orderResult = await supabaseService.updateActivitiesOrder(itineraryId, proposedOrder);
    } catch (err) {
        console.warn('[feedback.service] updateActivitiesOrder failed:', err.message);
        orderResult = { updated: 0, error: err.message };
    }

    // 2. Log feedback event (non-fatal)
    const feedback = await supabaseService.logFeedback(itineraryId, 'accepted', proposedOrder);

    return {
        success: true,
        itineraryId,
        committed: proposedOrder,
        orderUpdate: orderResult,
        feedback,
    };
}

/**
 * Reject a proposed reorder — log the rejection, keep original order.
 * @param {string} itineraryId - Target itinerary
 * @returns {{ success: boolean, itineraryId: string, action: string, feedback: object }}
 */
async function rejectReorder(itineraryId) {
    // Log rejection event (non-fatal)
    const feedback = await supabaseService.logFeedback(itineraryId, 'rejected', null);

    return {
        success: true,
        itineraryId,
        action: 'rejected',
        feedback,
    };
}

module.exports = { acceptReorder, rejectReorder };
