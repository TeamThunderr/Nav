// Supabase Service — ONLY place that reads/writes to the database
// No agent or controller should import @supabase/supabase-js directly.

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY
);

// ── Itinerary CRUD ────────────────────────────────────────────

async function getItinerary(id) {
    const { data, error } = await supabase
        .from('itineraries')
        .select('*, activities(*)')
        .eq('id', id)
        .single();
    if (error) throw error;
    return data;
}

async function createItinerary(payload) {
    const { data, error } = await supabase
        .from('itineraries')
        .insert(payload)
        .select()
        .single();
    if (error) throw error;
    return data;
}

async function updateItinerary(id, payload) {
    const { data, error } = await supabase
        .from('itineraries')
        .update(payload)
        .eq('id', id)
        .select()
        .single();
    if (error) throw error;
    return data;
}

// ── Activity Order ────────────────────────────────────────────

/**
 * Update the sort order of activities for an itinerary.
 * Expects the activities table to have a `sort_order` column.
 * @param {string} itineraryId
 * @param {string[]} orderedIds - Activity IDs in new order
 */
async function updateActivitiesOrder(itineraryId, orderedIds) {
    // Update each activity's sort_order in sequence
    const updates = orderedIds.map((activityId, index) =>
        supabase
            .from('activities')
            .update({ sort_order: index })
            .eq('id', activityId)
            .eq('itinerary_id', itineraryId)
    );

    const results = await Promise.all(updates);
    const firstError = results.find((r) => r.error);
    if (firstError) throw firstError.error;

    return { updated: orderedIds.length };
}

// ── Feedback Events ───────────────────────────────────────────

/**
 * Log a user feedback event (accept or reject).
 * @param {string} itineraryId
 * @param {'accepted'|'rejected'} action
 * @param {string[]|null} proposedOrder - The order that was accepted/rejected
 */
async function logFeedback(itineraryId, action, proposedOrder = null) {
    const { data, error } = await supabase
        .from('feedback_events')
        .insert({
            itinerary_id: itineraryId,
            action,
            proposed_order: proposedOrder,
            created_at: new Date().toISOString(),
        })
        .select()
        .single();

    if (error) {
        // Non-fatal: feedback logging should not break the main flow
        console.warn('[supabase.service] logFeedback failed:', error.message);
        return { logged: false, reason: error.message };
    }
    return { logged: true, id: data.id };
}

module.exports = {
    supabase,
    getItinerary,
    createItinerary,
    updateItinerary,
    updateActivitiesOrder,
    logFeedback,
};
