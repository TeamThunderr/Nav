// Feedback Service — handles human Accept / Reject decisions
// Accept: commits reordered itinerary to DB
// Reject: logs rejection, keeps original order

const supabaseService = require('./supabase.service');

async function acceptReorder(itineraryId, proposedOrder) {
    // TODO: Persist proposedOrder to DB and log feedback event
    return { success: true, itineraryId, committed: proposedOrder };
}

async function rejectReorder(itineraryId) {
    // TODO: Log rejection event to DB for analytics
    return { success: true, itineraryId, action: 'rejected' };
}

module.exports = { acceptReorder, rejectReorder };
