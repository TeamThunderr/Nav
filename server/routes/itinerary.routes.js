const express = require('express');
const router = express.Router();
const itineraryController = require('../controllers/itinerary.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// GET  /api/itinerary/:id      — fetch itinerary with resilience score
// POST /api/itinerary          — create new itinerary
// PUT  /api/itinerary/:id      — update itinerary

// Specific string routes must come BEFORE /:id to avoid Express treating 'generate-plan' as an id
router.post('/generate-plan', itineraryController.generatePlanHandler);
router.post('/ai-plan', itineraryController.generateAIPlanHandler);
router.get('/city-data/:city', itineraryController.getCityDataHandler);

router.get('/:id', authMiddleware, itineraryController.getItinerary);
router.post('/', authMiddleware, itineraryController.createItinerary);
router.put('/:id', authMiddleware, itineraryController.updateItinerary);

module.exports = router;
