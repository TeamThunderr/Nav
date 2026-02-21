// ============================================================
// explainer.js — TRAVAULT Decision Explanation Generator
// ============================================================
// Single source-of-truth for all human-readable explanation text.
// No business logic lives here — only text generation.
//
// Functions:
//   explainResilienceScore  — "Your trip resilience is 72/100 because..."
//   explainRisk             — per-activity risk paragraph
//   explainEDC              — per-activity expected cost paragraph
//   explainReorder          — reorder proposal rationale
//   explainFeedback         — preference update confirmation
//   buildFullSummary        — combines all of the above into one object
// ============================================================

/**
 * Generate a resilience score summary.
 *
 * @param {number} score  Resilience score 0–100
 * @param {{
 *   weatherRisk: number,
 *   transitRisk: number,
 *   crowdRisk: number,
 *   backtrackingPenalty: number,
 *   fatigueLoad: number
 * }} components  Individual risk components (0–1 each)
 * @returns {{ headline: string, detail: string, severity: 'OK' | 'WARNING' | 'CRITICAL' }}
 */
function explainResilienceScore(score, components = {}) {
    const severity = score >= 70 ? 'OK' : score >= 45 ? 'WARNING' : 'CRITICAL';

    const banners = {
        OK: '✅ Itinerary looks resilient.',
        WARNING: '⚠️ Some risk factors are elevated.',
        CRITICAL: '🚨 High disruption risk — consider reordering.',
    };

    const headline = `${banners[severity]} Resilience Score: ${score} / 100`;

    // Identify the top drag on the score
    const weights = {
        weatherRisk: 0.30,
        transitRisk: 0.25,
        crowdRisk: 0.20,
        backtrackingPenalty: 0.15,
        fatigueLoad: 0.10,
    };
    const labels = {
        weatherRisk: 'Weather risk',
        transitRisk: 'Transit delays',
        crowdRisk: 'Crowd levels',
        backtrackingPenalty: 'Route backtracking',
        fatigueLoad: 'Traveller fatigue',
    };

    // Compute weighted contributions and sort
    const drags = Object.entries(weights)
        .map(([key, w]) => ({
            key,
            label: labels[key],
            impact: (components[key] ?? 0) * w * 100,
        }))
        .filter((d) => d.impact > 1)
        .sort((a, b) => b.impact - a.impact);

    const topDrag = drags[0];
    const mainDragNote = topDrag
        ? ` Main drag: ${topDrag.label} is costing ~${topDrag.impact.toFixed(1)} points.`
        : ' No single dominant risk factor.';

    const detail = `Score computed from 5 weighted risk factors.${mainDragNote}`;

    return { headline, detail, severity, components, drags };
}

/**
 * Generate a per-activity risk explanation paragraph.
 *
 * @param {string} activityName
 * @param {number} pDisruption  0–1
 * @param {string[]} factorExplanations  Explanation strings from riskFormulas.js
 * @returns {string}
 */
function explainRisk(activityName, pDisruption, factorExplanations = []) {
    const pct = Math.round(pDisruption * 100);
    const label = pDisruption >= 0.7 ? 'HIGH' : pDisruption >= 0.4 ? 'MODERATE' : 'LOW';
    const factors = factorExplanations.length
        ? `\n  • ${factorExplanations.join('\n  • ')}`
        : ' No significant individual risk factors detected.';

    return (
        `Risk assessment for "${activityName}": ${label} (${pct}% chance of disruption).` +
        factors
    );
}

/**
 * Generate a per-activity Expected Disruption Cost explanation.
 *
 * @param {string} activityName
 * @param {number} edc          0–1
 * @param {number} pDisruption  0–1
 * @param {number} sensitivity  0–1
 * @returns {string}
 */
function explainEDC(activityName, edc, pDisruption, sensitivity) {
    const label = edc >= 0.6 ? 'HIGH' : edc >= 0.3 ? 'MODERATE' : 'LOW';
    const impact =
        sensitivity >= 0.8
            ? 'very difficult to recover from'
            : sensitivity >= 0.5
                ? 'moderately recoverable'
                : 'easily substituted';

    return (
        `Expected Disruption Cost for "${activityName}": ${label} (EDC = ${edc.toFixed(2)}). ` +
        `P(disruption) = ${pDisruption.toFixed(2)}, activity sensitivity = ${sensitivity.toFixed(2)} — ${impact}.`
    );
}

