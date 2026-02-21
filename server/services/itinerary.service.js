// Itinerary Service — orchestrates agents and DB access
// This is the ONLY place that calls multiple agents in sequence.

const supabaseService = require('./supabase.service');
const { calculateRisk } = require('../agents/riskAgent');
const { scoreItinerary } = require('../agents/resilienceAgent');
const { validateConstraints } = require('../agents/constraintAgent');

// ── Fetch + Score ─────────────────────────────────────────────

/**
 * Fetch an itinerary from DB and attach a live resilience score.
 * @param {string} id - Itinerary ID
 * @param {object} [context] - Risk context (weather, traffic, etc.)
 */
async function getItineraryWithScore(id, context = {}) {
    const itinerary = await supabaseService.getItinerary(id);
    if (!itinerary) throw new Error('Itinerary not found');

    const risks = itinerary.activities.map((a) => calculateRisk(a, context));
    const { score, breakdown } = scoreItinerary(itinerary, risks);

    return { ...itinerary, resilienceScore: score, scoreBreakdown: breakdown };
}

// ── Create ─────────────────────────────────────────────────────

/**
 * Generate a new itinerary with deterministic scheduling.
 * Activities are scheduled sequentially: each starts after the previous
 * activity's duration + slackMinutes.
 *
 * @param {object} payload - { name, date, userId, activities[] }
 * @returns {object} Saved itinerary + initial resilience score
 */
async function generateItinerary(payload) {
    const { name, date, userId, activities = [] } = payload;

    if (!name || !date) {
        throw new Error('Itinerary must have a name and date');
    }

    // ── Deterministic scheduling ──────────────────────────────────
    // Parse a base start time (default 09:00 if not provided)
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
        // Advance cursor: duration + slack
        cursor = addMinutes(cursor, scheduled.durationMin + scheduled.slackMinutes);
        return scheduled;
    });

    // ── Constraint check before persisting ────────────────────────
    const proposedOrder = scheduledActivities.map((a) => a.id);
    const { valid, violations } = validateConstraints(proposedOrder, scheduledActivities);

    const hardViolations = violations.filter((v) => v.type === 'HARD');
    if (!valid || hardViolations.length > 0) {
        throw new Error(
            `Itinerary violates hard constraints: ${hardViolations
                .map((v) => v.message)
                .join('; ')}`
        );
    }

    // ── Persist ────────────────────────────────────────────────────
    const dbPayload = {
        name,
        date,
        user_id: userId || null,
        activities: scheduledActivities,
    };

    const saved = await supabaseService.createItinerary(dbPayload);

    // ── Initial resilience score ───────────────────────────────────
    const risks = scheduledActivities.map((a) => calculateRisk(a, {}));
    const { score, breakdown } = scoreItinerary({ activities: scheduledActivities }, risks);

    return {
        ...saved,
        activities: scheduledActivities,
        resilienceScore: score,
        scoreBreakdown: breakdown,
        constraintWarnings: violations.filter((v) => v.type === 'SOFT'),
    };
}

// ── Update ─────────────────────────────────────────────────────

async function createItinerary(data) {
    return supabaseService.createItinerary(data);
}

async function updateItinerary(id, data) {
    return supabaseService.updateItinerary(id, data);
}

module.exports = {
    getItineraryWithScore,
    generateItinerary,
    createItinerary,
    updateItinerary,
};
