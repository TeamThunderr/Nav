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
//   { activityId: string, pDisruption: number (0–1), factors: string[] }
//
// Model:
//   Base risk: 0.05
//   + weather  : rain → +0.30 | storm → +0.50 | cloudy → +0.10
//   + traffic  : heavy → +0.20 | moderate → +0.10
//   + crowd    : peak hours (12–14 or 18–20) → +0.15
//   → capped at 1.0
// ============================================================

/**
 * Parse "HH:MM" or ISO 8601 to hour number.
 * @param {string} timeStr
 * @returns {number} hour (0–23) or -1 if unparseable
 */
function parseHour(timeStr) {
  if (!timeStr) return -1;
  // ISO 8601: "2024-03-15T14:30:00Z"
  if (timeStr.includes('T')) {
    return new Date(timeStr).getHours();
  }
  // "HH:MM"
  const parts = timeStr.split(':');
  if (parts.length >= 2) return parseInt(parts[0], 10);
  return -1;
}

/**
 * Calculate disruption probability for a single activity.
 * @param {object} activity - The activity object from the itinerary
 * @param {object} context  - Environmental context (weather, traffic, timeOfDay)
 * @returns {{ activityId: string, pDisruption: number, factors: string[] }}
 */
function calculateRisk(activity, context = {}) {
  const factors = [];
  let p = 0.05; // base disruption probability

  const weather = (context.weather || '').toLowerCase();
  const traffic = (context.traffic || '').toLowerCase();

  // ── Weather risk ──────────────────────────────────────────────
  if (weather === 'storm') {
    p += 0.50;
    factors.push('severe_weather_storm');
  } else if (weather === 'rain') {
    p += 0.30;
    factors.push('weather_rain');
  } else if (weather === 'cloudy') {
    p += 0.10;
    factors.push('weather_cloudy');
  }

  // ── Traffic / transit risk ────────────────────────────────────
  if (traffic === 'heavy') {
    p += 0.20;
    factors.push('traffic_heavy');
  } else if (traffic === 'moderate') {
    p += 0.10;
    factors.push('traffic_moderate');
  }

  // ── Crowd / peak-hour risk ────────────────────────────────────
  const hour = parseHour(context.timeOfDay || activity.startTime);
  if (hour !== -1 && ((hour >= 12 && hour < 14) || (hour >= 18 && hour < 20))) {
    p += 0.15;
    factors.push('crowd_peak_hours');
  }

  // ── Activity-specific risk boost ─────────────────────────────
  // Outdoor activities are inherently more weather-sensitive
  if (activity.outdoor === true && weather && weather !== 'clear') {
    p += 0.10;
    factors.push('outdoor_activity_weather_sensitive');
  }

  // Cap at 1.0
  p = Math.min(1.0, Math.round(p * 100) / 100);

  return {
    activityId: activity.id,
    pDisruption: p,
    factors,
  };
}

module.exports = { calculateRisk };
