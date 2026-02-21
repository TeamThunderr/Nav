const express = require('express');
const router = express.Router();
const intentController = require('../controllers/intent.controller');

// POST /api/intent/parse
// Body: { transcript: string }
// Returns: structured trip intent JSON
router.post('/parse', intentController.parseIntent);

module.exports = router;
