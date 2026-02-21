// ============================================================
// simulation.controller.js — TRAVAULT Demo / Judge Mode
// ============================================================
// No auth required. Uses pre-built sample itinerary.
// Runs the FULL agent pipeline so judges can see real output.
// ============================================================

const { calculateRisk } = require('../agents/riskAgent');
const { scoreItinerary } = require('../agents/resilienceAgent');
const { proposeReorder } = require('../agents/reorderAgent');
const { validateConstraints } = require('../agents/constraintAgent');
const { computeFatigueLoad } = require('../utils/fatigueModel');
const { calcEDCForItinerary } = require('../utils/edc');
const { buildFullSummary } = require('../utils/explainer');

/** Pre-built Goa Weekend itinerary for demo/judge mode */
const SAMPLE_ITINERARY = {
    id: 'sample-001',
    userId: 'demo-user',
    name: 'Goa Weekend Trip',
    activities: [
        { id: 'act-1', name: 'Airport Pickup', type: 'transport', startTime: '09:00', durationMin: 60, weight: 0.9, slackMinutes: 30 },
        { id: 'act-2', name: 'Hotel Check-in', type: 'accommodation', startTime: '10:30', durationMin: 30, weight: 0.8, slackMinutes: 20 },
        { id: 'act-3', name: 'Beach Lunch', type: 'dining', startTime: '12:00', durationMin: 90, weight: 0.6, slackMinutes: 60 },
        { id: 'act-4', name: 'Water Sports', type: 'adventure', startTime: '14:00', durationMin: 120, weight: 0.7, slackMinutes: 15 },
        { id: 'act-5', name: 'Sunset Cruise', type: 'sightseeing', startTime: '17:00', durationMin: 90, weight: 1.0, slackMinutes: 10 },
    ],
};

/** Sample context for the demo — simulates a stormy afternoon */
const DEMO_CONTEXT = {
    weatherSeverity: 0.75,  // stormy
    isWeatherSensitive: true,
    crowdLevel: 0.55,
    isOutdoor: true,
    actualDelayMin: 25,
    expectedDurationMin: 60,
    totalDetourMin: 15,
    tripBudgetMin: 480,
    // fatigueLoad is computed per-activity below
};

/** Sample context for the demo — simulates a stormy afternoon */
const DEMO_CONTEXT = {
    weatherSeverity: 0.75,  // stormy
    isWeatherSensitive: true,
    crowdLevel: 0.55,
    isOutdoor: true,
    actualDelayMin: 25,
    expectedDurationMin: 60,
    totalDetourMin: 15,
    tripBudgetMin: 480,
    // fatigueLoad is computed per-activity below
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

/**
 * Run the full agent pipeline on the sample itinerary.
 * POST /api/simulation/run  { disruptedActivityId: string }
 */
async function runSimulation(req, res) {
    try {
        const { disruptedActivityId = 'act-4' } = req.body || {};

        // ── Step 1: Compute fatigue across activities ────────────────
        const { fatigueLoad, breakdown: fatigueBreakdown, explanation: fatigueExplanation } =
            computeFatigueLoad(SAMPLE_ITINERARY.activities);

        // ── Step 2: Calculate risk per activity ──────────────────────
        const contextWithFatigue = { ...DEMO_CONTEXT, fatigueLoad };
        const risks = SAMPLE_ITINERARY.activities.map((act) =>
            calculateRisk(act, contextWithFatigue)
        );

        // ── Step 3: Calculate Expected Disruption Cost ───────────────
        const activitiesWithRisk = SAMPLE_ITINERARY.activities.map((act, i) => ({
            ...act,
            pDisruption: risks[i].pDisruption,
        }));
        const edcResults = calcEDCForItinerary(activitiesWithRisk);

        // ── Step 4: Score the itinerary (Architect formula) ──────────
        const { score: scoreBefore, breakdown, components, explanation } =
            scoreItinerary(SAMPLE_ITINERARY, risks);

        // ── Step 5: Propose a local reorder ─────────────────────────
        const reorderProposal = proposeReorder(SAMPLE_ITINERARY, disruptedActivityId);

        // ── Step 6: Validate constraints on proposed order ──────────
        const allActivities = SAMPLE_ITINERARY.activities;
        const constraintResult = validateConstraints(
            reorderProposal.proposedOrder,
            allActivities
        );

        // ── Step 7: Re-score after proposed reorder ─────────────────
        const reorderedItinerary = {
            ...SAMPLE_ITINERARY,
            activities: reorderProposal.proposedOrder
                .map((id) => allActivities.find((a) => a.id === id))
                .filter(Boolean),
        };
        const { score: scoreAfter } = scoreItinerary(reorderedItinerary, risks);

        // ── Step 8: Build the full explanation summary ───────────────
        const disruptedActivity = allActivities.find((a) => a.id === disruptedActivityId);
        const disruptedRisk = risks.find((r) => r.activityId === disruptedActivityId) || {};
        const disruptedEDC = edcResults.find((e) => e.activityId === disruptedActivityId) || {};

        const fullSummary = buildFullSummary({
            itineraryName: SAMPLE_ITINERARY.name,
            resilienceScore: scoreBefore,
            scoreComponents: components,
            disruptedActivity: {
                name: disruptedActivity?.name ?? disruptedActivityId,
                pDisruption: disruptedRisk.pDisruption ?? 0,
                edc: disruptedEDC.edc ?? 0,
                sensitivity: disruptedEDC.sensitivity ?? 0.5,
            },
            factorExplanations: disruptedRisk.factors ?? [],
            reorder: {
                originalOrder: allActivities.map((a) => a.name),
                proposedOrder: reorderProposal.proposedOrder
                    .map((id) => allActivities.find((a) => a.id === id)?.name ?? id),
                scoreBefore,
                scoreAfter,
                reason: reorderProposal.reason,
            },
        });

        // ── Final response ───────────────────────────────────────────
        res.json({
            itinerary: SAMPLE_ITINERARY,
            resilienceScore: scoreBefore,
            scoreAfter,
            scoreDelta: scoreAfter - scoreBefore,
            breakdown,
            risks,
            edcResults,
            fatigue: {
                fatigueLoad,
                fatigueBreakdown,
                fatigueExplanation,
            },
            reorderProposal,
            constraintResult,
            explanation: fullSummary,
        });

    } catch (err) {
        console.error('[SimulationController] Error:', err);
        res.status(500).json({ error: err.message });
    }
}

module.exports = { getSampleItinerary, runSimulation };
