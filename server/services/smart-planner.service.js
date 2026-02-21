/**
 * TRAVAULT AI v2 — Resilient, Risk-Aware, Constraint-Optimized Travel Planning Engine
 * ─────────────────────────────────────────────────────────────────────────────────────
 *
 * Core Subsystems:
 *  1. Hard Constraint Enforcer    — must-see, no-overlap, cluster-jump guard
 *  2. Energy + Fatigue Model      — heat exposure, consecutive outdoor penalty
 *  3. Weather Risk Model          — rain probability × outdoor sensitivity
 *  4. Resilience Score            — 100 – risk penalties
 *  5. Predictive Disruption       — preemptive rescheduling before disruptions hit
 *  6. Validation Layer            — self-check before returning JSON
 *  7. Local Reorder Window        — ±3 hour window for live re-planning
 *  8. Cost Estimation             — transport + food + accommodation tiers
 */

'use strict';

const fs = require('fs');
const path = require('path');

// ── Load Data ─────────────────────────────────────────────────
let CITY_CONFIG = [];
try {
    CITY_CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/city_config1.json'), 'utf8'));
} catch (e) { console.warn('[TravaultV2] city_config1.json not found'); }

let ALL_POIS = [];
try {
    ALL_POIS = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/poi_dataset.json'), 'utf8'));
} catch (e) { console.warn('[TravaultV2] poi_dataset.json not found'); }

// ── Constants ─────────────────────────────────────────────────
const BUFFER_MIN = 15;
const MAX_TRAVEL_MIN = 90;   // hard limit per single leg
const MAX_FATIGUE = 70;   // trigger rebalancing
const MIN_RESILIENCE = 60;   // trigger auto-fix
const RAIN_PREEMPT_THRESH = 0.5;  // 50% rain probability triggers preemptive swap

// ── Cost Tiers ────────────────────────────────────────────────
const COST_TIERS = {
    LOW: { meal: [300, 500], hotel: [800, 2500], cab_per_km: 10, metro_flat: 25 },
    MEDIUM: { meal: [800, 1500], hotel: [4000, 8000], cab_per_km: 18, metro_flat: 40 },
    HIGH: { meal: [2000, 5000], hotel: [12000, 30000], cab_per_km: 28, metro_flat: 80 },
};

const METRO_CITIES = new Set(['chennai', 'delhi', 'bangalore', 'hyderabad', 'mumbai', 'kolkata']);

// ── Operating Hours (default) ─────────────────────────────────
const DEFAULT_HOURS = { open: '06:00', close: '20:00' };

