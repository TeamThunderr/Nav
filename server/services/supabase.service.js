// Supabase Service — ONLY place that reads/writes to the database
// No agent or controller should import @supabase/supabase-js directly.
//
// Schema (schema.sql):
//   trips        → top-level trip container (was 'itineraries' — FIXED)
//   activities   → activity rows linked to trip_id (was 'itinerary_id' — FIXED)
//   feedback     → human-in-the-loop decisions (was 'feedback_events' — FIXED)
//   risk_events  → riskAgent disruption log
//   trip_versions→ immutable snapshots on accepted reorders
//   notifications→ realtime push records

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY
);

// ── Trip (Itinerary) CRUD ─────────────────────────────────────
// Schema table: trips
// Columns: id, user_id, city_id, title, start_date, end_date,
//          status, resilience_score, is_simulation, current_version

async function getItinerary(id) {
    const { data, error } = await supabase
        .from('trips')
        .select(`
            *,
            activities (
                id, trip_id, poi_id, name, day_number, order_index,
                start_time, duration_min, slack_min, weight,
                status, hard_constraint, constraint_ids, notes, metadata
            )
        `)
        .eq('id', id)
        .single();
    if (error) throw error;

    // Normalise activity column names to camelCase for backend consistency
    if (data && data.activities) {
        data.activities = data.activities
            .sort((a, b) => (a.day_number - b.day_number) || (a.order_index - b.order_index))
            .map((a) => ({
                ...a,
                slackMinutes: a.slack_min,
                durationMin: a.duration_min,
                startTime: a.start_time,
                originalIndex: a.order_index,
            }));
    }
    return data;
}

async function createTrip(payload) {
    // payload: { title, start_date, end_date, user_id, city_id?,
    //            status?, resilience_score?, is_simulation? }
    const { data, error } = await supabase
        .from('trips')
        .insert(payload)
        .select()
        .single();
    if (error) throw error;
    return data;
}

// Back-compat alias used by itinerary.service.js
const createItinerary = createTrip;

async function updateTrip(id, payload) {
    const { data, error } = await supabase
        .from('trips')
        .update(payload)
        .eq('id', id)
        .select()
        .single();
    if (error) throw error;
    return data;
}

// Back-compat alias
const updateItinerary = updateTrip;

// ── Activities ────────────────────────────────────────────────
// Schema table: activities
// Columns: id, trip_id, name, day_number, order_index, start_time,
//          duration_min, slack_min, weight, status, hard_constraint,
//          constraint_ids, notes, metadata

async function createActivities(tripId, activities) {
    const rows = activities.map((a, i) => ({
        trip_id: tripId,
        name: a.name,
        day_number: a.day_number || 1,
        order_index: i,
        start_time: a.startTime || a.start_time || '09:00',
        duration_min: a.durationMin || a.duration_min || 60,
        slack_min: a.slackMinutes || a.slack_min || 15,
        weight: a.weight ?? 0.5,
        status: a.status || 'planned',
        hard_constraint: a.mustSee || a.fixedTime || a.hard_constraint || false,
        constraint_ids: a.constraint_ids || [],
        notes: a.notes || null,
        metadata: a.metadata || {},
    }));

    const { data, error } = await supabase
        .from('activities')
        .insert(rows)
        .select();
    if (error) throw error;
    return data;
}

/**
 * Update the order_index of activities for a trip.
 * Schema column: order_index (was sort_order — FIXED)
 * @param {string} tripId
 * @param {string[]} orderedIds - Activity IDs in new order
 */
async function updateActivitiesOrder(tripId, orderedIds) {
    const updates = orderedIds.map((activityId, index) =>
        supabase
            .from('activities')
            .update({ order_index: index })   // was sort_order — now correct
            .eq('id', activityId)
            .eq('trip_id', tripId)            // was itinerary_id — now correct
    );

    const results = await Promise.all(updates);
    const firstError = results.find((r) => r.error);
    if (firstError) throw firstError.error;

    return { updated: orderedIds.length };
}

// ── Feedback ──────────────────────────────────────────────────
// Schema table: feedback (was feedback_events — FIXED)
// Required columns: trip_id, action, proposed_order, original_order
// Optional: risk_event_id, user_id, window_ids,
//           resilience_before, resilience_after

/**
 * Log a user feedback event (accept or reject).
 * @param {string} tripId
 * @param {'accept'|'reject'} action        — schema CHECK: 'accept' | 'reject'
 * @param {string[]|null} proposedOrder     — activity IDs in proposed sequence
 * @param {object} [extras]                 — { originalOrder, windowIds, resilienceBefore, resilienceAfter }
 */
async function logFeedback(tripId, action, proposedOrder = null, extras = {}) {
    const { data, error } = await supabase
        .from('feedback')                      // was feedback_events — FIXED
        .insert({
            trip_id: tripId,                   // was itinerary_id — FIXED
            action,                            // 'accept' | 'reject' (schema CHECK constraint)
            proposed_order: proposedOrder ? JSON.stringify(proposedOrder) : null,
            original_order: extras.originalOrder ? JSON.stringify(extras.originalOrder) : null,
            window_ids: extras.windowIds || [],
            resilience_before: extras.resilienceBefore ?? null,
            resilience_after: extras.resilienceAfter ?? null,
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

// ── Risk Events ───────────────────────────────────────────────
// Schema table: risk_events
// Columns: trip_id, activity_id, event_type, severity, p_disruption,
//          description, source, raw_payload, resolved

async function logRiskEvent(tripId, activityId, risk) {
    const { data, error } = await supabase
        .from('risk_events')
        .insert({
            trip_id: tripId,
            activity_id: activityId || null,
            event_type: risk.factors?.[0] || 'manual',
            severity: risk.pDisruption > 0.7 ? 'high' : risk.pDisruption > 0.4 ? 'medium' : 'low',
            p_disruption: risk.pDisruption,
            source: 'simulation',
            raw_payload: risk,
        })
        .select()
        .single();

    if (error) {
        console.warn('[supabase.service] logRiskEvent failed:', error.message);
        return { logged: false, reason: error.message };
    }
    return { logged: true, id: data.id };
}

// ── Trip Versions (snapshots) ─────────────────────────────────
// Schema table: trip_versions
// Written on every accepted reorder for audit trail + rollback.

async function saveTripVersion(tripId, snapshot, resilienceScore, changeReason = 'reorder_accepted') {
    // Get current version number
    const { data: existing } = await supabase
        .from('trip_versions')
        .select('version_number')
        .eq('trip_id', tripId)
        .order('version_number', { ascending: false })
        .limit(1)
        .single();

    const nextVersion = (existing?.version_number || 0) + 1;

    const { data, error } = await supabase
        .from('trip_versions')
        .insert({
            trip_id: tripId,
            version_number: nextVersion,
            snapshot,
            resilience_score: resilienceScore ?? null,
            change_reason: changeReason,
        })
        .select()
        .single();

    if (error) {
        console.warn('[supabase.service] saveTripVersion failed:', error.message);
        return { saved: false, reason: error.message };
    }
    return { saved: true, version: nextVersion, id: data.id };
}

module.exports = {
    supabase,
    // Trip
    getItinerary,
    createItinerary,   // alias → createTrip
    createTrip,
    updateItinerary,   // alias → updateTrip
    updateTrip,
    // Activities
    createActivities,
    updateActivitiesOrder,
    // Feedback
    logFeedback,
    // Risk
    logRiskEvent,
    // Versions
    saveTripVersion,
};
