// Supabase Service — ONLY place that reads/writes to the database
// No agent or controller should import @supabase/supabase-js directly.

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function getItinerary(id) {
    const { data, error } = await supabase
        .from('itineraries')
        .select('*, activities(*)')
        .eq('id', id)
        .single();
    if (error) throw error;
    return data;
}

async function createItinerary(payload) {
    const { data, error } = await supabase
        .from('itineraries')
        .insert(payload)
        .select()
        .single();
    if (error) throw error;
    return data;
}

async function updateItinerary(id, payload) {
    const { data, error } = await supabase
        .from('itineraries')
        .update(payload)
        .eq('id', id)
        .select()
        .single();
    if (error) throw error;
    return data;
}

module.exports = { supabase, getItinerary, createItinerary, updateItinerary };