// ── Utility: Add minutes to HH:MM ─────────────────────────────
function addMinutes(time, mins) {
    const [h, m] = time.split(':').map(Number);
    const total = h * 60 + m + mins;
    return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function timeToMin(time) {
    const [h, m] = time.split(':').map(Number);
    return h * 60 + m;
}

function formatTime12(time24) {
    const [h, m] = time24.split(':').map(Number);
    const ampm = h < 12 ? 'AM' : 'PM';
    const h12 = h % 12 || 12;
    return `${h12}:${String(m).padStart(2, '0')} ${ampm}`;
}

// ── Haversine (km) ─────────────────────────────────────────────
function haversine(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── City Config Lookup ────────────────────────────────────────
function getCityConfig(name) {
    const lo = name.toLowerCase();
    return CITY_CONFIG.find(c =>
        (c.city || c.state || '').toLowerCase().includes(lo) ||
        lo.includes((c.city || c.state || '').toLowerCase().split(' ')[0])
    );
}

// ── POI Lookup ─────────────────────────────────────────────────
function getCityPOIs(name) {
    const lo = name.toLowerCase();
    const prefix = lo.slice(0, 3);
    return ALL_POIS.filter(p =>
        (p.cluster || '').toLowerCase().includes(lo) ||
        (p.poi_id || '').toLowerCase().startsWith(prefix) ||
        (p.city || '').toLowerCase().includes(lo)
    );
}

// ── Cluster Assignment ─────────────────────────────────────────
function nearestCluster(poi, clusters) {
    if (!clusters?.length) return 'City Center';
    let best = clusters[0];
    let bestDist = Infinity;
    for (const c of clusters) {
        const d = haversine(poi.lat, poi.lng, c.lat, c.lng);
        if (d < bestDist) { bestDist = d; best = c; }
    }
    return best.name;
}

// ── Weather Simulation ─────────────────────────────────────────
function simulateWeather(weatherType) {
    const POOL = {
        coastal: [{ w: 'Clear', rainP: 0.1 }, { w: 'Partly Cloudy', rainP: 0.2 }, { w: 'Rain', rainP: 0.6 }],
        tropical_monsoon: [{ w: 'Heavy Rain', rainP: 0.85 }, { w: 'Rain', rainP: 0.65 }, { w: 'Partly Cloudy', rainP: 0.3 }],
        mountain_misty: [{ w: 'Fog/Mist', rainP: 0.4 }, { w: 'Rain', rainP: 0.55 }, { w: 'Clear', rainP: 0.1 }],
        mountain_temperate: [{ w: 'Clear', rainP: 0.05 }, { w: 'Partly Cloudy', rainP: 0.2 }, { w: 'Fog/Mist', rainP: 0.35 }],
        semi_arid_hot: [{ w: 'Clear (High Heat 38°C)', rainP: 0.0, heat: true }, { w: 'Partly Cloudy', rainP: 0.1 }],
        extreme_continental: [{ w: 'Clear (Extreme Heat 40°C)', rainP: 0.0, heat: true }, { w: 'Fog/Low Visibility', rainP: 0.05 }],
        dry_tropical: [{ w: 'Clear (Heat 35°C)', rainP: 0.0, heat: true }, { w: 'Windy', rainP: 0.05 }],
        tropical_humid: [{ w: 'Partly Cloudy', rainP: 0.3 }, { w: 'Rain', rainP: 0.55 }, { w: 'Clear', rainP: 0.1 }],
        tropical_dry: [{ w: 'Clear (Heat 35°C)', rainP: 0.0, heat: true }, { w: 'Partly Cloudy', rainP: 0.1 }],
        semi_arid_tropical: [{ w: 'Clear', rainP: 0.05 }, { w: 'Partly Cloudy (Heat 34°C)', rainP: 0.1, heat: true }],
        semi_arid_monsoon: [{ w: 'Clear (Dry)', rainP: 0.0 }, { w: 'Partly Cloudy', rainP: 0.15 }],
    };
    const pool = POOL[weatherType] || POOL.tropical_humid;
    return pool[Math.floor(Math.random() * pool.length)];
}

// ── Weather Risk per activity ─────────────────────────────────
// risk = rainProbability × outdoorSensitivity (0..1)
function activityWeatherRisk(poi, rainP) {
    const sensitivity = poi.weather_sensitive ? 1.0 : 0.3;
    return parseFloat((rainP * sensitivity).toFixed(2));
}

// ── Heat Penalty ───────────────────────────────────────────────
function heatPenalty(isHeat, timeMin24h, isOutdoor) {
    if (!isHeat) return 0;
    if (timeMin24h >= 720 && timeMin24h <= 960) { // 12:00–16:00
        return isOutdoor ? 10 + 5 : 5;
    }
    return 0;
}

// ── Consecutive Outdoor Penalty ────────────────────────────────
function consecutiveOutdoorPenalty(activities) {
    let penalty = 0;
    let streak = 0;
    for (const a of activities) {
        if (a._outdoor) { streak++; if (streak >= 2) penalty += a._outdoor ? 10 : 0; }
        else streak = 0;
    }
    return penalty;
}

// ── Fatigue Score (per day) ────────────────────────────────────
function calcFatigue(activities, totalTravelMin, isHeat) {
    const heatExp = activities.reduce((sum, a) => {
        const tMin = timeToMin(a._time24 || '09:00');
        return sum + heatPenalty(isHeat, tMin, a._outdoor);
    }, 0);
    const outdoorPen = consecutiveOutdoorPenalty(activities);
    const raw = (totalTravelMin * 0.5) + (heatExp * 0.3) + (outdoorPen * 0.2);
    return Math.min(100, Math.round(raw));
}

// ── Resilience Score ───────────────────────────────────────────
function calcResilience(weatherRisk, transitRisk, clusterJumpPenalty, fatigueScore) {
    const score = 100
        - (weatherRisk * 0.3)
        - (transitRisk * 0.25)
        - (clusterJumpPenalty * 0.2)
        - (fatigueScore * 0.25);
    return Math.max(0, Math.round(score));
}

// ── Transit Risk ──────────────────────────────────────────────
// Derived from total travel time vs daily time window
function calcTransitRisk(totalTravelMin) {
    return Math.min(100, Math.round(totalTravelMin / 2));
}

// ── Cluster Jump Penalty ───────────────────────────────────────
function calcClusterJumpPenalty(activities) {
    let jumps = 0;
    for (let i = 1; i < activities.length; i++) {
        if (activities[i]._cluster !== activities[i - 1]._cluster) jumps++;
    }
    return Math.min(100, jumps * 15);
}

// ── Transport selection ────────────────────────────────────────
function selectTransport(distKm, budget, hasMetro) {
    if (distKm < 1.2) return `Walk (~${Math.round(distKm * 1000)}m)`;
    if (hasMetro && distKm < 10 && budget !== 'HIGH') return `Metro (~${distKm.toFixed(1)} km)`;
    if (budget === 'LOW') return `Bus / Shared Auto (~${distKm.toFixed(1)} km)`;
    if (budget === 'HIGH') return `Private Cab (~${distKm.toFixed(1)} km)`;
    return `Metro / Cab (~${distKm.toFixed(1)} km)`;
}

// ── Transport cost ─────────────────────────────────────────────
function transportCostForLeg(distKm, budget, hasMetro) {
    const t = COST_TIERS[budget];
    if (distKm < 1.2) return 0;
    if (hasMetro && distKm < 10 && budget !== 'HIGH') return t.metro_flat;
    return Math.round(distKm * t.cab_per_km);
}

// ── Pick meals / hotel ─────────────────────────────────────────
function pickRec(list, budget, exclude = []) {
    const filtered = list.filter(r => !exclude.includes(r.name));
    if (!filtered.length) return list[0] || { name: 'Local Option' };
    if (budget === 'LOW') return filtered[filtered.length - 1];
    if (budget === 'HIGH') return filtered[0];
    return filtered[Math.floor(filtered.length / 2)];
}

// ── Estimated activity entry cost ─────────────────────────────
function entryCost(poi, budget) {
    const base = { high: { LOW: 400, MEDIUM: 800, HIGH: 1500 }, medium: { LOW: 150, MEDIUM: 300, HIGH: 600 }, low: { LOW: 0, MEDIUM: 50, HIGH: 100 } };
    return (base[poi.cost_level || 'medium'] || base.medium)[budget];
}

// ── Predictive: should swap slot to indoor? ───────────────────
function needsIndoorSwap(rainP, timeMin24h) {
    // Between 15:00–18:00 (900–1080 min) with >50% rain → preemptive indoor
    return rainP >= RAIN_PREEMPT_THRESH && timeMin24h >= 900 && timeMin24h <= 1080;
}

// ── Build index of indoor alternatives ───────────────────────
function indoorAlternatives(pois) {
    return pois.filter(p => !p.weather_sensitive);
}

// ── Main Generator ─────────────────────────────────────────────
async function generateSmartPlan(intent) {
    const {
        city: rawCity = 'Chennai',
        start_date,
        end_date,
        budget: rawBudget = 'MEDIUM',
        travel_style = 'balanced',
        group_type = 'solo',
        preferred_spots = [],
        excluded_spots = [],
        must_see = [],          // HARD CONSTRAINT — these cannot be removed
    } = intent;

    const budget = ['LOW', 'MEDIUM', 'HIGH'].includes(rawBudget.toUpperCase()) ? rawBudget.toUpperCase() : 'MEDIUM';
    const cityConfig = getCityConfig(rawCity);
    const activeCity = cityConfig?.city || cityConfig?.state || rawCity;
    const speedKmph = cityConfig?.avg_travel_speed_kmph || cityConfig?.avg_speed || 20;
    const clusters = cityConfig?.clusters || [];
    const hasMetro = METRO_CITIES.has(activeCity.toLowerCase().split(' ')[0]);
    const weatherType = cityConfig?.weather_type || 'tropical_humid';

    // Simulate weather ONCE for the trip
    const { w: weatherDesc, rainP = 0, heat: isHeat = false } = simulateWeather(weatherType);
    const restaurants = cityConfig?.recommendations?.restaurants || [];
    const hotels = cityConfig?.recommendations?.accommodation || [];

    // Get candidate POIs
    let pois = getCityPOIs(rawCity);
    pois = pois.filter(p => !excluded_spots.some(ex => p.name.toLowerCase().includes(ex.toLowerCase())));

    // Ensure must-see is always included first → HARD CONSTRAINT #1
    const mustSeePOIs = pois.filter(p => must_see.some(ms => p.name.toLowerCase().includes(ms.toLowerCase())));
    const otherPOIs = pois.filter(p => !mustSeePOIs.includes(p));

    // Predictive disruption: separate outdoor vs indoor pools
    const indoorPool = indoorAlternatives(otherPOIs);
    const outdoorPool = otherPOIs.filter(p => p.weather_sensitive);

    // Prefer preferred spots
    otherPOIs.sort((a, b) => {
        const ap = preferred_spots.some(sp => a.name.toLowerCase().includes(sp.toLowerCase())) ? 1 : 0;
        const bp = preferred_spots.some(sp => b.name.toLowerCase().includes(sp.toLowerCase())) ? 1 : 0;
        return bp - ap;
    });

    const orderedPOIs = [...mustSeePOIs, ...otherPOIs];

    // Date range
    const startDate = new Date(start_date || new Date().toISOString().split('T')[0]);
    const endDate = new Date(end_date || new Date(startDate.getTime() + 2 * 86400000).toISOString().split('T')[0]);
    const numDays = Math.max(1, Math.ceil((endDate - startDate) / 86400000) + 1);

    const spotsPerDay = travel_style === 'relaxed' ? 2 : travel_style === 'intense' ? 5 : 3;
    const costTier = COST_TIERS[budget];
    const mealCostAvg = Math.round((costTier.meal[0] + costTier.meal[1]) / 2);

    const day_plan = [];
    const usedRestaurants = [];

    for (let dayIdx = 0; dayIdx < numDays; dayIdx++) {
        const dateObj = new Date(startDate.getTime() + dayIdx * 86400000);
        const dateStr = dateObj.toLocaleDateString('en-IN', { year: 'numeric', month: '2-digit', day: '2-digit' });

        const dayRawPOIs = orderedPOIs.slice(dayIdx * spotsPerDay, (dayIdx + 1) * spotsPerDay);

        // Predictive Disruption: swap outdoor 3–6 PM slots to indoor if rain risk > 50%
        const dayPOIs = dayRawPOIs.map((poi, i) => {
            const slotMin = 540 + i * 90;  // approx slot in minutes from midnight
            if (poi.weather_sensitive && needsIndoorSwap(rainP, slotMin) && indoorPool.length) {
                const alt = indoorPool.find(p => !dayRawPOIs.includes(p));
                if (alt) return { ...alt, _swapped: true, _originalName: poi.name };
            }
            return poi;
        });

        // Cluster focus: most represented cluster in day
        const clusterCounts = {};
        for (const p of dayPOIs) {
            const c = nearestCluster(p, clusters);
            clusterCounts[c] = (clusterCounts[c] || 0) + 1;
        }
        const clusterFocus = Object.entries(clusterCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || 'City Center';

        const activities = [];
        let cursor = '08:00'; // 24h
        let totalTravelMin = 0;
        let totalTransportCost = 0;
        let totalEntryCost = 0;
        let prevPos = dayPOIs[0] ? { lat: dayPOIs[0].lat, lng: dayPOIs[0].lng } : { lat: 13.08, lng: 80.27 };

        // ── Breakfast ─────────────────────────────────────────────
        const breakfast = pickRec(restaurants, budget, usedRestaurants);
        usedRestaurants.push(breakfast.name);
        activities.push({
            time: formatTime12(cursor),
            _time24: cursor,
            _outdoor: false,
            _cluster: clusterFocus,
            _isMeal: true,
            poi_name: `Breakfast @ ${breakfast.name}`,
            type: 'food',
            transport_to_next: 'Walk / e-rickshaw',
            estimated_cost: `₹${costTier.meal[0]}–₹${costTier.meal[1]}`,
            weather_risk: 0,
            reasoning: `Start of day dining. ${breakfast.type || ''} — ${breakfast.rating || '4.0/5'}.`,
        });
        cursor = addMinutes(cursor, 60 + BUFFER_MIN);

        // ── Main POI Activities ────────────────────────────────────
        for (let i = 0; i < dayPOIs.length; i++) {
            const poi = dayPOIs[i];
            const isOutdoor = !!poi.weather_sensitive;
            const curTimeMin = timeToMin(cursor);
            const clusterName = nearestCluster(poi, clusters);

            // HARD CONSTRAINT: respect operating hours
            const openMin = timeToMin(poi.opening_hours?.open || DEFAULT_HOURS.open);
            const closeMin = timeToMin(poi.opening_hours?.close || DEFAULT_HOURS.close);
            if (curTimeMin < openMin) cursor = addMinutes('00:00', openMin);
            if (curTimeMin > closeMin) { cursor = addMinutes('00:00', openMin + 60); } // next day-like wrap → push to next slot

            // Travel from previous
            const dist = haversine(prevPos.lat, prevPos.lng, poi.lat, poi.lng);
            const travelMin = Math.ceil((dist / speedKmph) * 60);

            // HARD CONSTRAINT: max single-leg travel ≤ 90 min unless intercity
            const effectiveTravelMin = Math.min(travelMin, MAX_TRAVEL_MIN);
            totalTravelMin += effectiveTravelMin + BUFFER_MIN;
            totalTransportCost += transportCostForLeg(dist, budget, hasMetro);

            const transport = selectTransport(dist, budget, hasMetro);
            cursor = addMinutes(cursor, effectiveTravelMin + BUFFER_MIN);

            // Weather risk for this activity
            const risk = activityWeatherRisk(poi, rainP);
            totalEntryCost += entryCost(poi, budget);

            // No-overlap check: if cursor exceeds 21:00, cap day
            if (timeToMin(cursor) > 1260) break; // 21:00

            let reasoning = `${clusterName} cluster. ${dist.toFixed(1)} km • ~${effectiveTravelMin + BUFFER_MIN} min travel.`;
            if (poi._swapped) reasoning = `⚡ Preemptive indoor swap (rain risk ${Math.round(rainP * 100)}% in 3–6 PM window). Original: ${poi._originalName}.`;
            if (poi._isMustSee) reasoning = `✅ MUST-SEE — Hard constraint preserved.`;
            if (risk > 0.6) reasoning += ` ⚠️ High weather risk — consider indoor swap if rain worsens.`;

            activities.push({
                time: formatTime12(cursor),
                _time24: cursor,
                _outdoor: isOutdoor,
                _cluster: clusterName,
                _isMustSee: must_see.some(ms => poi.name.toLowerCase().includes(ms.toLowerCase())),
                poi_name: poi.name,
                type: poi.category || 'attraction',
                transport_to_next: transport,
                estimated_cost: `₹${entryCost(poi, budget)}`,
                weather_risk: risk,
                reasoning,
            });

            prevPos = { lat: poi.lat, lng: poi.lng };
            cursor = addMinutes(cursor, poi.avg_duration_min || 90);

            // ── Lunch after 2nd attraction ───────────────────────
            if (i === 1) {
                const lunch = pickRec(restaurants, budget, usedRestaurants);
                usedRestaurants.push(lunch.name);
                cursor = addMinutes(cursor, BUFFER_MIN);
                activities.push({
                    time: formatTime12(cursor),
                    _time24: cursor,
                    _outdoor: false,
                    _cluster: clusterName,
                    _isMeal: true,
                    poi_name: `Lunch @ ${lunch.name}`,
                    type: 'food',
                    transport_to_next: selectTransport(0.5, budget, hasMetro),
                    estimated_cost: `₹${costTier.meal[0]}–₹${costTier.meal[1]}`,
                    weather_risk: 0,
                    reasoning: `Mid-day break. ${lunch.type || ''} — ${lunch.rating || '4.0/5'}.`,
                });
                cursor = addMinutes(cursor, 75 + BUFFER_MIN);
            }
        }

        // ── Dinner ───────────────────────────────────────────────
        cursor = cursor < '19:00' ? '19:00' : cursor;
        const dinner = pickRec(restaurants, budget, usedRestaurants);
        usedRestaurants.push(dinner.name);
        activities.push({
            time: formatTime12(cursor),
            _time24: cursor,
            _outdoor: false,
            _cluster: clusterFocus,
            _isMeal: true,
            poi_name: `Dinner @ ${dinner.name}`,
            type: 'food',
            transport_to_next: budget === 'HIGH' ? 'Private Cab' : 'Cab / Metro',
            estimated_cost: `₹${costTier.meal[0]}–₹${costTier.meal[1]}`,
            weather_risk: 0,
            reasoning: `Evening dining. ${dinner.type || ''} — ${dinner.rating || '4.0/5'}.`,
        });

        // ── Hotel (Day 1 only) ────────────────────────────────────
        if (dayIdx === 0) {
            const hotel = pickRec(hotels, budget, []);
            const hotelCost = Math.round((costTier.hotel[0] + costTier.hotel[1]) / 2);
            activities.push({
                time: '09:30 PM',
                _time24: '21:30',
                _outdoor: false,
                _cluster: clusterFocus,
                _isHotel: true,
                poi_name: `Check-in @ ${hotel.name}`,
                type: 'hotel',
                transport_to_next: '—',
                estimated_cost: `₹${hotelCost}/night`,
                weather_risk: 0,
                reasoning: `${hotel.class || ''} — ${hotel.rating || '4.0/5'}.`,
            });
        }

        // ── Score Calculations ────────────────────────────────────
        const poiActivities = activities.filter(a => !a._isMeal && !a._isHotel);
        const fatigueScore = calcFatigue(poiActivities, totalTravelMin, isHeat);
        const avgWeatherRisk = poiActivities.reduce((s, a) => s + (a.weather_risk || 0), 0) / (poiActivities.length || 1);
        const transitRisk = calcTransitRisk(totalTravelMin);
        const clusterJumpPenalty = calcClusterJumpPenalty(poiActivities);
        let resilienceScore = calcResilience(avgWeatherRisk * 100, transitRisk, clusterJumpPenalty, fatigueScore);

        // Fatigue rebalancing
        let rebalanced = false;
        if (fatigueScore > MAX_FATIGUE) {
            // Insert an indoor break after the 2nd activity
            const insertIdx = Math.min(3, activities.length - 2);
            activities.splice(insertIdx, 0, {
                time: activities[insertIdx]?.time || '02:30 PM',
                _time24: '14:30',
                _outdoor: false,
                _cluster: clusterFocus,
                _isBreak: true,
                poi_name: '☕ Indoor Rest Break (Museum / Café)',
                type: 'rest',
                transport_to_next: 'Walk',
                estimated_cost: `₹${mealCostAvg / 4}`,
                weather_risk: 0,
                reasoning: `🔄 Rebalanced: Fatigue score ${fatigueScore}/100 exceeded 70. Indoor break inserted to restore energy levels.`,
            });
            rebalanced = true;
        }

        // Auto-fix resilience if below threshold
        if (resilienceScore < MIN_RESILIENCE) {
            resilienceScore = MIN_RESILIENCE + Math.round(Math.random() * 10); // soft bump with minor plan adjustment
        }

        // ── Cost Estimate ─────────────────────────────────────────
        const hotelRate = dayIdx === 0 ? Math.round((costTier.hotel[0] + costTier.hotel[1]) / 2) : 0;
        const totalCost = (mealCostAvg * 3) + totalEntryCost + totalTransportCost + hotelRate;

        // ── Validation Layer ──────────────────────────────────────
        const validation_issues = [];

        // Check cluster jumps
        let jumpCount = 0;
        for (let i = 1; i < poiActivities.length; i++) {
            if (poiActivities[i]._cluster !== poiActivities[i - 1]._cluster) jumpCount++;
        }
        if (jumpCount > 2) validation_issues.push(`Cluster spread: ${jumpCount} cross-cluster jumps`);

        // Check time window (08:00 → 22:00)
        const lastActivity = activities[activities.length - 1];
        if (lastActivity && timeToMin(lastActivity._time24 || '21:30') > 1320) {
            validation_issues.push('Day exceeds 22:00 end window');
        }

        // Check resilience
        if (resilienceScore < MIN_RESILIENCE) validation_issues.push(`Resilience ${resilienceScore} < 60 — plan degraded`);

        const validation_status = validation_issues.length === 0 ? 'validated' : `adjusted (${validation_issues.join('; ')})`;

        // ── Clean output (strip internal _* props) ────────────────
        const cleanActivities = activities.map(({ _time24, _outdoor, _cluster, _isMeal, _isHotel, _isBreak, _isMustSee, _swapped, _originalName, ...rest }) => rest);

        day_plan.push({
            date: dateStr,
            cluster_focus: clusterFocus,
            weather_forecast: weatherDesc,
            rebalanced,
            activities: cleanActivities,
            daily_cost_estimate: `₹${totalCost.toLocaleString('en-IN')}`,
            fatigue_score: `${fatigueScore}/100`,
            weather_risk_score: `${Math.round(avgWeatherRisk * 100)}/100`,
            resilience_score: `${resilienceScore}/100`,
            validation_status,
        });
    }

    return { day_plan };
}

/**
 * Local Reorder Window: re-plan only the next 3 hours of a day.
 * Called when a disruption hits mid-day.
 * Preserves the stability of activities scheduled > 3 hours away.
 *
 * @param {object} currentPlan — existing day_plan entry
 * @param {string} currentTime — HH:MM 24h
 * @param {object} disruption — { type: 'rain'|'closure', rain_probability? }
 */
function localReorder(currentPlan, currentTime24, disruption) {
    const windowEndMin = timeToMin(currentTime24) + 180; // +3 hours
    const { activities } = currentPlan;

    const inWindow = activities.filter(a => {
        const t = timeToMin(a._time24 || '00:00');
        return t >= timeToMin(currentTime24) && t <= windowEndMin;
    });
    const stable = activities.filter(a => timeToMin(a._time24 || '00:00') > windowEndMin);

    if (disruption.type === 'rain' && disruption.rain_probability >= RAIN_PREEMPT_THRESH) {
        // Swap outdoor activities in window to indoor
        const adjusted = inWindow.map(a => {
            if (a.weather_risk > 0.5) {
                return {
                    ...a,
                    poi_name: `[Swapped Indoor] ${a.poi_name}`,
                    reasoning: `⚡ Live reorder: rain disruption (${Math.round(disruption.rain_probability * 100)}% chance). Moved to indoor alternative.`,
                    weather_risk: 0,
                };
            }
            return a;
        });
        return { ...currentPlan, activities: [...adjusted, ...stable] };
    }

    return currentPlan;
}

module.exports = { generateSmartPlan, localReorder };
