'use strict';

/**
 * ai-planner.service.js
 *
 * Sends a fully-structured prompt to Ollama and returns a personalized
 * itinerary JSON matching the senior AI Travel Planner specification.
 *
 * If Ollama is down the service falls back to the deterministic
 * generatePlanFromIntent in itinerary.service.js.
 */

const axios = require('axios');
const itineraryService = require('./itinerary.service');

const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434/api/generate';
const MODEL_NAME = process.env.OLLAMA_MODEL || 'llama3';
const TIMEOUT_MS = 300_000; // 5 min — LLM can be slow

// ── City centre coordinates (lng, lat) ────────────────────────────────────
const CITY_COORDS = {
    'chennai': [80.2707, 13.0827],
    'ooty': [76.6940, 11.4122],
    'kodaikanal': [77.4892, 10.2381],
    'madurai': [78.1198, 9.9195],
    'coimbatore': [76.9558, 11.0183],
    'tanjavur': [79.1317, 10.7828],
    'tanjore': [79.1317, 10.7828],
    'kanchipuram': [79.7001, 12.8511],
    'rameswaram': [79.3170, 9.2886],
    'jaipur': [75.8267, 26.9239],
    'udaipur': [73.6827, 24.5764],
    'kochi': [76.2428, 9.9632],
    'munnar': [77.0595, 10.0889],
    'bengaluru': [77.5946, 12.9716],
    'bangalore': [77.5946, 12.9716],
    'mysuru': [76.6552, 12.3052],
    'mysore': [76.6552, 12.3052],
    'mumbai': [72.8777, 19.0760],
    'agra': [78.0421, 27.1751],
    'varanasi': [82.9739, 25.3109],
    'goa': [74.1240, 15.2993],
    'north goa': [73.7523, 15.5553],
    'aurangabad': [75.3433, 19.8762],
    'manali': [77.1892, 32.2432],
    'pondicherry': [79.8083, 11.9416],
    'kerala': [76.2711, 8.5241],
};

// ── Known POI coordinates (lng, lat) ─────────────────────────────────────
const POI_COORDS = {
    // Ooty
    'ooty lake': [76.6924, 11.4087],
    'botanical garden': [76.7112, 11.4194],
    'government botanical garden': [76.7112, 11.4194],
    'doddabetta peak': [76.7369, 11.4011],
    'doddabetta': [76.7369, 11.4011],
    'nilgiri mountain railway': [76.6940, 11.4122],
    'ooty railway station': [76.6940, 11.4122],
    'ooty railway station museum': [76.6940, 11.4122],
    'rose garden': [76.6986, 11.4157],
    'government rose garden': [76.6986, 11.4157],
    'pykara lake': [76.6141, 11.4373],
    'pykara lake boat ride': [76.6141, 11.4373],
    'emerald lake': [76.5936, 11.4461],
    'avalanche lake': [76.6294, 11.5009],
    'mudumalai wildlife sanctuary': [76.5780, 11.5700],
    'mudumalai wildlife sanctuary morning safari': [76.5780, 11.5700],
    'thunder world': [76.6850, 11.4050],
    'wax world': [76.6960, 11.4110],
    'government museum ooty': [76.6950, 11.4105],
    'government museum and art gallery': [76.6950, 11.4105],
    'thread garden': [76.7007, 11.4192],
    'toda hut': [76.7020, 11.4200],
    'charring cross': [76.6937, 11.4141],
    'charring cross road': [76.6937, 11.4141],
    'shopping at charring cross road': [76.6937, 11.4141],
    // Hotels / Restaurants in Ooty
    'budget hotel': [76.6950, 11.4130],
    'hotel emerald isle': [76.6912, 11.4095],
    'kumar\'s restaurant': [76.6930, 11.4115],
    'cafe turya': [76.6945, 11.4108],
    'the tea shop': [76.6933, 11.4125],
    'lunch at the tea shop': [76.6933, 11.4125],
    'heera tea stall': [76.6920, 11.4101],
    'dinner at heera tea stall': [76.6920, 11.4101],
    'saravana bhavan': [76.6958, 11.4135],
    'dinner at saravana bhavan': [76.6958, 11.4135],
    'blue star restaurant': [76.6972, 11.4150],
    'lunch at the blue star restaurant': [76.6972, 11.4150],
    // Transit
    'chennai to ooty': [76.6940, 11.4122],
    'chennai to ooty ride-sharing': [76.6940, 11.4122],
    'chennai to ooty by bus': [76.6940, 11.4122],
    // Chennai
    'marina beach': [80.2824, 13.0491],
    'kapaleeshwarar temple': [80.2699, 13.0338],
    'fort st. george': [80.2888, 13.0801],
    'government museum': [80.2576, 13.0695],
    'guindy national park': [80.2227, 13.0102],
    'santhome basilica': [80.2793, 13.0292],
    'arignar anna zoological park': [80.0818, 12.8791],
    'dakshinachitra': [80.2464, 12.8252],
    'thousand lights mosque': [80.2536, 13.0614],
    // Generic
    'street food': [76.6942, 11.4118],
    'street food at chai point': [76.6942, 11.4118],
    'relaxation': [76.6952, 11.4130],
    'relaxation time at hotel': [76.6952, 11.4130],
    'ooty\'s street food': [76.6937, 11.4119],
    'dinner at ooty\'s street food': [76.6937, 11.4119],
    'lunch at cafe turya': [76.6945, 11.4108],
    'lunch at kumar\'s restaurant': [76.6930, 11.4115],
    'dinner at kumar\'s restaurant': [76.6930, 11.4115],
    'lunch at hotel emerald isle': [76.6912, 11.4095],
    'budget hotel check-in': [76.6950, 11.4130],
};

