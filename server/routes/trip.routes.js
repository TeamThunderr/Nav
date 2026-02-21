// ============================================================
// trip.routes.js — TRAVAULT Trip API
// ============================================================
// POST /api/trip/create    — generate + store a new itinerary
// POST /api/trip/confirm   — confirm and score a stored itinerary
// POST /api/trip/replan    — suggest local reorder for a disruption
// POST /api/trip/feedback  — accept or reject a proposed reorder
// ============================================================

const express = require('express');
const router = express.Router();
const itineraryController = require('../controllers/itinerary.controller');
const reorderController = require('../controllers/reorder.controller');

// No auth middleware on trip routes — can be added later
router.post('/create', itineraryController.createTripHandler);
router.post('/confirm', itineraryController.confirmTripHandler);
router.post('/replan', reorderController.replanHandler);
router.post('/feedback', reorderController.feedbackHandler);

module.exports = router;
