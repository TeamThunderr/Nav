// Itinerary Service — orchestrates agents and DB access
// This is the ONLY place that calls multiple agents in sequence.
//
// Schema alignment:
//   - DB table is 'trips' (supabase.service maps this; we use getItinerary/createTrip aliases)
//   - Activity rows are inserted separately via createActivities()
//   - Column names are normalised to camelCase by supabase.service on read

const fs = require('fs');
const path = require('path');

const supabaseService = require('./supabase.service');
const { calculateRisk } = require('../agents/riskAgent');
const { scoreItinerary } = require('../agents/resilienceAgent');
const { validateConstraints } = require('../agents/constraintAgent');

// ── Fetch + Score ─────────────────────────────────────────────

/**
 * Fetch a trip from DB and attach a live resilience score.
 * @param {string} id - Trip ID
 * @param {object} [context] - Risk context (weather, traffic, etc.)
 */
async function getItineraryWithScore(id, context = {}) {
    const itinerary = await supabaseService.getItinerary(id);
    if (!itinerary) throw new Error('Trip not found');

    const risks = itinerary.activities.map((a) => calculateRisk(a, context));
    const { score, breakdown } = scoreItinerary(itinerary, risks);

    return { ...itinerary, resilienceScore: score, scoreBreakdown: breakdown };
}

// ── Create ─────────────────────────────────────────────────────

/**
 * Generate a new trip with deterministic scheduling.
 * Activities are scheduled sequentially: each starts after the previous
 * activity's duration + slackMinutes.
 *
 * Schema:
 *   - Trip row → trips table (title, start_date, end_date, user_id, status)
 *   - Activity rows → activities table (trip_id, name, order_index, start_time, etc.)
 *
 * @param {object} payload - { name, date, userId, activities[], startTime? }
 * @returns {object} Saved trip + activities + initial resilience score
 */
async function generateItinerary(payload) {
    const { name, date, userId, activities = [] } = payload;

    if (!name || !date) {
        throw new Error('Trip must have a name and date');
    }

    // ── Deterministic scheduling ──────────────────────────────────
    let cursor = payload.startTime || '09:00';

    function addMinutes(timeStr, minutes) {
        const [h, m] = timeStr.split(':').map(Number);
        const total = h * 60 + m + minutes;
        const newH = Math.floor(total / 60) % 24;
        const newM = total % 60;
        return `${String(newH).padStart(2, '0')}:${String(newM).padStart(2, '0')}`;
    }

    const scheduledActivities = activities.map((a, index) => {
        const scheduled = {
            ...a,
            id: a.id || `act-${Date.now()}-${index}`,
            startTime: cursor,
            weight: a.weight ?? 0.5,
            slackMinutes: a.slackMinutes ?? 15,
            durationMin: a.durationMin ?? 60,
            originalIndex: index,
        };
        cursor = addMinutes(cursor, scheduled.durationMin + scheduled.slackMinutes);
        return scheduled;
    });

    // ── Constraint check before persisting ────────────────────────
    const proposedOrder = scheduledActivities.map((a) => a.id);
    const { valid, violations } = validateConstraints(proposedOrder, scheduledActivities);

    const hardViolations = violations.filter((v) => v.type === 'HARD');
    if (!valid || hardViolations.length > 0) {
        throw new Error(
            `Trip violates hard constraints: ${hardViolations.map((v) => v.message).join('; ')}`
        );
    }

    // ── Persist trip row ───────────────────────────────────────────
    const tripPayload = {
        title: name,
        start_date: date,
        end_date: date,          // single-day default; multi-day trips pass end_date separately
        user_id: userId || null,
        status: 'draft',
    };
    const savedTrip = await supabaseService.createTrip(tripPayload);

    // ── Persist activity rows ──────────────────────────────────────
    const savedActivities = await supabaseService.createActivities(savedTrip.id, scheduledActivities);

    // ── Initial resilience score ───────────────────────────────────
    const risks = scheduledActivities.map((a) => calculateRisk(a, {}));
    const { score, breakdown } = scoreItinerary({ activities: scheduledActivities }, risks);

    return {
        ...savedTrip,
        activities: savedActivities,
        resilienceScore: score,
        scoreBreakdown: breakdown,
        constraintWarnings: violations.filter((v) => v.type === 'SOFT'),
    };
}

