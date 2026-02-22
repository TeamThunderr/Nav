// ============================================================
// simulation.controller.js — TRAVAULT Demo / Judge Mode
// ============================================================
// No auth required. Uses pre-built sample itinerary.
// Runs the FULL agent pipeline so judges can see real output.
// ============================================================

const axios = require('axios');
const { calculateRisk } = require('../agents/riskAgent');
const { scoreItinerary } = require('../agents/resilienceAgent');
const { proposeReorder } = require('../agents/reorderAgent');
const { validateConstraints } = require('../agents/constraintAgent');
const { computeFatigueLoad } = require('../utils/fatigueModel');
const { calcEDCForItinerary } = require('../utils/edc');
const { buildFullSummary } = require('../utils/explainer');

const OLLAMA_URL = process.env.OLLAMA_URL;
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3';
const OLLAMA_TIMEOUT_MS = 12000;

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

// ── Helper: parse duration string → minutes ─────────────────────────────────
function parseDurationToMins(dur) {
    if (!dur) return 60;
    const m = dur.match(/(\d+(?:\.\d+)?)\s*(hr|hrs|hour|hours|min|mins)/i);
    if (!m) return 60;
    const val = parseFloat(m[1]);
    return m[2].toLowerCase().startsWith('h') ? Math.round(val * 60) : Math.round(val);
}

// ── Helper: parse 12h time string → total minutes ───────────────────────────
function timeToMinutes(t) {
    const [time, mod] = (t || '09:00 AM').split(' ');
    let [h, m] = time.split(':').map(Number);
    if (mod === 'PM' && h < 12) h += 12;
    if (mod === 'AM' && h === 12) h = 0;
    return h * 60 + (m || 0);
}

