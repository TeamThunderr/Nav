// Feedback Service — handles human Accept / Reject decisions
// Accept: commits reordered trip activities to DB and logs event
// Reject: logs rejection event, keeps original order
//
// Schema: feedback table CHECK constraint → action IN ('accept', 'reject')

const supabaseService = require('./supabase.service');

/**
 * Accept a proposed reorder — persist the new activity order and log the event.
 * Also saves a trip_version snapshot for audit trail.
 *
 * @param {string}   tripId          - Target trip
 * @param {string[]} proposedOrder   - Accepted activity IDs in new order
 * @param {object}   [extras]        - { originalOrder, windowIds, resilienceBefore, resilienceAfter }
 */
async function acceptReorder(tripId, proposedOrder, extras = {}) {
    // 1. Persist new activity order to DB (order_index column)
    let orderResult;
    try {
        orderResult = await supabaseService.updateActivitiesOrder(tripId, proposedOrder);
    } catch (err) {
        console.warn('[feedback.service] updateActivitiesOrder failed:', err.message);
        orderResult = { updated: 0, error: err.message };
    }

    // 2. Save a trip version snapshot (non-fatal)
    try {
        await supabaseService.saveTripVersion(
            tripId,
            { orderedIds: proposedOrder },
            extras.resilienceAfter ?? null,
            'reorder_accepted'
        );
    } catch (err) {
        console.warn('[feedback.service] saveTripVersion failed:', err.message);
    }

    // 3. Log feedback event — action must be 'accept' per schema CHECK
    const feedback = await supabaseService.logFeedback(tripId, 'accept', proposedOrder, extras);

    return {
        success: true,
        tripId,
        committed: proposedOrder,
        orderUpdate: orderResult,
        feedback,
    };
}

/**
 * Reject a proposed reorder — log the rejection, keep original order.
 * @param {string}   tripId        - Target trip
 * @param {string[]} [proposedOrder] - The rejected order (for audit)
 * @param {object}   [extras]      - { originalOrder, windowIds, resilienceBefore }
 */
async function rejectReorder(tripId, proposedOrder = null, extras = {}) {
    // Log rejection event — action must be 'reject' per schema CHECK
    const feedback = await supabaseService.logFeedback(tripId, 'reject', proposedOrder, extras);

    return {
        success: true,
        tripId,
        action: 'reject',
        feedback,
    };
}

module.exports = { acceptReorder, rejectReorder };