/**
 * Resolve coords for a given activity name + city center.
 * We do a case-insensitive fuzzy lookup against the POI table.
 * If nothing matches, we jitter around the city centre so all
 * pins appear distinct on the map instead of stacking.
 */
function resolveCoords(activityName, cityCenter, activityIndex) {
    if (!activityName) return jitterCoords(cityCenter, activityIndex);
    const lower = activityName.toLowerCase().trim();
    // Exact or substring match
    const exactKey = Object.keys(POI_COORDS).find(k => lower === k || lower.includes(k) || k.includes(lower));
    if (exactKey) return POI_COORDS[exactKey];
    // Word-based partial match
    const words = lower.split(/[\s,]+/).filter(w => w.length > 3);
    const fuzzyKey = Object.keys(POI_COORDS).find(k => words.some(w => k.includes(w)));
    if (fuzzyKey) return POI_COORDS[fuzzyKey];
    // No match → jitter around city center
    return jitterCoords(cityCenter, activityIndex);
}

function jitterCoords([lng, lat], idx) {
    // spread in a ~400m radius circle around city centre
    const angle = (idx * 137.5) * (Math.PI / 180); // Golden angle for nice spacing
    const radius = 0.003 + (idx % 3) * 0.002;
    return [lng + Math.cos(angle) * radius, lat + Math.sin(angle) * radius];
}

function getCityCenter(cityName) {
    if (!cityName) return [78.9629, 20.5937]; // India center fallback
    const key = cityName.toLowerCase().trim();
    // Exact match
    if (CITY_COORDS[key]) return CITY_COORDS[key];
    // Partial match
    const found = Object.keys(CITY_COORDS).find(k => key.includes(k) || k.includes(key));
    return found ? CITY_COORDS[found] : [78.9629, 20.5937];
}

