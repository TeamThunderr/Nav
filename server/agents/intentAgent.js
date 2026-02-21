// ============================================================
// intentAgent.js — TRAVAULT Intent Parser Agent
// ============================================================
// Responsibility: Parse natural language / voice transcription
//                 into a structured trip intent object.
//
// Input:
//   transcript {string} — raw voice/text input from user
//
// Output:
//   {
//     city:         string | null,
//     start_date:   string | null,  // ISO 8601 YYYY-MM-DD
//     end_date:     string | null,  // ISO 8601 YYYY-MM-DD
//     group_type:   string | null,  // 'solo' | 'friends' | 'family' | 'couple'
//     travel_style: string | null,  // 'relaxed' | 'adventure' | 'cultural'
//     confidence:   number          // 0–1, how complete the extraction is
//   }
//
// Calls: Gemini API (google/generative-ai)
// Called by: intent.controller.js
// ============================================================

const { GoogleGenerativeAI } = require('@google/generative-ai');

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const SYSTEM_PROMPT = `You are an AI Intent Parser for a travel planning application named TRAVAULT.

Your task: Convert spoken user input into a structured trip intent.

You must extract:
- city: destination city in India (string or null)
- start_date: ISO 8601 date YYYY-MM-DD (string or null)
- end_date: ISO 8601 date YYYY-MM-DD (string or null)
- group_type: one of "solo" | "friends" | "family" | "couple" (string or null)
- travel_style: one of "relaxed" | "adventure" | "cultural" (string or null)

Rules:
- If information is missing, set the field to null
- Do NOT hallucinate dates or cities
- Output ONLY valid JSON — no explanation, no markdown, no code blocks
- Current year is ${new Date().getFullYear()} — use it for relative dates like "next month"

Output ONLY this JSON shape:
{
  "city": "...",
  "start_date": "...",
  "end_date": "...",
  "group_type": "...",
  "travel_style": "..."
}`;

/**
 * Parse natural language into a structured trip intent.
 * @param {string} transcript - Raw voice or text input
 * @returns {Promise<{city, start_date, end_date, group_type, travel_style, confidence}>}
 */
async function parseIntent(transcript) {
    if (!transcript || transcript.trim().length === 0) {
        return emptyIntent();
    }

    try {
        const model = genAI.getGenerativeModel({ model: 'gemini-1.5-flash-8b' });

        const result = await model.generateContent([
            { text: SYSTEM_PROMPT },
            { text: `Parse this input: "${transcript}"` },
        ]);

        const raw = result.response.text().trim();

        // Strip markdown code fences if model adds them despite instructions
        const cleaned = raw.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
        const parsed = JSON.parse(cleaned);

        return {
            city: parsed.city || null,
            start_date: parsed.start_date || null,
            end_date: parsed.end_date || null,
            group_type: parsed.group_type || null,
            travel_style: parsed.travel_style || null,
            confidence: computeConfidence(parsed),
        };

    } catch (err) {
        console.error('[intentAgent] Parse failed:', err.message);
        return { ...emptyIntent(), error: 'parse_failed' };
    }
}

/**
 * Compute a simple confidence score based on how many fields were extracted.
 * @param {object} parsed
 * @returns {number} 0–1
 */
function computeConfidence(parsed) {
    const fields = ['city', 'start_date', 'end_date', 'group_type', 'travel_style'];
    const filled = fields.filter((f) => parsed[f] !== null && parsed[f] !== undefined).length;
    return Math.round((filled / fields.length) * 100) / 100;
}

function emptyIntent() {
    return {
        city: null,
        start_date: null,
        end_date: null,
        group_type: null,
        travel_style: null,
        confidence: 0,
    };
}

module.exports = { parseIntent };
