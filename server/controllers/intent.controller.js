const { parseIntent } = require('../agents/intentAgent');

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

module.exports = { parseIntent: parseIntentHandler };