// ── Helper: total minutes → 12h string ──────────────────────────────────────
function minutesToTime(mins) {
    const clamped = Math.max(0, Math.min(mins, 23 * 60 + 59));
    const h24 = Math.floor(clamped / 60);
    const m = clamped % 60;
    const ampm = h24 < 12 ? 'AM' : 'PM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

// ── Helper: cascade start times from a given index ──────────────────────────
// activities must already have travel_mins_to_next populated (or we use 10 min default)
function cascadeTimesFrom(activities, fromIdx) {
    const result = [...activities];
    for (let i = fromIdx; i < result.length - 1; i++) {
        const curr = result[i];
        const endMins = timeToMinutes(curr.time) + parseDurationToMins(curr.duration);
        const travelBuf = curr.travel_mins_to_next ?? 10;
        result[i + 1] = { ...result[i + 1], time: minutesToTime(endMins + travelBuf) };
    }
    return result;
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/simulation/ai-replan
// Body: { activities, disruptionType, disruptionDetails, travelStyle, cityName, activeActIdx }
// ─────────────────────────────────────────────────────────────────────────────
async function aiReplan(req, res) {
    try {
        const {
            activities = [],
            disruptionType = 'unknown',
            disruptionDetails = '',
            travelStyle = 'default',
            cityName = '',
            activeActIdx = 0,
        } = req.body || {};

        if (!activities.length) {
            return res.status(400).json({ error: 'activities array is required' });
        }

        const pending = activities.slice(activeActIdx);
        const done = activities.slice(0, activeActIdx);

        // Build the activity list for the prompt — including coords for spatial optimization
        const activityList = pending.map((a, i) =>
            `${i + 1}. [${a.id}] ${a.time} | ${a.name} | ${a.category} | ${a.duration || '1 hr'} | Coords: [${a.coords?.[0]}, ${a.coords?.[1]}]`
        ).join('\n');

        const prompt = `
You are TRAVAULT Adaptive AI, a live travel assistant.

A disruption has occurred during an active trip in ${cityName || 'the current city'}.
Travel style: ${travelStyle}
Disruption type: ${disruptionType}
Details: ${disruptionDetails}

Completed activities (LOCKED, do not include in output): ${done.map(a => a.name).join(', ') || 'none'}

Upcoming activities to reorder:
${activityList}

Your task:
- Suggest the best order for the upcoming activities to minimise the impact of this disruption AND optimise the geographic route.
- Use the coordinates provided to minimize backtracking and total travel distance.
- For weather=rain or weather: put indoor activities (food, hotel) before outdoor (attraction).
- For transit_delay or late_start: keep the natural flow but acknowledge the shift.
- For crowd_report: move the crowded spot later in the day if possible.
- Priority: Keep higher-weight activities (if implied) and ensure the day ends logically.
- Give a concise human-friendly reason (1-2 sentences) and a short explanation (2-3 sentences).
- Return ONLY valid JSON. No other text.

JSON format:
{
  "reorderedIds": ["id1", "id2", ...],
  "reason": "...",
  "explanation": "...",
  "resilienceDelta": 8
}
`;

        let aiResult = null;

        // Try Ollama with a timeout
        if (OLLAMA_URL) {
            try {
                const ollamaRes = await axios.post(
                    OLLAMA_URL,
                    { model: OLLAMA_MODEL, prompt, stream: false, format: 'json' },
                    { timeout: OLLAMA_TIMEOUT_MS }
                );
                const raw = ollamaRes.data?.response;
                const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;

                // Validate the IDs are legit
                const pendingIds = new Set(pending.map(a => a.id));
                const validIds = (parsed.reorderedIds || []).filter(id => pendingIds.has(id));

                // If AI gave fewer IDs than pending, append the missing ones
                const missing = pending.map(a => a.id).filter(id => !validIds.includes(id));
                const finalIds = [...validIds, ...missing];

                aiResult = {
                    reorderedIds: finalIds,
                    reason: parsed.reason || 'AI has reordered your plan based on the disruption.',
                    explanation: parsed.explanation || 'The AI considered your disruption and optimised the schedule.',
                    resilienceDelta: typeof parsed.resilienceDelta === 'number' ? parsed.resilienceDelta : 8,
                    usedAI: true,
                };
            } catch (ollamaErr) {
                console.warn('[aiReplan] Ollama call failed, using fallback:', ollamaErr.message);
            }
        }

        // Fallback: deterministic proposeReorder on pending window
        if (!aiResult) {
            const fakeItinerary = { activities: pending };
            const firstDisruptedId = pending[0]?.id;
            const proposal = firstDisruptedId
                ? proposeReorder(fakeItinerary, firstDisruptedId, Math.min(pending.length, 4))
                : { proposedOrder: pending.map(a => a.id), reason: 'no_change' };

            aiResult = {
                reorderedIds: proposal.proposedOrder,
                reason: 'AI is unavailable — using optimised fallback plan.',
                explanation: 'The deterministic reorder agent has produced the best feasible ordering given current constraints.',
                resilienceDelta: 6,
                usedAI: false,
            };
        }

        // Build the full reordered activity list (done + reordered pending)
        const reorderedPending = aiResult.reorderedIds
            .map(id => pending.find(a => a.id === id))
            .filter(Boolean);
        const fullReordered = [...done, ...reorderedPending];

        // Cascade start times from the first pending activity
        const withCascadedTimes = activeActIdx > 0
            ? cascadeTimesFrom(fullReordered, activeActIdx)
            : cascadeTimesFrom(fullReordered, 0);

        return res.json({
            reorderedActivities: withCascadedTimes,
            pendingReorderedIds: aiResult.reorderedIds,
            reason: aiResult.reason,
            explanation: aiResult.explanation,
            resilienceDelta: aiResult.resilienceDelta,
            usedAI: aiResult.usedAI,
        });

    } catch (err) {
        console.error('[aiReplan] Error:', err);
        res.status(500).json({ error: err.message });
    }
}

/**
 * POST /api/simulation/score
 * Body: { activities: Activity[], context?: object }
 */
async function getScore(req, res) {
    try {
        const { activities = [], context = {} } = req.body || {};
        if (!activities.length) {
            return res.json({ score: 0, breakdown: [] });
        }

        // Calculate risk per activity
        const risks = activities.map((act) => calculateRisk(act, context));

        // Score the itinerary
        const { score, breakdown } = scoreItinerary({ activities }, risks);

        res.json({ score, breakdown });
    } catch (err) {
        console.error('[SimulationController] getScore Error:', err);
        res.status(500).json({ error: err.message });
    }
}

module.exports = { getSampleItinerary, runSimulation, aiReplan, getScore };
