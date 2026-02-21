// Simulation controller — powers demo/judge mode
// No auth required. Uses pre-built sample itineraries.

const SAMPLE_ITINERARY = {
    id: 'sample-001',
    name: 'Goa Weekend Trip',
    activities: [
        { id: 'act-1', name: 'Airport Pickup', startTime: '09:00', durationMin: 60, weight: 0.9, slackMinutes: 30 },
        { id: 'act-2', name: 'Hotel Check-in', startTime: '10:30', durationMin: 30, weight: 0.8, slackMinutes: 20 },
        { id: 'act-3', name: 'Beach Lunch', startTime: '12:00', durationMin: 90, weight: 0.6, slackMinutes: 60 },
        { id: 'act-4', name: 'Water Sports', startTime: '14:00', durationMin: 120, weight: 0.7, slackMinutes: 15 },
        { id: 'act-5', name: 'Sunset Cruise', startTime: '17:00', durationMin: 90, weight: 1.0, slackMinutes: 10 },
    ],
};

async function getSampleItinerary(req, res) {
    res.json(SAMPLE_ITINERARY);
}

async function runSimulation(req, res) {
    try {
        const { disruptedActivityId } = req.body;
        // TODO: Run full agent pipeline on sample itinerary
        res.json({
            message: 'Simulation stub',
            disruptedActivityId,
            sample: SAMPLE_ITINERARY,
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

module.exports = { getSampleItinerary, runSimulation };