// ── Master Prompt Template ─────────────────────────────────────────────────
function buildPrompt(profile) {
    const {
        destination = 'Chennai',
        departure_city = 'Unknown',
        start_date = '',
        end_date = '',
        days = 3,
        travel_type = 'solo',
        budget_level = 'medium',
        accommodation = 'standard',
        transport = 'public',
        food_preference = 'mixed',
        interests = [],
        pace = 'balanced',
    } = profile;

    // Derived helpers
    const interestStr = Array.isArray(interests) ? interests.join(', ') : interests || 'general sightseeing';
    const dateRange = start_date && end_date ? `${start_date} to ${end_date}` : 'flexible dates';

    // Budget-specific instructions
    const budgetGuidance = {
        low: 'Use ONLY public transport, budget guesthouses / dormitories, and local street-food joints costing under ₹300/meal.',
        medium: 'Use ride-sharing or auto-rickshaws, mid-range hotels (₹1500–4000/night), and sit-down restaurants (₹400–800/meal).',
        high: 'Use private cabs or car rentals, boutique / 5-star hotels (₹6000+/night), fine-dining restaurants. Include at least one premium experience per day.',
    }[budget_level.toLowerCase()] || 'Mix of transport and accommodation options.';

    // Pace-specific stops
    const stopsGuide = {
        relaxed: '2–3 stops per day maximum. Include rest time between stops.',
        balanced: '3–4 stops per day. Mix of active and relaxed experiences.',
        fast: '4–5 stops per day. Keep transitions efficient.',
    }[pace.toLowerCase()] || '3–4 stops per day.';

    // Travel-type voice
    const travelTypeGuidance = {
        solo: 'Emphasise cultural depth, safe solo-travel tips, and flexible single-traveller options.',
        couple: 'Emphasise romantic settings, couple-friendly dining, and scenic experiences.',
        family: 'Emphasise low walking-fatigue, kid-friendly attractions, and family dining.',
        friends: 'Emphasise social experiences, group activities, and optional nightlife spots.',
    }[travel_type.toLowerCase()] || 'Adapt to the group type.';

    // Day 1 travel advisory
    const travelAdvisory = departure_city.toLowerCase() !== destination.toLowerCase()
        ? `Day 1 MUST start with travel from ${departure_city} to ${destination}. Estimate realistic travel time and adjust first activity start time accordingly.`
        : 'Departure city is the same as destination — no travel time needed on Day 1.';

    return `You are a senior AI Travel Planner generating a fully personalized itinerary.

====================================================
USER PROFILE
====================================================
Destination:            ${destination}
Departure City:         ${departure_city}
Travel Dates:           ${dateRange}
Number of Days:         ${days}
Travel Type:            ${travel_type}
Budget Level:           ${budget_level}
Pace:                   ${pace}
Accommodation:          ${accommodation}
Transport Preference:   ${transport}
Food Preference:        ${food_preference}
Interests:              ${interestStr}

====================================================
STRICT RULES
====================================================

BUDGET RULE:
${budgetGuidance}

PACE RULE:
${stopsGuide}

TRAVEL TYPE RULE:
${travelTypeGuidance}

DEPARTURE RULE:
${travelAdvisory}

GENERATION RULE:
For each day, you MUST return exactly 5 activities:
1. One morning activity (attraction/cultural/nature)
2. One lunch activity (food)
3. One afternoon activity (attraction/cultural/nature)
4. One late afternoon/evening activity (attraction/cultural/nature/shopping)
5. One dinner activity (food)

WEATHER RULE:
If the destination is hot (e.g. Chennai, Jaipur, Goa in summer):
- Avoid outdoor activities 12:00 PM–3:00 PM. Use indoor alternatives.

NEVER:
- Use generic phrases like "explore the city"
- Use placeholders like "// ..." or "..."
- Generate long descriptions. Keep it to the name and basic meta-data only.
- Leave any "activities" array empty
- Truncate the response mid-way — return ALL ${days} days complete

====================================================
OUTPUT FORMAT — COMPACT JSON ONLY
====================================================

Return ONLY valid JSON. No markdown. No comments. No text outside the JSON.

{
  "intro": "ONE short sentence max why this fits perfectly.",
  "cost_estimation": {
    "transport_to_destination": "₹XXX",
    "stay_total": "₹XXX",
    "food_estimate": "₹XXX",
    "local_transport": "₹XXX",
    "entry_fees": "₹XXX",
    "buffer": "₹XXX",
    "estimated_total": "₹XXX"
  },
  "days": [
    {
      "day": 1,
      "theme": "Day title",
      "activities": [
        {
          "time": "HH:MM AM/PM",
          "title": "Name of place",
          "category": "food|attraction|transit|hotel|cultural|nature|shopping",
          "duration": "e.g. 2 hrs",
          "coords": [lng, lat],
          "estimated_cost": "e.g. ₹150 or Free"
        }
      ]
    }
  ]
}

CRITICAL: You MUST output ALL ${days} days. Do NOT stop or abbreviate after Day 1.
Return ONLY the JSON object. Nothing else.`;
}

