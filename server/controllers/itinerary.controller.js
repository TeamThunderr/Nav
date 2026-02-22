const itineraryService = require('../services/itinerary.service');
const aiPlannerService = require('../services/ai-planner.service');

// ── Standard CRUD ─────────────────────────────────────────────

async function getItinerary(req, res) {
    try {
        const { id } = req.params;
        const context = req.query; // optional ?weather=rain&traffic=heavy
        const result = await itineraryService.getItineraryWithScore(id, context);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

async function createItinerary(req, res) {
    try {
        const result = await itineraryService.createItinerary(req.body);
        res.status(201).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

async function updateItinerary(req, res) {
    try {
        const { id } = req.params;
        const result = await itineraryService.updateItinerary(id, req.body);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

// ── Trip-scoped handlers (POST /trip/create, POST /trip/confirm) ──

/**
 * POST /api/trip/create
 * Body: { name, date, userId?, startTime?, activities[] }
 * Deterministically schedules activities and stores the itinerary.
 */
async function createTripHandler(req, res) {
    try {
        const result = await itineraryService.generateItinerary(req.body);
        res.status(201).json(result);
    } catch (err) {
        if (err.message.includes('hard constraint')) {
            return res.status(422).json({ error: err.message });
        }
        res.status(500).json({ error: err.message });
    }
}

/**
 * POST /api/trip/confirm
 * Body: { itineraryId }
 * Fetches the stored itinerary with its resilience score (confirmation step).
 */
async function confirmTripHandler(req, res) {
    try {
        const { itineraryId } = req.body;
        if (!itineraryId) {
            return res.status(400).json({ error: 'itineraryId is required' });
        }
        const result = await itineraryService.getItineraryWithScore(itineraryId);
        res.json({ confirmed: true, itinerary: result });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

async function generatePlanHandler(req, res) {
    try {
        const result = await itineraryService.generatePlanFromIntent(req.body);
        res.status(200).json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

/**
 * POST /api/itinerary/ai-plan
 * Body: full user profile from TripWizard
 * Uses Ollama to generate a personalized itinerary with budget/pace/type rules.
 */
async function generateAIPlanHandler(req, res) {
    try {
        if (!req.body.destination) {
            return res.status(400).json({ error: 'destination is required' });
        }
        const result = await aiPlannerService.generateAIPlan(req.body);
        res.status(200).json(result);
    } catch (err) {
        console.error('[itinerary.controller/ai-plan]', err.message);
        res.status(500).json({ error: err.message || 'AI plan generation failed' });
    }
}

async function getCityDataHandler(req, res) {
    try {
        const { city } = req.params;
        const result = await itineraryService.getCityData(city);
        if (!result) return res.status(404).json({ error: 'City not found' });
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

module.exports = {
    getItinerary,
    createItinerary,
    updateItinerary,
    createTripHandler,
    confirmTripHandler,
    generatePlanHandler,
    getCityDataHandler,
    generateAIPlanHandler,
};
