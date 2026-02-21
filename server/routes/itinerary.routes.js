const express = require('express');
const router = express.Router();
const itineraryController = require('../controllers/itinerary.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// GET  /api/itinerary/:id      — fetch itinerary with resilience score
// POST /api/itinerary          — create new itinerary
// PUT  /api/itinerary/:id      — update itinerary

router.get('/:id', authMiddleware, itineraryController.getItinerary);
router.post('/', authMiddleware, itineraryController.createItinerary);
router.put('/:id', authMiddleware, itineraryController.updateItinerary);
router.post('/generate-plan', itineraryController.generatePlanHandler);
router.get('/city-data/:city', itineraryController.getCityDataHandler);

module.exports = router;
