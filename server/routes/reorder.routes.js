const express = require('express');
const router = express.Router();
const reorderController = require('../controllers/reorder.controller');
const { authMiddleware } = require('../middleware/auth.middleware');

// POST /api/reorder/suggest      — trigger reorder suggestion for a disrupted activity
// POST /api/reorder/accept       — accept proposed reorder (commit to DB)
// POST /api/reorder/reject       — reject proposed reorder (keep original)

router.post('/suggest', authMiddleware, reorderController.suggestReorder);
router.post('/accept', authMiddleware, reorderController.acceptReorder);
router.post('/reject', authMiddleware, reorderController.rejectReorder);

module.exports = router;
