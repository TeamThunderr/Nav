const express = require('express');
const router = express.Router();
const intentController = require('../controllers/intent.controller');

// POST /api/intent/parse
// Body: { transcript: string }
// Returns: structured trip intent JSON
router.post('/parse', intentController.parseIntent);

// POST /api/intent/chat
// Body: { message: string, context?: object }
// Returns: { reply: string }  — free-text LLM response for casual conversation
router.post('/chat', intentController.chat);

module.exports = router;

