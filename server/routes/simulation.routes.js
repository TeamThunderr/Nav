const express = require('express');
const router = express.Router();
const simulationController = require('../controllers/simulation.controller');

// POST /api/simulation/run    — run a disruption scenario on a sample itinerary
// GET  /api/simulation/sample — get a pre-built sample itinerary for demo

router.post('/run', simulationController.runSimulation);
router.get('/sample', simulationController.getSampleItinerary);
router.post('/ai-replan', simulationController.aiReplan);
router.post('/score', simulationController.getScore);

module.exports = router;
