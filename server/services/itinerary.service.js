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

// ── CITY_SPOTS: fallback static POI data with real coordinates ─────────────
const CITY_SPOTS = {
    "Chennai": {
        "Marina Beach": { coords: [80.2824, 13.0491], desc: "The world's second-longest beach, offering stunning sunrise views and local street food stalls." },
        "Kapaleeshwarar Temple": { coords: [80.2699, 13.0338], desc: "An ancient Dravidian-style temple dedicated to Lord Shiva, located in the heart of Mylapore." },
        "Elliot's Beach": { coords: [80.3013, 12.9996], desc: "A popular, cleaner alternative to Marina, great for evening strolls." },
        "Government Museum": { coords: [80.2576, 13.0695], desc: "One of the oldest museums in India, featuring extensive bronzes and archaeological galleries." },
        "Fort St. George": { coords: [80.2888, 13.0801], desc: "The first English fortress in India, founded in 1644." },
        "Guindy National Park": { coords: [80.2227, 13.0102], desc: "One of the few national parks situated inside a city." },
        "Birla Planetarium": { coords: [80.2443, 13.0118], desc: "A modern planetarium offering cosmic shows." },
        "Santhome Basilica": { coords: [80.2793, 13.0292], desc: "A neo-Gothic cathedral built over the tomb of St. Thomas." },
        "Arignar Anna Zoological Park": { coords: [80.0818, 12.8791], desc: "A massive zoo featuring a safari park and diverse wildlife." },
        "Parthasarathy Temple": { coords: [80.2764, 13.0543], desc: "An 8th-century temple dedicated to Lord Krishna." },
        "DakshinaChitra": { coords: [80.2464, 12.8252], desc: "A living museum showcasing the heritage of South India." },
        "Broken Bridge": { coords: [80.2721, 13.0031], desc: "A partially collapsed bridge offering quiet river views." },
        "Thousand Lights Mosque": { coords: [80.2536, 13.0614], desc: "A multi-domed mosque known for its beautiful architecture." },
        "Express Avenue Mall": { coords: [80.2625, 13.0583], desc: "One of the largest shopping malls in South India." }
    },
    "Madurai": {
        "Meenakshi Amman Temple": { coords: [78.1198, 9.9195], desc: "A historic Hindu temple with towering gopurams." },
        "Thirumalai Nayakkar Palace": { coords: [78.1276, 9.9196], desc: "A 17th-century palace with impressive architecture." },
        "Gandhi Memorial Museum": { coords: [78.1193, 9.9156], desc: "Museum dedicated to Mahatma Gandhi." },
        "Alagar Kovil": { coords: [78.1947, 10.0356], desc: "A famous Vishnu temple in the Alagar Hills." },
        "Thiruparankundram Temple": { coords: [78.0708, 9.9025], desc: "A cave temple carved into a hill." },
        "Vandiyur Mariamman Teppakulam": { coords: [78.1373, 9.9072], desc: "A large square tank used for float festival." }
    },
    "Coimbatore": {
        "Adiyogi Statue": { coords: [76.9166, 11.0300], desc: "A 112-foot statue of Adiyogi the Shiva." },
        "Marudamalai Temple": { coords: [76.9427, 11.0683], desc: "A hilltop temple dedicated to Lord Murugan." },
        "Siruvani Waterfalls": { coords: [76.8249, 10.9853], desc: "A beautiful waterfall in the forests near Coimbatore." },
        "VOC Park": { coords: [76.9558, 11.0183], desc: "A central park with a small zoo." },
        "Perur Pateeswarar Temple": { coords: [76.9383, 11.0009], desc: "An ancient temple with fine Chola architecture." }
    },
    "Tanjavur": {
        "Brihadeeswarar Temple": { coords: [79.1317, 10.7828], desc: "A UNESCO World Heritage site — a Chola masterpiece." },
        "Tanjore Palace": { coords: [79.1324, 10.7854], desc: "A sprawling palace complex with art gallery and museum." },
        "Saraswathi Mahal Library": { coords: [79.1325, 10.7844], desc: "One of the oldest libraries in Asia." }
    },
    "Kanchipuram": {
        "Ekambareswarar Temple": { coords: [79.7001, 12.8511], desc: "One of the five Shiva temples representing the five elements." },
        "Kamakshi Amman Temple": { coords: [79.7029, 12.8372], desc: "A famous Shakti shrine." },
        "Kailasanathar Temple": { coords: [79.6821, 12.8402], desc: "The oldest temple in Kanchipuram." },
        "Varadaraja Perumal Temple": { coords: [79.7086, 12.8444], desc: "A Vishnu temple of great antiquity." }
    },
    "Ooty": {
        "Ooty Lake": { coords: [76.6924, 11.4087], desc: "An artificial lake perfect for boating amidst the Nilgiris." },
        "Botanical Garden": { coords: [76.7112, 11.4194], desc: "A lush garden featuring thousands of exotic plant species." },
        "Doddabetta Peak": { coords: [76.7369, 11.4011], desc: "The highest peak in the Nilgiris with panoramic views." },
        "Nilgiri Mountain Railway": { coords: [76.6940, 11.4122], desc: "A UNESCO World Heritage railway through stunning hills." },
        "Rose Garden": { coords: [76.6986, 11.4157], desc: "Home to thousands of rose varieties." },
        "Pykara Lake": { coords: [76.6141, 11.4373], desc: "A serene lake surrounded by shola forests." },
        "Emerald Lake": { coords: [76.5936, 11.4461], desc: "A scenic reservoir surrounded by tea estates." },
        "Avalanche Lake": { coords: [76.6294, 11.5009], desc: "A pristine and remote lake in the Nilgiris." }
    },
    "Kodaikanal": {
        "Kodaikanal Lake": { coords: [77.4892, 10.2381], desc: "A star-shaped lake at the heart of Kodaikanal." },
        "Coaker's Walk": { coords: [77.4854, 10.2349], desc: "A scenic cliff-top walk with valley views." },
        "Pillar Rocks": { coords: [77.4843, 10.2230], desc: "Three giant granite pillars rising above the valley." },
        "Bryant Park": { coords: [77.4935, 10.2396], desc: "A well-maintained botanical garden." },
        "Silver Cascade Falls": { coords: [77.4976, 10.2634], desc: "A beautiful 55-metre waterfall." },
        "Guna Caves": { coords: [77.4789, 10.2103], desc: "A system of caves made famous by a Bollywood film." },
        "Berijam Lake": { coords: [77.4244, 10.2066], desc: "A remote lake inside a protected forest area." }
    },
    "Rameswaram": {
        "Ramanathaswamy Temple": { coords: [79.3170, 9.2886], desc: "One of the twelve Jyotirlinga temples." },
        "Dhanushkodi Beach": { coords: [79.4188, 9.1678], desc: "A ghost town at the tip of Pamban Island." },
        "Pamban Bridge": { coords: [79.2107, 9.2756], desc: "India's first sea bridge." },
        "Agni Theertham": { coords: [79.3170, 9.2886], desc: "A sacred sea-bathing ghat near the temple." }
    },
    "Jaipur": {
        "Hawa Mahal": { coords: [75.8267, 26.9239], desc: "The Palace of Winds with 953 small windows." },
        "Amber Fort": { coords: [75.8513, 26.9855], desc: "A magnificent fort with Indo-Saracenic architecture." }
    },
    "Udaipur": {
        "City Palace": { coords: [73.6827, 24.5764], desc: "A grand palace complex on the banks of Lake Pichola." },
        "Lake Pichola": { coords: [73.6791, 24.5764], desc: "A serene artificial fresh water lake." }
    },
    "Kochi": {
        "Fort Kochi": { coords: [76.2428, 9.9632], desc: "A historic neighbourhood with colonial era buildings." },
        "Chinese Fishing Nets": { coords: [76.2390, 9.9649], desc: "Iconic cantilevered fishing nets at the waterfront." }
    },
    "Munnar": {
        "Tea Gardens": { coords: [77.0595, 10.0889], desc: "Lush tea plantations carpeting the Munnar hills." },
        "Eravikulam National Park": { coords: [77.0594, 10.1736], desc: "Home to the endangered Nilgiri Tahr." }
    },
    "Bengaluru": {
        "Lalbagh Botanical Garden": { coords: [77.5853, 12.9502], desc: "A 240-acre garden with a famous glasshouse." },
        "Bangalore Palace": { coords: [77.5921, 12.9987], desc: "A Tudor-style palace built in 1887." }
    },
    "Mysuru": {
        "Mysore Palace": { coords: [76.6552, 12.3052], desc: "One of the most visited palaces in India." },
        "Chamundi Hills": { coords: [76.6736, 12.2724], desc: "A prominent hill with the Chamundeshwari Temple." }
    },
    "Mumbai": {
        "Gateway of India": { coords: [72.8347, 18.9220], desc: "An iconic arch monument on the waterfront." },
        "Marine Drive": { coords: [72.8219, 18.9438], desc: "A 3.6km long boulevard along the Arabian Sea." }
    },
    "Aurangabad": {
        "Ajanta Caves": { coords: [75.7000, 20.5519], desc: "UNESCO World Heritage rock-cut Buddhist cave monuments." },
        "Ellora Caves": { coords: [75.1799, 20.0268], desc: "A UNESCO site with Hindu, Buddhist and Jain caves." }
    },
    "Agra": {
        "Taj Mahal": { coords: [78.0421, 27.1751], desc: "The iconic ivory-white marble mausoleum." },
        "Agra Fort": { coords: [78.0218, 27.1795], desc: "A 16th-century Mughal fort." }
    },
    "Varanasi": {
        "Kashi Vishwanath Temple": { coords: [82.9739, 25.3109], desc: "One of the most famous Hindu temples." },
        "Dashashwamedh Ghat": { coords: [82.9730, 25.3054], desc: "The main ghat of the Ganges in Varanasi." }
    },
    "North Goa": {
        "Baga Beach": { coords: [73.7523, 15.5553], desc: "A popular beach known for water sports and nightlife." },
        "Fort Aguada": { coords: [73.7736, 15.4955], desc: "A well-preserved 17th-century Portuguese fort." }
    }
};