const CITY_SPOTS = {
    "Chennai": {
        "Marina Beach": { coords: [80.2824, 13.0491], desc: "The world's second-longest beach, offering stunning sunrise views and local street food stalls." },
        "Kapaleeshwarar Temple": { coords: [80.2699, 13.0338], desc: "An ancient Dravidian-style temple dedicated to Lord Shiva, located in the heart of Mylapore." },
        "Elliot's Beach": { coords: [80.3013, 12.9996], desc: "A popular, cleaner alternative to Marina, great for evening strolls and visiting the Schmidt Memorial." },
        "Government Museum": { coords: [80.2576, 13.0695], desc: "One of the oldest museums in India, featuring extensive bronzes and archaeological galleries." },
        "Fort St. George": { coords: [80.2888, 13.0801], desc: "The first English fortress in India, founded in 1644, now a museum and seat of the state government." },
        "Guindy National Park": { coords: [80.2227, 13.0102], desc: "One of the few national parks situated inside a city, home to blackbucks and various bird species." },
        "Birla Planetarium": { coords: [80.2443, 13.0118], desc: "A modern planetarium offering cosmic shows and educational exhibits about space." },
        "Santhome Basilica": { coords: [80.2793, 13.0292], desc: "A neo-Gothic cathedral built over the tomb of St. Thomas, one of the twelve apostles of Jesus." },
        "Arignar Anna Zoological Park": { coords: [80.0818, 12.8791], desc: "A massive zoo featuring a safari park, elephant enclosures, and diverse wildlife." },
        "Parthasarathy Temple": { coords: [80.2764, 13.0543], desc: "An 8th-century temple dedicated to Lord Krishna, known for its intricate carvings." },
        "DakshinaChitra": { coords: [80.2464, 12.8252], desc: "A living museum showcasing the heritage of South India through traditional houses and crafts." },
        "Broken Bridge": { coords: [80.2721, 13.0031], desc: "A partially collapsed bridge offering a quiet view of the Adyar River meeting the sea." },
        "Thousand Lights Mosque": { coords: [80.2536, 13.0614], desc: "A multi-domed mosque known for its beautiful architecture and many lamps." },
        "Express Avenue Mall": { coords: [80.2625, 13.0583], desc: "One of the largest shopping malls in South India, perfect for fashion and dining." }
    },
    "Ooty": {
        "Ooty Lake": { coords: [76.6924, 11.4087], desc: "An artificial lake perfect for boating amidst the scenic Nilgiri mountains." },
        "Botanical Garden": { coords: [76.7112, 11.4194], desc: "A lush garden featuring thousands of exotic plant species and a fossilized tree trunk." },
        "Doddabetta Peak": { coords: [76.7369, 11.4011], desc: "The highest peak in the Nilgiris, offering panoramic views of the entire hill station." }
    }
};

/**
 * Generate a plan based on user intent using real JSON data.
 * @param {object} intent - { city, start_date, end_date, travel_style, group_type }
 */
