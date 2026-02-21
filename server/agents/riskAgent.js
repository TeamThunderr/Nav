// ============================================================
// riskAgent.js — TRAVAULT Risk Agent
// ============================================================
// Responsibility: Calculate disruption probability per activity.
//
// Input:
//   activity {object} — single itinerary activity
//   context  {object} — weather, traffic, time-of-day signals
//                       (mocked / optional — safe when absent)
//
// Output:
//   {
//     activityId:   string,
//     pDisruption:  number (0–1),
//     factors:      string[],       // human-readable sub-risk explanations
//     components:   object,         // individual risk values for breakdown UI
//     explanation:  string          // one combined paragraph
//   }
//
// Formula (Architect spec):
//   P(disruption) = 0.30 × WeatherRisk
//                 + 0.25 × TransitRisk
//                 + 0.20 × CrowdRisk
//                 + 0.15 × BacktrackingPenalty
//                 + 0.10 × FatigueLoad
// ============================================================

const {
  calcWeatherRisk,
  calcTransitRisk,
  calcCrowdRisk,
  calcBacktrackingPenalty,
  wrapFatigueLoad,
  clamp,
} = require('../utils/riskFormulas');

// Architect-specified weights for P(disruption) composition
const RISK_WEIGHTS = {
  weather: 0.30,
  transit: 0.25,
  crowd: 0.20,
  backtracking: 0.15,
  fatigue: 0.10,
};

/**
 * Calculate disruption probability for a single activity.
 *
 * @param {object} activity - The activity object from the itinerary
 *   Expected fields: id, name, type, durationMin, slackMinutes, weight
 *
 * @param {object} context  - Environmental context signals
 *   Expected fields (all optional — missing → 0 risk with explanation note):
 *     weatherSeverity    {number}  0–1
 *     isWeatherSensitive {boolean}
 *     actualDelayMin     {number}  minutes of current delay
 *     expectedDurationMin{number}  nominal travel time in minutes
 *     crowdLevel         {number}  0–1
 *     isOutdoor          {boolean}
 *     totalDetourMin     {number}  extra minutes from backtracking
 *     tripBudgetMin      {number}  total trip time in minutes
 *     fatigueLoad        {number}  0–1 from fatigueModel (pre-computed)
 *
 * @returns {{
 *   activityId:  string,
 *   pDisruption: number,
 *   components:  object,
 *   factors:     string[],
 *   explanation: string
 * }}
 */
function calculateRisk(activity, context = {}) {
  // ---- Compute each sub-risk -----------------------------------
  const weather = calcWeatherRisk(
    context.weatherSeverity,
    context.isWeatherSensitive ?? isWeatherSensitiveType(activity.type)
  );

  const transit = calcTransitRisk(
    context.actualDelayMin,
    context.expectedDurationMin ?? activity.durationMin
  );

  const crowd = calcCrowdRisk(
    context.crowdLevel,
    context.isOutdoor ?? isOutdoorType(activity.type)
  );

  const backtracking = calcBacktrackingPenalty(
    context.totalDetourMin,
    context.tripBudgetMin
  );

  const fatigue = wrapFatigueLoad(context.fatigueLoad);

  // ---- Weighted composite P(disruption) -----------------------
  const pDisruption = clamp(
    RISK_WEIGHTS.weather * weather.value +
    RISK_WEIGHTS.transit * transit.value +
    RISK_WEIGHTS.crowd * crowd.value +
    RISK_WEIGHTS.backtracking * backtracking.value +
    RISK_WEIGHTS.fatigue * fatigue.value
  );

  // ---- Collect sub-risk explanations --------------------------
  const factors = [
    `[Weather ×${RISK_WEIGHTS.weather}] ${weather.explanation}`,
    `[Transit ×${RISK_WEIGHTS.transit}] ${transit.explanation}`,
    `[Crowd ×${RISK_WEIGHTS.crowd}] ${crowd.explanation}`,
    `[Route ×${RISK_WEIGHTS.backtracking}] ${backtracking.explanation}`,
    `[Fatigue ×${RISK_WEIGHTS.fatigue}] ${fatigue.explanation}`,
  ];

  const pLabel = pDisruption >= 0.7 ? 'HIGH' : pDisruption >= 0.4 ? 'MODERATE' : 'LOW';
  const explanation =
    `Activity "${activity.name ?? activity.id}" — disruption probability: ` +
    `${pLabel} (${(pDisruption * 100).toFixed(0)}%). ` +
    `Largest contributor: ${topContributor(weather, transit, crowd, backtracking, fatigue, RISK_WEIGHTS)}.`;

  return {
    activityId: activity.id,
    pDisruption,
    components: {
      weatherRisk: weather.value,
      transitRisk: transit.value,
      crowdRisk: crowd.value,
      backtrackingPenalty: backtracking.value,
      fatigueLoad: fatigue.value,
    },
    factors,
    explanation,
  };
}

// ---- Helpers ------------------------------------------------------

/** Activity types that have elevated sensitivity to weather */
const WEATHER_SENSITIVE_TYPES = new Set(['adventure', 'sightseeing', 'transport', 'flight']);

function isWeatherSensitiveType(type) {
  return type ? WEATHER_SENSITIVE_TYPES.has(type.toLowerCase()) : false;
}

/** Activity types that take place outdoors */
const OUTDOOR_TYPES = new Set(['adventure', 'sightseeing', 'dining']); // assumes outdoor dining too

function isOutdoorType(type) {
  return type ? OUTDOOR_TYPES.has(type.toLowerCase()) : false;
}

/**
 * Identify the sub-risk with the largest weighted contribution.
 */
function topContributor(weather, transit, crowd, backtracking, fatigue, weights) {
  const entries = [
    { name: 'Weather', value: weather.value * weights.weather },
    { name: 'Transit', value: transit.value * weights.transit },
    { name: 'Crowd', value: crowd.value * weights.crowd },
    { name: 'Backtracking', value: backtracking.value * weights.backtracking },
    { name: 'Fatigue', value: fatigue.value * weights.fatigue },
  ];
  const top = entries.reduce((best, e) => (e.value > best.value ? e : best), entries[0]);
  return `${top.name} (${(top.value * 100).toFixed(0)}% contribution)`;
}

module.exports = { calculateRisk, RISK_WEIGHTS };
