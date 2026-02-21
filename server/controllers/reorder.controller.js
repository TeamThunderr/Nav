const itineraryService = require('../services/itinerary.service');
const feedbackService = require('../services/feedback.service');
const { calculateRisk } = require('../agents/riskAgent');
const { proposeReorder } = require('../agents/reorderAgent');
const { scoreItinerary } = require('../agents/resilienceAgent');

// ── Suggest Reorder ───────────────────────────────────────────

/**
 * POST /api/reorder/suggest  (and POST /api/trip/replan)
 * Orchestrates: riskAgent → reorderAgent → resilienceAgent
 * Body: { itineraryId, disruptedActivityId, context? }
 */
async function suggestReorder(req, res) {
    try {
        const { itineraryId, disruptedActivityId, context = {} } = req.body;

        if (!itineraryId || !disruptedActivityId) {
            return res.status(400).json({
                error: 'itineraryId and disruptedActivityId are required',
            });
        }

        // 1. Fetch current itinerary with live score
        const itinerary = await itineraryService.getItineraryWithScore(itineraryId, context);

        // 2. Compute risk for the disrupted activity
        const disruptedActivity = itinerary.activities.find(
            (a) => a.id === disruptedActivityId
        );
        if (!disruptedActivity) {
            return res.status(404).json({
                error: `Activity "${disruptedActivityId}" not found in itinerary`,
            });
        }
        const disruptedRisk = calculateRisk(disruptedActivity, context);

        // 3. Propose local window reorder (feasibility only — no scoring inside agent)
        const proposal = proposeReorder(itinerary, disruptedActivityId, 3);

        // 4. Score the proposed window independently
        const windowActivities = proposal.windowIds
            .map((id) => itinerary.activities.find((a) => a.id === id))
            .filter(Boolean);
        const windowRisks = windowActivities.map((a) => calculateRisk(a, context));
        const { score: proposedWindowScore, breakdown } = scoreItinerary(
            { activities: windowActivities },
            windowRisks
        );

        res.json({
            itineraryId,
            disruptedActivityId,
            disruptedRisk,
            currentScore: itinerary.resilienceScore,
            proposal: {
                proposedOrder: proposal.proposedOrder,
                windowIds: proposal.windowIds,
                reason: proposal.reason,
                proposedScore: proposedWindowScore,   // scored here in controller, not in agent
                scoreBreakdown: breakdown,
            },
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

/**
 * POST /api/trip/replan (alias for suggestReorder, trip-scoped)
 */
const replanHandler = suggestReorder;

// ── Accept / Reject ───────────────────────────────────────────

async function acceptReorder(req, res) {
    try {
        const { itineraryId, proposedOrder } = req.body;
        if (!itineraryId || !proposedOrder) {
            return res.status(400).json({
                error: 'itineraryId and proposedOrder are required',
            });
        }
        const result = await feedbackService.acceptReorder(itineraryId, proposedOrder);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

async function rejectReorder(req, res) {
    try {
        const { itineraryId } = req.body;
        if (!itineraryId) {
            return res.status(400).json({ error: 'itineraryId is required' });
        }
        const result = await feedbackService.rejectReorder(itineraryId);
        res.json(result);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

/**
 * POST /api/trip/feedback
 * Body: { itineraryId, action: 'accept'|'reject', proposedOrder? }
 */
async function feedbackHandler(req, res) {
    const { action, itineraryId, proposedOrder } = req.body;
    if (!action || !itineraryId) {
        return res.status(400).json({ error: 'itineraryId and action are required' });
    }
    if (action === 'accept') {
        req.body = { itineraryId, proposedOrder };
        return acceptReorder(req, res);
    }
    if (action === 'reject') {
        req.body = { itineraryId };
        return rejectReorder(req, res);
    }
    return res.status(400).json({ error: `Unknown action "${action}". Use "accept" or "reject"` });
}

module.exports = {
    suggestReorder,
    replanHandler,
    acceptReorder,
    rejectReorder,
    feedbackHandler,
};