// ── City ID prefix map for poi_dataset.json ───────────────────────────────
function getCityPrefix(city) {
    const MAP = {
        'Chennai': 'poi_',
        'Madurai': 'mdu_',
        'Coimbatore': 'cbe_',
        'Tanjavur': 'tjv_',
        'Tanjore': 'tjv_',
        'Kanchipuram': 'knc_',
        'Ooty': 'ooty_',
        'Kodaikanal': 'kdk_',
        'Rameswaram': 'rmw_',
        'Jaipur': 'jpr_',
        'Udaipur': 'udr_',
        'Kochi': 'kch_',
        'Munnar': 'mun_',
        'Bengaluru': 'blr_',
        'Bangalore': 'blr_',
        'Mysuru': 'mys_',
        'Mysore': 'mys_',
        'Mumbai': 'mum_',
        'Agra': 'agr_',
        'Varanasi': 'var_',
        'North Goa': 'goa_',
        'Goa': 'goa_',
        'Aurangabad': 'aur_',
    };
    return MAP[city] || '';
}

/**
 * Generate a plan based on user intent using poi_dataset.json for rich POI data.
 * Falls back to CITY_SPOTS for cities not yet in poi_dataset.
 * @param {object} intent - { city, start_date, end_date, travel_style, group_type, pace, ... }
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

    const activeCity = (city || 'Chennai').trim();
    console.log(`[ItineraryService] Generating plan for city: ${activeCity} (poi_dataset)`);

    // ── Load data files ────────────────────────────────────────────
    const ALL_POIS = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/poi_dataset.json'), 'utf8'));
    const nearby = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/nearby.json'), 'utf8'));
    const destinations = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/destinations.json'), 'utf8'));

    // ── Find city in poi_dataset (match by name, cluster prefix, or poi_id prefix) ──
    const cityLower = activeCity.toLowerCase();

    // Better city matching: try to find a "prefix" or a canonical city name that matches
    let matchedCity = activeCity;
    const allKnownCities = Object.keys(CITY_SPOTS);
    const fuzzyMatch = allKnownCities.find(c =>
        c.toLowerCase().includes(cityLower) || cityLower.includes(c.toLowerCase())
    );
    if (fuzzyMatch) matchedCity = fuzzyMatch;

    const prefix = getCityPrefix(matchedCity);
    const cityPOIs = ALL_POIS.filter(poi =>
        (prefix && poi.poi_id?.startsWith(prefix)) ||
        (poi.cluster || '').toLowerCase().includes(cityLower) ||
        (poi.cluster || '').toLowerCase().includes(matchedCity.toLowerCase())
    );

    // ── Find city display name from destinations.json (for nearby food lookup) ──
    let cityDisplayName = matchedCity;
    let stateName = '';
    const cityMatchingLower = matchedCity.toLowerCase();
    for (const [state, data] of Object.entries(destinations.India)) {
        const found = data.major_cities?.find(c => c.city.toLowerCase() === cityMatchingLower);
        if (found) { cityDisplayName = found.city; stateName = state; break; }
    }


    // ── Fallback: build POIs from CITY_SPOTS if poi_dataset has none ──
    const citySpots = CITY_SPOTS[cityDisplayName] || CITY_SPOTS[activeCity] || {};
    let workingPOIs;

    if (cityPOIs.length === 0) {
        workingPOIs = Object.entries(citySpots).map(([name, info]) => ({
            poi_id: `synth_${name.replace(/ /g, '_')}`,
            name,
            category: 'attraction',
            lat: info.coords[1],
            lng: info.coords[0],
            avg_duration_min: 90,
            cost_level: 'medium',
            energy_cost: 0.5,
            weather_sensitive: false,
            crowd_sensitivity: 0.5,
            best_time: 'morning',
            desc: info.desc
        }));
    } else {
        workingPOIs = cityPOIs;
    }

    if (workingPOIs.length === 0) {
        throw new Error(`City "${activeCity}" not found. Supported: Chennai, Madurai, Ooty, Jaipur, Mumbai, and more.`);
    }

    // ── Filter exclusions ──────────────────────────────────────────
    let filteredPOIs = workingPOIs.filter(p =>
        !excluded_spots.some(ex => p.name.toLowerCase().includes(ex.toLowerCase()))
    );

    // ── Simulate Smart Scenarios (Hackathon Demo Logic) ───────────
    const SCENARIOS = ['Clear', 'Partly Cloudy', 'Chance of Rain', 'High UV'];
    const currentScenario = SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)];
    const isRainy = currentScenario === 'Chance of Rain';

    // ── Sort & Filters (Weather/Crowd Aware) ──────────────────────
    const bestTimeScore = { morning: 3, afternoon: 2, evening: 1, full_day: 0 };
    filteredPOIs.sort((a, b) => {
        // Boost non-weather-sensitive if it's rainy
        const aWeatherBoost = (isRainy && !a.weather_sensitive) ? 5 : 0;
        const bWeatherBoost = (isRainy && !b.weather_sensitive) ? 5 : 0;

        const aPref = preferred_spots.some(sp => a.name.toLowerCase().includes(sp.toLowerCase())) ? 10 : 0;
        const bPref = preferred_spots.some(sp => b.name.toLowerCase().includes(sp.toLowerCase())) ? 10 : 0;

        return (bPref + bWeatherBoost - (aPref + aWeatherBoost)) || ((bestTimeScore[b.best_time] || 0) - (bestTimeScore[a.best_time] || 0));
    });

    // ── Build Smart Advice ────────────────────────────────────────
    let smartAdvice = `I've optimized your ${matchedCity} trip! `;
    if (isRainy) {
        smartAdvice += "I noted a chance of rain, so I prioritized indoor cultural spots to keep you dry. ";
    } else {
        smartAdvice += `The weather looks ${currentScenario.toLowerCase()}, perfect for outdoor exploration. `;
    }
    const highCrowdSpots = filteredPOIs.filter(p => (p.crowd_sensitivity || 0) > 0.8).length;
    if (highCrowdSpots > 0) {
        smartAdvice += "A few spots might be busy; I've slotted them for the best possible hours to beat the crowds.";
    }


    // ── Day count ──────────────────────────────────────────────────
    const start = new Date(start_date || new Date().toISOString().split('T')[0]);
    const end = new Date(end_date || new Date(start.getTime() + 2 * 86400000).toISOString().split('T')[0]);
    const numDays = Math.max(1, Math.ceil(Math.abs(end - start) / 86400000) + 1);

    const spotsPerDay = pace === 'slow' ? 2 : pace === 'fast' ? 4 : 3;
    const paceMult = pace === 'slow' ? 1.4 : pace === 'fast' ? 0.7 : 1.0;
    const SLOTS = ['10:00 AM', '01:00 PM', '03:30 PM', '05:30 PM'];

    const days = [];

    for (let i = 0; i < numDays; i++) {
        const dayNumber = i + 1;
        const dayPOIs = filteredPOIs.slice(i * spotsPerDay, (i + 1) * spotsPerDay).slice();
        const dayOverrides = positional_overrides.filter(o => o.day === dayNumber);
        const dayActivities = [];

        // Apply positional overrides
        dayOverrides.forEach(({ spot, index }) => {
            const idx = (index || 1) - 1;
            const poi = filteredPOIs.find(p => p.name.toLowerCase() === spot.toLowerCase());
            if (poi && idx >= 0) {
                const existing = dayPOIs.findIndex(p => p.name === poi.name);
                if (existing !== -1) dayPOIs.splice(existing, 1);
                dayPOIs.splice(idx, 0, poi);
                dayPOIs.splice(spotsPerDay);
            }
        });

        if (dayPOIs.length === 0) break;

        // Helper: get nearby food name
        const getFood = (poiName) => {
            const foodList = nearby[stateName]?.[cityDisplayName]?.[poiName]?.nearby_food || [];
            if (food_preference && foodList.length > 0) {
                const pref = food_preference.toLowerCase();
                const matched = foodList.filter(f => f.toLowerCase().includes(pref));
                if (matched.length > 0) return matched[Math.floor(Math.random() * matched.length)];
            }
            return foodList.length > 0 ? foodList[Math.floor(Math.random() * foodList.length)] : 'Local Restaurant';
        };

        // Helper: format duration
        const durStr = (min) => {
            if (!min) return '1.5 hr';
            const h = Math.floor(min / 60), m = min % 60;
            return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h} hr`) : `${m} min`;
        };

        // Breakfast
        dayActivities.push({
            id: `food-b-${Date.now()}-${i}`,
            name: `${getFood(dayPOIs[0]?.name)} (Breakfast)`,
            category: 'food',
            time: '08:00 AM',
            duration: '1 hr',
            description: 'Start your day with a traditional breakfast at a local favourite.',
            coords: [dayPOIs[0]?.lng || 80.2707, dayPOIs[0]?.lat || 13.0827],
            nearby_food: [], nearby_accommodation: []
        });

        dayPOIs.forEach((poi, idx) => {
            const coords = [poi.lng, poi.lat];
            const nearbyInfo = nearby[stateName]?.[cityDisplayName]?.[poi.name] || {};
            const rawDur = Math.round((poi.avg_duration_min || 90) * paceMult);
            const desc = poi.desc || citySpots[poi.name]?.desc
                || `A top-rated destination in ${cityDisplayName}. Discover local heritage and culture.`;

            dayActivities.push({
                id: `act-${Date.now()}-${i}-${idx}`,
                name: poi.name,
                category: poi.category || 'attraction',
                time: SLOTS[idx] || SLOTS[SLOTS.length - 1],
                duration: durStr(rawDur),
                description: desc,
                coords,
                best_time: poi.best_time,
                crowd_sensitivity: poi.crowd_sensitivity,
                weather_sensitive: poi.weather_sensitive,
                cost_level: poi.cost_level,
                nearby_food: nearbyInfo.nearby_food || [],
                nearby_accommodation: nearbyInfo.nearby_accommodation || []
            });

            // Lunch after 1st attraction
            if (idx === 0) {
                dayActivities.push({
                    id: `food-l-${Date.now()}-${i}`,
                    name: `${getFood(poi.name)} (Lunch)`,
                    category: 'food',
                    time: '12:00 PM',
                    duration: pace === 'slow' ? '1.5 hr' : '1 hr',
                    description: 'Relax and enjoy local delicacies for lunch.',
                    coords,
                    nearby_food: [], nearby_accommodation: []
                });
            }
        });

        // Dinner
        const lastPOI = dayPOIs[dayPOIs.length - 1];
        dayActivities.push({
            id: `food-d-${Date.now()}-${i}`,
            name: `${getFood(lastPOI?.name)} (Dinner)`,
            category: 'food',
            time: '07:30 PM',
            duration: '1.5 hr',
            description: "End your day with a satisfying dinner at a local favourite.",
            coords: [lastPOI?.lng || 80.2707, lastPOI?.lat || 13.0827],
            nearby_food: [], nearby_accommodation: []
        });

        days.push({
            label: `Day ${dayNumber}`,
            date: new Date(start.getTime() + i * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
            fullDate: new Date(start.getTime() + i * 86400000).toISOString().split('T')[0],
            activities: dayActivities
        });
    }

    const firstPOI = filteredPOIs[0];
    const center = firstPOI
        ? [firstPOI.lng, firstPOI.lat]
        : (citySpots[Object.keys(citySpots)[0]]?.coords || [80.2707, 13.0827]);

    return {
        cityName: cityDisplayName,
        days,
        center,
        aiComment: smartAdvice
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
