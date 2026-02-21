const { parseIntent } = require('../agents/intentAgent');
const axios = require('axios');

const OLLAMA_URL = process.env.OLLAMA_URL;
const MODEL_NAME = process.env.OLLAMA_MODEL || 'llama3';

/**
 * POST /api/intent/parse
 * Body: { transcript: string }
 */
async function parseIntentHandler(req, res) {
    try {
        const { transcript, previousIntent } = req.body;

        if (!transcript || typeof transcript !== 'string') {
            return res.status(400).json({ error: 'transcript is required and must be a string' });
        }

        if (transcript.trim().length > 500) {
            return res.status(400).json({ error: 'transcript exceeds maximum length of 500 characters' });
        }

        const intent = await parseIntent(transcript, previousIntent);

        return res.json({
            transcript,
            intent,
            parsed_at: new Date().toISOString(),
        });

    } catch (err) {
        console.error('[intent.controller]', err);
        return res.status(500).json({ error: 'Intent parsing failed' });
    }
}

/**
 * POST /api/intent/chat
 * Body: { message: string, context?: { city, days, itinerary?: object } }
 * Returns: { reply: string }
 * — Calls Ollama in free-text mode for casual travel conversation.
 */
async function chatHandler(req, res) {
    try {
        const { message, context } = req.body;

        if (!message || typeof message !== 'string') {
            return res.status(400).json({ error: 'message is required' });
        }

        let contextLine = context?.city
            ? `The user is currently planning a trip to ${context.city}${context.days ? ` for ${context.days} days` : ''}.`
            : 'The user is planning a trip.';

        // Attach plan details if available
        if (context?.itinerarySummary) {
            contextLine += `\n\nHere is the current plan summary:\n${context.itinerarySummary}`;
        }

        const prompt = `You are TRAVAULT, a friendly and knowledgeable AI travel assistant.
${contextLine}

Answer the user's question briefly and helpfully based on the current plan if possible. 
Be warm and conversational. Keep the reply under 3 sentences.

User: ${message.trim()}
Assistant:`;

        const response = await axios.post(OLLAMA_URL, {
            model: MODEL_NAME,
            prompt,
            stream: false,
        });


        const reply = (response.data.response || '').trim()
            || "I'm not sure about that, but I'm here to help plan your trip! Ask me anything.";

        return res.json({ reply });

    } catch (err) {
        console.error('[intent.controller/chat] FAILED calling Ollama at:', OLLAMA_URL);
        console.error('Error Details:', err.response?.data || err.message);
        return res.status(500).json({
            error: 'Ollama connection failed',
            reply: "I'm having trouble connecting right now. Please try again in a moment."
        });
    }
}

module.exports = { parseIntent: parseIntentHandler, chat: chatHandler };

