const reorderService = require('../services/itinerary.service');
const feedbackService = require('../services/feedback.service');

async function suggestReorder(req, res) {
    try {
        const { itineraryId, disruptedActivityId } = req.body;
        // TODO: Orchestrate riskAgent → reorderAgent → constraintAgent
        res.json({ message: 'Reorder suggestion stub', itineraryId, disruptedActivityId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

async function acceptReorder(req, res) {
    try {
        const { itineraryId, proposedOrder } = req.body;
        const result = await feedbackService.acceptReorder(itineraryId, proposedOrder);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

async function rejectReorder(req, res) {
    try {
        const { itineraryId } = req.body;
        const result = await feedbackService.rejectReorder(itineraryId);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

module.exports = { suggestReorder, acceptReorder, rejectReorder };
