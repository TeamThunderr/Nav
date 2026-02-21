// Itinerary Service — orchestrates agents and DB access
// This is the ONLY place that calls multiple agents in sequence.

const supabaseService = require('./supabase.service');
const { calculateRisk } = require('../agents/riskAgent');
const { scoreItinerary } = require('../agents/resilienceAgent');

async function getItineraryWithScore(id) {
    const itinerary = await supabaseService.getItinerary(id);
    if (!itinerary) throw new Error('Itinerary not found');

    const risks = itinerary.activities.map((a) => calculateRisk(a, {}));
    const { score, breakdown } = scoreItinerary(itinerary, risks);

    return { ...itinerary, resilienceScore: score, scoreBreakdown: breakdown };
}

async function createItinerary(data) {
    return supabaseService.createItinerary(data);
}

async function updateItinerary(id, data) {
    return supabaseService.updateItinerary(id, data);
}

module.exports = { getItineraryWithScore, createItinerary, updateItinerary };
