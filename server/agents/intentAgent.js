// ============================================================
// intentAgent.js — TRAVAULT Intent Parser (LLAMA3 LOCAL)
// ============================================================

const axios = require('axios');
const tourismData = require('../data/destinations.json');

const OLLAMA_URL = process.env.OLLAMA_URL;
const MODEL_NAME = process.env.OLLAMA_MODEL || 'llama3';

// ------------------------------------------------------------
// MAIN FUNCTION
// ------------------------------------------------------------

async function parseIntent(transcript, previousIntent = null, urlOverride = null) {
    if (!transcript || transcript.trim().length === 0) {
        return emptyIntent();
    }

    try {
        const prompt = buildPrompt(transcript, previousIntent);
        const targetUrl = urlOverride || OLLAMA_URL;

        const response = await axios.post(targetUrl, {
            model: MODEL_NAME,
            prompt: prompt,
            stream: false,
            format: "json"
        });

        const parsed = response.data.response;

        const intent = typeof parsed === "string"
            ? JSON.parse(parsed)
            : parsed;

        const merged = mergeIntent(intent, previousIntent);

        validateSpots(merged);

        return {
            ...merged,
            confidence: computeConfidence(merged)
        };

    } catch (err) {
        console.error('[intentAgent] Llama parse failed:', err.message);
        const fallbackIntent = fallbackParse(transcript, previousIntent);
        return {
            ...fallbackIntent,
            confidence: 0.3
        };
    }
}

// ------------------------------------------------------------
// BUILD PROMPT
// ------------------------------------------------------------

function buildPrompt(transcript, previousIntent) {
    const todayISO = new Date().toISOString().split('T')[0];

    return `
You are TRAVAULT AI Travel Assistant.

Today's Date: ${todayISO}

Return ONLY valid JSON. No explanation.

Structure:
{
  "origin": null,
  "city": null,
  "start_date": null,
  "end_date": null,
  "days": null,
  "group_type": null,
  "travel_style": null,
  "pace": null,
  "food_preference": null,
  "preferred_spots": [],
  "excluded_spots": [],
  "positional_overrides": [],
  "ai_comment": ""
}

Previous Intent:
${previousIntent ? JSON.stringify(previousIntent) : "None"}

New Request:
"${transcript}"
`;
}

// ------------------------------------------------------------
// MERGE FUNCTION
// ------------------------------------------------------------

function mergeIntent(parsed, previousIntent) {
    return {
        origin: parsed.origin || previousIntent?.origin || null,
        city: parsed.city || previousIntent?.city || null,
        start_date: parsed.start_date || previousIntent?.start_date || null,
        end_date: parsed.end_date || previousIntent?.end_date || null,
        days: parsed.days || previousIntent?.days || null,
        group_type: parsed.group_type || previousIntent?.group_type || null,
        travel_style: parsed.travel_style || previousIntent?.travel_style || null,
        pace: parsed.pace || previousIntent?.pace || null,
        food_preference: parsed.food_preference || previousIntent?.food_preference || null,
        preferred_spots: parsed.preferred_spots || [],
        excluded_spots: parsed.excluded_spots || [],
        positional_overrides: parsed.positional_overrides || [],
        ai_comment: parsed.ai_comment || "I've updated your plan!"
    };
}

// ------------------------------------------------------------
// CONFIDENCE SCORING
// ------------------------------------------------------------

function computeConfidence(intent) {
    let score = 0;
    if (intent.city) score += 0.3;
    if (intent.start_date && intent.end_date) score += 0.3;
    if (intent.group_type) score += 0.1;
    if (intent.travel_style) score += 0.1;
    if (intent.origin) score += 0.1;
    if (intent.preferred_spots.length > 0) score += 0.05;
    if (intent.excluded_spots.length > 0) score += 0.05;

    return Math.min(1, Math.round(score * 100) / 100);
}

// ------------------------------------------------------------
// DATASET VALIDATION
// ------------------------------------------------------------

function validateSpots(intent) {
    const allSpots = [];

    Object.values(tourismData.India).forEach(state => {
        state.major_cities.forEach(city => {
            if (city.top_attractions) {
                city.top_attractions.forEach(spot => {
                    allSpots.push(spot.toLowerCase());
                });
            }
        });
    });

    intent.preferred_spots = intent.preferred_spots.filter(
        s => allSpots.includes(s.toLowerCase())
    );

    intent.excluded_spots = intent.excluded_spots.filter(
        s => allSpots.includes(s.toLowerCase())
    );
}

// ------------------------------------------------------------
// FALLBACK
// ------------------------------------------------------------

function fallbackParse(transcript, previousIntent = null) {
    return {
        ...previousIntent,
        ai_comment: "I've updated your plan!",
        preferred_spots: [],
        excluded_spots: []
    };
}

// ------------------------------------------------------------
// EMPTY
// ------------------------------------------------------------

function emptyIntent() {
    return {
        origin: null,
        city: null,
        start_date: null,
        end_date: null,
        days: null,
        group_type: null,
        travel_style: null,
        pace: null,
        food_preference: null,
        preferred_spots: [],
        excluded_spots: [],
        positional_overrides: [],
        ai_comment: '',
        confidence: 0
    };
}

module.exports = { parseIntent };