/**
 * Generate a reorder proposal explanation.
 *
 * @param {string}   disruptedActivityName  Name of the disrupted activity
 * @param {string[]} originalOrder          Activity names in original order
 * @param {string[]} proposedOrder          Activity names in proposed order
 * @param {number}   scoreBefore            Resilience score before reorder
 * @param {number}   scoreAfter             Resilience score after proposed reorder
 * @param {string}   [reason]               Optional agent-level reason string
 * @returns {{ headline: string, detail: string, scoreImpact: string }}
 */
function explainReorder(
    disruptedActivityName,
    originalOrder,
    proposedOrder,
    scoreBefore,
    scoreAfter,
    reason = ''
) {
    const delta = scoreAfter - scoreBefore;
    const improvement = delta > 0 ? `+${delta.toFixed(0)}` : `${delta.toFixed(0)}`;
    const verdict = delta > 0 ? '✅ Improvement' : delta === 0 ? '↔ Neutral' : '⚠️ Slight decrease';

    const headline =
        `Reorder proposed because "${disruptedActivityName}" is at risk of disruption.`;

    const orderChange = originalOrder.length
        ? `Original order: ${originalOrder.join(' → ')}. Proposed: ${proposedOrder.join(' → ')}.`
        : `Proposed order: ${proposedOrder.join(' → ')}.`;

    const detail =
        `${orderChange}` +
        (reason ? ` Reason: ${reason}` : '');

    const scoreImpact = `${verdict}: Resilience score ${scoreBefore} → ${scoreAfter} (${improvement} points).`;

    return { headline, detail, scoreImpact };
}

/**
 * Generate a preference update confirmation message.
 *
 * @param {{
 *   userId: string,
 *   category: string,
 *   oldWeight: number,
 *   newWeight: number,
 *   delta: number,
 *   explanation: string
 * }} updateResult  Return value from preferenceEngine.updateWeight
 * @returns {string}
 */
function explainFeedback(updateResult) {
    // The preferenceEngine already builds a good explanation string.
    // This wrapper adds emoji for UI display.
    const emoji = updateResult.delta > 0 ? '👍' : '👎';
    return `${emoji} ${updateResult.explanation}`;
}

/**
 * Build a complete, structured summary object for a disruption event.
 * This is what the frontend and logs receive.
 *
 * @param {{
 *   itineraryName: string,
 *   resilienceScore: number,
 *   scoreComponents: object,
 *   disruptedActivity: { name: string, pDisruption: number, edc: number, sensitivity: number },
 *   factorExplanations: string[],
 *   reorder: { originalOrder: string[], proposedOrder: string[], scoreBefore: number, scoreAfter: number, reason: string },
 *   preferenceUpdate?: object
 * }} ctx
 * @returns {{
 *   resilienceHeadline: string,
 *   resilienceDetail: string,
 *   severity: string,
 *   riskParagraph: string,
 *   edcParagraph: string,
 *   reorderHeadline: string,
 *   reorderDetail: string,
 *   scoreImpact: string,
 *   preferenceNote?: string,
 *   generatedAt: string
 * }}
 */
function buildFullSummary(ctx) {
    const {
        itineraryName,
        resilienceScore,
        scoreComponents,
        disruptedActivity,
        factorExplanations,
        reorder,
        preferenceUpdate,
    } = ctx;

    const { headline: resilienceHeadline, detail: resilienceDetail, severity } =
        explainResilienceScore(resilienceScore, scoreComponents);

    const riskParagraph = explainRisk(
        disruptedActivity.name,
        disruptedActivity.pDisruption,
        factorExplanations
    );

    const edcParagraph = explainEDC(
        disruptedActivity.name,
        disruptedActivity.edc,
        disruptedActivity.pDisruption,
        disruptedActivity.sensitivity
    );

    const { headline: reorderHeadline, detail: reorderDetail, scoreImpact } = explainReorder(
        disruptedActivity.name,
        reorder.originalOrder,
        reorder.proposedOrder,
        reorder.scoreBefore,
        reorder.scoreAfter,
        reorder.reason
    );

    const preferenceNote = preferenceUpdate
        ? explainFeedback(preferenceUpdate)
        : undefined;

    return {
        itineraryName,
        resilienceHeadline,
        resilienceDetail,
        severity,
        riskParagraph,
        edcParagraph,
        reorderHeadline,
        reorderDetail,
        scoreImpact,
        ...(preferenceNote && { preferenceNote }),
        generatedAt: new Date().toISOString(),
    };
}

module.exports = {
    explainResilienceScore,
    explainRisk,
    explainEDC,
    explainReorder,
    explainFeedback,
    buildFullSummary,
};