async function generatePlanFromIntent(intent) {
    const {
        city,
        start_date,
        end_date,
        preferred_spots = [],
        excluded_spots = [],
        ai_comment,
        food_preference,
        pace,
        positional_overrides = []
    } = intent;

    const activeCity = city || 'Chennai';
    console.log(`[ItineraryService] Generating plan for city: ${activeCity}`);

    // Load data
    const destinations = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/destinations.json'), 'utf8'));
    const nearby = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/nearby.json'), 'utf8'));

    // Find city data
    let cityData = null;
    let stateName = '';
    const cityNameLower = activeCity.toLowerCase();

    for (const [state, data] of Object.entries(destinations.India)) {
        const found = data.major_cities?.find(c => c.city.toLowerCase() === cityNameLower);
        if (found) {
            cityData = found;
            stateName = state;
            break;
        }
    }

    if (!cityData) throw new Error(`City ${activeCity} not found in database`);

    const cityDisplayName = cityData.city;
    const citySpots = CITY_SPOTS[cityDisplayName] || {};

    // Calculate days
    const start = new Date(start_date || new Date().toISOString().split('T')[0]);
    const end = new Date(end_date || new Date(start.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]);
    const diffTime = Math.abs(end - start);
    const numDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

    // Filter and distribute attractions
    let allAttractions = cityData.top_attractions || [];

    // 1. Remove excluded spots
    if (excluded_spots.length > 0) {
        allAttractions = allAttractions.filter(a => !excluded_spots.includes(a));
    }

    // 2. Add preferred spots (and move to front)
    if (preferred_spots.length > 0) {
        // Remove them from existing list first to avoid duplicates
        const filtered = allAttractions.filter(a => !preferred_spots.includes(a));
        allAttractions = [...preferred_spots, ...filtered];
    }

    const attractionsPerDay = Math.ceil(allAttractions.length / numDays);

    const days = [];
    for (let i = 0; i < numDays; i++) {
        const dayNumber = i + 1;
        const dayOverrides = positional_overrides.filter(o => o.day === dayNumber);

        // Initial set of attractions for this day
        let dayAttractions = allAttractions.slice(i * attractionsPerDay, (i + 1) * attractionsPerDay).slice(0, 3);

        // Apply positional overrides (e.g., "Marina Beach as 2nd spot")
        dayOverrides.forEach(override => {
            const { spot, index } = override;
            const targetIdx = index - 1; // Convert 1-based index to 0-based

            if (targetIdx >= 0 && targetIdx < 3) {
                // Remove the spot if it already exists in the day's list to avoid duplicates
                dayAttractions = dayAttractions.filter(s => s !== spot);

                // Insert the spot at the desired index
                dayAttractions.splice(targetIdx, 0, spot);

                // Keep only the top 3 spots for the day
                dayAttractions = dayAttractions.slice(0, 3);
            }
        });

        const dayActivities = [];

        // Helper to pick a restaurant
        const getFood = (attractionIdx) => {
            const attrName = dayAttractions[attractionIdx] || dayAttractions[0];
            const foodList = nearby[stateName]?.[cityDisplayName]?.[attrName]?.nearby_food || [];

            if (food_preference && foodList.length > 0) {
                const preferenceLower = food_preference.toLowerCase();
                const matched = foodList.filter(f => f.toLowerCase().includes(preferenceLower));
                if (matched.length > 0) return matched[Math.floor(Math.random() * matched.length)];
            }

            return foodList.length > 0 ? foodList[Math.floor(Math.random() * foodList.length)] : 'Local Restaurant';
        };

        // 1. Breakfast (08:00 AM)
        dayActivities.push({
            id: `food-b-${Date.now()}-${i}`,
            name: `${getFood(0)} (Breakfast)`,
            category: 'food',
            time: '08:00 AM',
            duration: '1 hr',
            description: 'Start your day with a traditional breakfast at a local favorite.',
            coords: citySpots[dayAttractions[0]]?.coords || [80.2707, 13.0827],
            nearby_food: [],
            nearby_accommodation: []
        });

        // 2. Attractions interspereced with Lunch
        dayAttractions.forEach((name, idx) => {
            const spotInfo = citySpots[name] || {};
            const coords = spotInfo.coords || [80.2707 + (Math.random() - 0.5) * 0.05, 13.0827 + (Math.random() - 0.5) * 0.05];
            const nearbyInfo = nearby[stateName]?.[cityDisplayName]?.[name] || {};

            const attractionDuration = pace === 'slow' ? '3h' : pace === 'fast' ? '1.5h' : '2h';
            const lunchDuration = pace === 'slow' ? '2 hrs' : pace === 'fast' ? '1 hr' : '1.5 hrs';

            dayActivities.push({
                id: `act-${Date.now()}-${i}-${idx}`,
                name: name,
                category: 'attraction',
                time: idx === 0 ? '10:00 AM' : idx === 1 ? '02:30 PM' : '04:30 PM',
                duration: attractionDuration,
                description: spotInfo.desc || `A top-rated cultural destination in ${cityDisplayName}. Discover local heritage and architecture.`,
                coords: coords,
                nearby_food: nearbyInfo.nearby_food || [],
                nearby_accommodation: nearbyInfo.nearby_accommodation || []
            });

            // Insert Lunch after first attraction
            if (idx === 0) {
                dayActivities.push({
                    id: `food-l-${Date.now()}-${i}`,
                    name: `${getFood(0)} (Lunch)`,
                    category: 'food',
                    time: '12:30 PM',
                    duration: lunchDuration,
                    description: 'Relax and enjoy local delicacies for lunch.',
                    coords: coords,
                    nearby_food: [],
                    nearby_accommodation: []
                });
            }
        });

        // 3. Dinner (07:30 PM)
        dayActivities.push({
            id: `food-d-${Date.now()}-${i}`,
            name: `${getFood(dayAttractions.length - 1)} (Dinner)`,
            category: 'food',
            time: '07:30 PM',
            duration: '2 hrs',
            description: 'Wrap up your day with a satisfying dinner.',
            coords: citySpots[dayAttractions[dayAttractions.length - 1]]?.coords || [80.2707, 13.0827],
            nearby_food: [],
            nearby_accommodation: []
        });

        days.push({
            label: `Day ${i + 1}`,
            date: new Date(start.getTime() + i * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
            activities: dayActivities
        });
    }

    return {
        cityName: cityDisplayName,
        days,
        center: citySpots[allAttractions[0]]?.coords || [80.2707, 13.0827],
        aiComment: ai_comment
    };
}

async function getCityData(city) {
    const destinations = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/destinations.json'), 'utf8'));

    for (const [state, data] of Object.entries(destinations.India)) {
        const found = data.major_cities?.find(c => c.city.toLowerCase() === city.toLowerCase());
        if (found) return found;
    }
    return null;
}

// ── Update ─────────────────────────────────────────────────────

async function createItinerary(data) {
    return supabaseService.createTrip(data);
}

async function updateItinerary(id, data) {
    return supabaseService.updateTrip(id, data);
}

module.exports = {
    getItineraryWithScore,
    generateItinerary,
    createItinerary,
    updateItinerary,
    generatePlanFromIntent,
};
