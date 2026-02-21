// Simulation controller — powers demo/judge mode
// No auth required. Uses pre-built sample itineraries.

const { calculateRisk } = require('../agents/riskAgent');
const { proposeReorder } = require('../agents/reorderAgent');
const { scoreItinerary } = require('../agents/resilienceAgent');

const SAMPLE_ITINERARY = {
    id: 'sample-001',
    name: 'Goa Weekend Trip',
    activities: [
        {
            id: 'act-1',
            name: 'Airport Pickup',
            startTime: '09:00',
            durationMin: 60,
            weight: 0.9,
            slackMinutes: 30,
            outdoor: false,
        },
        {
            id: 'act-2',
            name: 'Hotel Check-in',
            startTime: '10:30',
            durationMin: 30,
            weight: 0.8,
            slackMinutes: 20,
            outdoor: false,
        },
        {
            id: 'act-3',
            name: 'Beach Lunch',
            startTime: '12:00',
            durationMin: 90,
            weight: 0.6,
            slackMinutes: 60,
            outdoor: true,
        },
        {
            id: 'act-4',
            name: 'Water Sports',
            startTime: '14:00',
            durationMin: 120,
            weight: 0.7,
            slackMinutes: 15,
            outdoor: true,
        },
        {
            id: 'act-5',
            name: 'Sunset Cruise',
            startTime: '17:00',
            durationMin: 90,
            weight: 1.0,
            slackMinutes: 10,
            outdoor: true,
            mustSee: true,  // Cannot be removed — highest weight, must-see
        },
    ],
};

async function getSampleItinerary(req, res) {
    // Compute initial resilience score for the sample
    const risks = SAMPLE_ITINERARY.activities.map((a) => calculateRisk(a, {}));
    const { score, breakdown } = scoreItinerary(SAMPLE_ITINERARY, risks);

    res.json({
        ...SAMPLE_ITINERARY,
        resilienceScore: score,
        scoreBreakdown: breakdown,
    });
}

async function runSimulation(req, res) {
    try {
        const { disruptedActivityId, context = {} } = req.body;

        if (!disruptedActivityId) {
            return res.status(400).json({ error: 'disruptedActivityId is required' });
        }

        // 1. Compute current risks for all activities
        const currentRisks = SAMPLE_ITINERARY.activities.map((a) =>
            calculateRisk(a, context)
        );
        const { score: currentScore, breakdown: currentBreakdown } = scoreItinerary(
            SAMPLE_ITINERARY,
            currentRisks
        );

        // 2. Find the disrupted activity
        const disruptedActivity = SAMPLE_ITINERARY.activities.find(
            (a) => a.id === disruptedActivityId
        );
        if (!disruptedActivity) {
            return res.status(404).json({
                error: `Activity "${disruptedActivityId}" not found in SAMPLE_ITINERARY`,
                availableIds: SAMPLE_ITINERARY.activities.map((a) => a.id),
            });
        }

        const disruptedRisk = calculateRisk(disruptedActivity, context);

        // 3. Run reorderAgent on the sample itinerary (feasibility only — no scoring inside agent)
        const proposal = proposeReorder(SAMPLE_ITINERARY, disruptedActivityId, 3);

        // 4. Score the proposed window
        const windowActivities = proposal.windowIds
            .map((id) => SAMPLE_ITINERARY.activities.find((a) => a.id === id))
            .filter(Boolean);
        const proposedRisks = windowActivities.map((a) => calculateRisk(a, context));
        const { score: proposedScore, breakdown: proposedBreakdown } = scoreItinerary(
            { activities: windowActivities },
            proposedRisks
        );

        res.json({
            itinerary: {
                ...SAMPLE_ITINERARY,
                resilienceScore: currentScore,
                scoreBreakdown: currentBreakdown,
            },
            disruption: {
                activityId: disruptedActivityId,
                activityName: disruptedActivity.name,
                risk: disruptedRisk,
            },
            proposal: {
                proposedOrder: proposal.proposedOrder,
                windowIds: proposal.windowIds,
                reason: proposal.reason,
                currentScore,
                proposedScore,
                scoreBreakdown: proposedBreakdown,
            },
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

module.exports = { getSampleItinerary, runSimulation };
