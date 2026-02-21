// Itinerary Service — orchestrates agents and DB access
// This is the ONLY place that calls multiple agents in sequence.
//
// Schema alignment:
//   - DB table is 'trips' (supabase.service maps this; we use getItinerary/createTrip aliases)
//   - Activity rows are inserted separately via createActivities()
//   - Column names are normalised to camelCase by supabase.service on read

const supabaseService = require('./supabase.service');
const { calculateRisk } = require('../agents/riskAgent');
const { scoreItinerary } = require('../agents/resilienceAgent');
const { validateConstraints } = require('../agents/constraintAgent');

// ── Fetch + Score ─────────────────────────────────────────────

/**
 * Fetch a trip from DB and attach a live resilience score.
 * @param {string} id - Trip ID
 * @param {object} [context] - Risk context (weather, traffic, etc.)
 */
async function getItineraryWithScore(id, context = {}) {
    const itinerary = await supabaseService.getItinerary(id);
    if (!itinerary) throw new Error('Trip not found');

    const risks = itinerary.activities.map((a) => calculateRisk(a, context));
    const { score, breakdown } = scoreItinerary(itinerary, risks);

    return { ...itinerary, resilienceScore: score, scoreBreakdown: breakdown };
}

// ── Create ─────────────────────────────────────────────────────

/**
 * Generate a new trip with deterministic scheduling.
 * Activities are scheduled sequentially: each starts after the previous
 * activity's duration + slackMinutes.
 *
 * Schema:
 *   - Trip row → trips table (title, start_date, end_date, user_id, status)
 *   - Activity rows → activities table (trip_id, name, order_index, start_time, etc.)
 *
 * @param {object} payload - { name, date, userId, activities[], startTime? }
 * @returns {object} Saved trip + activities + initial resilience score
 */
async function generateItinerary(payload) {
    const { name, date, userId, activities = [] } = payload;

    if (!name || !date) {
        throw new Error('Trip must have a name and date');
    }

    // ── Deterministic scheduling ──────────────────────────────────
    let cursor = payload.startTime || '09:00';

    function addMinutes(timeStr, minutes) {
        const [h, m] = timeStr.split(':').map(Number);
        const total = h * 60 + m + minutes;
        const newH = Math.floor(total / 60) % 24;
        const newM = total % 60;
        return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
    }

    const scheduledActivities = activities.map((a, index) => {
        const scheduled = {
            ...a,
            id: a.id || `act-${Date.now()}-${index}`,
            startTime: cursor,
            weight: a.weight ?? 0.5,
            slackMinutes: a.slackMinutes ?? 15,
            durationMin: a.durationMin ?? 60,
            originalIndex: index,
        };
        cursor = addMinutes(cursor, scheduled.durationMin + scheduled.slackMinutes);
        return scheduled;
    });

    // ── Constraint check before persisting ────────────────────────
    const proposedOrder = scheduledActivities.map((a) => a.id);
    const { valid, violations } = validateConstraints(proposedOrder, scheduledActivities);

    const hardViolations = violations.filter((v) => v.type === 'HARD');
    if (!valid || hardViolations.length > 0) {
        throw new Error(
            `Trip violates hard constraints: ${hardViolations.map((v) => v.message).join('; ')}`
        );
    }

    // ── Persist trip row ───────────────────────────────────────────
    const tripPayload = {
        title: name,
        start_date: date,
        end_date: date,          // single-day default; multi-day trips pass end_date separately
        user_id: userId || null,
        status: 'draft',
    };
    const savedTrip = await supabaseService.createTrip(tripPayload);

    // ── Persist activity rows ──────────────────────────────────────
    const savedActivities = await supabaseService.createActivities(savedTrip.id, scheduledActivities);

    // ── Initial resilience score ───────────────────────────────────
    const risks = scheduledActivities.map((a) => calculateRisk(a, {}));
    const { score, breakdown } = scoreItinerary({ activities: scheduledActivities }, risks);

    return {
        ...savedTrip,
        activities: savedActivities,
        resilienceScore: score,
        scoreBreakdown: breakdown,
        constraintWarnings: violations.filter((v) => v.type === 'SOFT'),
    };
}

// ── Update ─────────────────────────────────────────────────────

async function createItinerary(data) {
    return supabaseService.createTrip(data);
}

async function updateItinerary(id, data) {
    return supabaseService.updateTrip(id, data);
}

module.exports = {
    getItineraryWithScore,
    generateItinerary,
    createItinerary,
    updateItinerary,
};
