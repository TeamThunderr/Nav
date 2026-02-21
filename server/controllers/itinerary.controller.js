const itineraryService = require('../services/itinerary.service');

async function getItinerary(req, res) {
    try {
        const { id } = req.params;
        const result = await itineraryService.getItineraryWithScore(id);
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

module.exports = { getItinerary, createItinerary, updateItinerary };