// ── JSON extraction — handles all common LLM output quirks ───────────────
function sanitiseJSON(raw) {
    let s = raw;

    // 1. Strip markdown code fences (```json ... ``` or ``` ... ```)
    s = s.replace(/^```(?:json)?\s*/im, '').replace(/\s*```\s*$/im, '');

    // 2. Extract only the outermost { ... } block
    const start = s.indexOf('{');
    const end = s.lastIndexOf('}');
    if (start === -1 || end === -1) throw new SyntaxError('No JSON object found in LLM response');
    s = s.slice(start, end + 1);

    // 3. Remove single-line comments: // ... (only outside quoted strings)
    s = s.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*/g, (m, str) => str !== undefined ? str : '');

    // 4. Remove block comments: /* ... */ (only outside quoted strings)
    s = s.replace(/("(?:[^"\\]|\\.)*")|\/\*[\s\S]*?\*\//g, (m, str) => str !== undefined ? str : '');

    // 5. Remove trailing commas before ] or }
    s = s.replace(/,(\s*[}\]])/g, '$1');

    // 6. Normalise Unicode smart quotes/apostrophes that llama3 sometimes emits.
    //    These are valid UTF-8 but some JSON parsers choke on them in key position.
    //    Replace curly apostrophes (\u2018 \u2019) with straight apostrophe.
    //    Do NOT replace curly double-quotes here — those are handled by step 3/4 regex.
    s = s.replace(/[\u2018\u2019]/g, "'");   // ' '  →  '
    // Curly double-quotes inside JSON strings → straight double-quotes would break
    // the string boundary, so replace with escaped quote instead.
    s = s.replace(/[\u201C\u201D]/g, '\\"'); // " "  →  \"

    // 7. Remove unescaped newlines inside string values
    //    Find " ... " blocks and replace internal \n with space
    s = s.replace(/"([^"\\]*(?:\\.[^"\\]*)*)"/g, (m, str) => {
        return '"' + str.replace(/\n/g, ' ') + '"';
    });

    // 8. Wrap unquoted property values (e.g. "time": 9:00 PM,)
    //    More restrictive: only wrap if the value contains no double-quotes and isn't a known constant
    s = s.replace(/:\s*([^"{\[\s][^,}\]]*?)(?=\s*[,}\]])/g, (match, val) => {
        const trimmed = val.trim();
        if (!trimmed) return match;
        // If it already contains a quote, assume it's partially quoted or already handled
        if (trimmed.includes('"')) return match;
        // If it looks like a valid constant (true/false/null) or a number, keep it bare
        if (/^(true|false|null|-?\d+(\.\d+)?)$/i.test(trimmed)) return match;
        // Otherwise, wrap it in double quotes
        return ': "' + trimmed + '"';
    });

    // 9. Fix unquoted keys (e.g. { title: "Hello" })
    s = s.replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":');

    // 10. Final pass: Fix cases where model outputted nested unescaped quotes
    //     e.g. "title": "Ooty "Queen of Hill Stations""
    //     Heuristic: find "key": "value" patterns and escape internal quotes in value
    s = s.replace(/(".*?")\s*:\s*("(.*?)")\s*(?=[,}\]])/g, (match, key, fullVal, innerVal) => {
        // Escape any unescaped double quotes inside innerVal
        const sanitizedVal = innerVal.replace(/(?<!\\)"/g, '\\"');
        return key + ': "' + sanitizedVal + '"';
    });

    return s;
}

