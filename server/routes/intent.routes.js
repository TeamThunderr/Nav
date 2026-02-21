const express = require('express');
const router = express.Router();
const intentController = require('../controllers/intent.controller');

// POST /api/intent/parse — structured trip intent JSON
router.post('/parse', intentController.parseIntent);

// POST /api/intent/chat — free-text LLM travel conversation
router.post('/chat', intentController.chat);

// POST /api/intent/smart-plan — TRAVAULT AI v2 (clustered, weather-aware, budget-tiered, constraint-optimized)
router.post('/smart-plan', intentController.smartPlan);

// POST /api/intent/local-reorder — live disruption: only re-plans next 3 hours
router.post('/local-reorder', intentController.localReorder);

module.exports = router;



