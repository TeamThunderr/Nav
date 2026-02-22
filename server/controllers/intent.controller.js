'use strict';

const { parseIntent } = require('../agents/intentAgent');
const { generateSmartPlan, localReorder } = require('../services/smart-planner.service');
const axios = require('axios');

const OLLAMA_URL = process.env.OLLAMA_URL;
const MODEL_NAME = process.env.OLLAMA_MODEL || 'llama3';

// ── Parse Intent ──────────────────────────────────────────────
async function parseIntentHandler(req, res) {
    try {
        const { transcript, previousIntent } = req.body;
        if (!transcript || typeof transcript !== 'string') return res.status(400).json({ error: 'transcript is required' });
        if (transcript.trim().length > 500) return res.status(400).json({ error: 'transcript too long' });
        const intent = await parseIntent(transcript, previousIntent);
        return res.json({ transcript, intent, parsed_at: new Date().toISOString() });
    } catch (err) {
        console.error('[intent.controller/parse] Primary Ollama FAILED, trying localhost...');
        try {
            const localhostUrl = OLLAMA_URL.replace(/192\.168\.1\.90/, 'localhost');
            const intent = await parseIntent(transcript, previousIntent, localhostUrl);
            return res.json({ transcript, intent, parsed_at: new Date().toISOString(), note: 'Parsed via localhost fallback' });
        } catch (localErr) {
            console.error('[intent.controller/parse] ALL Ollama attempts failed:', localErr.message);
            return res.status(500).json({ error: 'Intent parsing failed' });
        }
    }
}

// ── Chat with Ollama ──────────────────────────────────────────
async function chatHandler(req, res) {
    try {
        const { message, context } = req.body;
        if (!message || typeof message !== 'string') return res.status(400).json({ error: 'message is required' });
        let contextLine = context?.city
            ? `The user is planning a trip to ${context.city}${context.days ? ` for ${context.days} days` : ''}.`
            : 'The user is planning a trip.';
        if (context?.itinerarySummary) contextLine += `\n\nPlan summary:\n${context.itinerarySummary}`;
        const prompt = `You are TRAVAULT, a friendly AI travel assistant.\n${contextLine}\n\nAnswer briefly (under 3 sentences).\n\nUser: ${message.trim()}\nAssistant:`;
        const response = await axios.post(OLLAMA_URL, { model: MODEL_NAME, prompt, stream: false });
        const reply = (response.data.response || '').trim() || "I'm here to help plan your trip!";
        return res.json({ reply });
    } catch (err) {
        console.error('[intent.controller/chat]', err.message);
        return res.status(500).json({ error: 'Ollama connection failed', reply: "Connection issue. Please retry." });
    }
}

// ── Smart Plan (v2) ───────────────────────────────────────────
async function smartPlanHandler(req, res) {
    try {
        if (!req.body.city) return res.status(400).json({ error: 'city is required' });
        const result = await generateSmartPlan(req.body);
        return res.json(result);
    } catch (err) {
        console.error('[intent.controller/smart-plan] FAILED calling primary Ollama at:', OLLAMA_URL);

        // Final Mock Fallback for Hackathon Stability (instead of broken prompt/axios fallback)
        const mockReplies = [
            `That sounds like a great addition to your trip!`,
            "I've noted that preference. Anything else you'd like to adjust?",
            "Interesting choice! I'll keep that in mind as we refine your itinerary.",
            "I'm currently in offline mode, but I'm still here to help with your planning!"
        ];
        const reply = mockReplies[Math.floor(Math.random() * mockReplies.length)];

        return res.json({
            reply,
            offline: true,
            warning: 'Running in offline/mock mode due to LLM connectivity issues.'
        });
    }
}

// ── Local Reorder Handler ──────────────────────────────────────
async function localReorderHandler(req, res) {
    try {
        const { currentPlan, currentTime, disruption } = req.body;
        if (!currentPlan || !currentTime || !disruption) {
            return res.status(400).json({ error: 'currentPlan, currentTime, and disruption are required' });
        }
        const result = localReorder(currentPlan, currentTime, disruption);
        return res.json(result);
    } catch (err) {
        console.error('[intent.controller/local-reorder]', err.message);
        return res.status(500).json({ error: 'Local reorder failed', details: err.message });
    }
}

module.exports = {
    parseIntent: parseIntentHandler,
    chat: chatHandler,
    smartPlan: smartPlanHandler,
    localReorder: localReorderHandler,
};