function extractJSON(text) {
    const sanitised = sanitiseJSON(text);
    try {
        return JSON.parse(sanitised);
    } catch (firstErr) {
        // Second pass: strip non-printable control chars (except \t \n \r)
        const cleaned = sanitised.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
        try {
            return JSON.parse(cleaned);
        } catch (secondErr) {
            // Log context around the error position if possible
            const posMatch = secondErr.message.match(/at position (\d+)/);
            if (posMatch) {
                const pos = parseInt(posMatch[1], 10);
                const start = Math.max(0, pos - 50);
                const end = Math.min(sanitised.length, pos + 50);
                console.error(`[ai-planner] JSON parse failed at pos ${pos}. Context:\n...${sanitised.slice(start, end)}...`);
            } else {
                console.error('[ai-planner] Sanitised JSON (first 600 chars):\n', sanitised.slice(0, 600));
            }
            throw firstErr;
        }
    }
}

// ── Map AI plan days to the itinerary format the frontend already understands ─
function normalisePlan(aiPlan, profile) {
    const { destination = 'Unknown City' } = profile;
    const center = getCityCenter(destination);

    return {
        cityName: destination,
        center,
        intro: aiPlan.intro || '',
        cost_estimation: aiPlan.cost_estimation || {},
        aiComment: aiPlan.intro || `Your personalized trip to ${destination} is ready!`,
        days: (aiPlan.days || []).map(d => ({
            label: `Day ${d.day}`,
            date: '',
            theme: d.theme || '',
            activities: (d.activities || []).map((act, idx) => ({
                id: `ai-${d.day}-${idx}-${Date.now()}`,
                name: act.title || act.name || 'Activity',
                category: act.category || 'attraction',
                time: act.time || '09:00 AM',
                duration: act.duration || '1 hr',
                description: act.experience_description || '',
                why_this_now: act.why_this_now || '',
                insider_tips: act.insider_tips || [],
                estimated_cost: act.estimated_cost || '',
                coords: resolveCoords(act.title || act.name, center, idx),
                nearby_food: [],
                nearby_accommodation: [],
            })),
        })),
        live_intel: {
            weather: 'Checking live…',
            temp: '—',
            rain_probability: '—',
            transit: '—',
        },
    };
}

// ── Main export ────────────────────────────────────────────────────────────
async function generateAIPlan(profile) {
    const prompt = buildPrompt(profile);

    console.log(`[ai-planner] Calling Ollama model "${MODEL_NAME}" for ${profile.destination}…`);

    try {
        const response = await axios.post(
            OLLAMA_URL,
            { model: MODEL_NAME, prompt, stream: false },
            { timeout: TIMEOUT_MS }
        );

        const rawText = response.data?.response || '';
        console.log(`[ai-planner] Raw response length: ${rawText.length} chars`);

        const aiPlan = extractJSON(rawText);
        return normalisePlan(aiPlan, profile);

    } catch (err) {
        console.warn(`[ai-planner] Error (${err.message}) — falling back to deterministic planner.`);

        try {
            // Transform profile to intent format for fallback
            const intent = {
                city: profile.destination || 'Chennai',
                start_date: profile.start_date,
                end_date: profile.end_date,
                pace: profile.pace || 'balanced',
                budget: profile.budget_level || 'medium',
                travel_style: profile.travel_type || 'solo',
                group_type: profile.travel_type || 'solo',
                userProfile: profile
            };

            const fallback = await itineraryService.generatePlanFromIntent(intent);
            return {
                ...fallback,
                intro: `(Demo Mode: Offline Fallback) Here's a ${profile.pace || 'balanced'} itinerary for ${profile.destination || 'Chennai'}.`,
                cost_estimation: fallback.cost_estimation || { note: "Estimation unavailable in fallback mode" },
            };
        } catch (fallbackErr) {
            console.error('[ai-planner] CRITICAL: Fallback planner also failed:', fallbackErr.message);
            throw new Error('Travel Engine is currently offline. Please try again in a few minutes.');
        }
    }
}

module.exports = { generateAIPlan, buildPrompt };
