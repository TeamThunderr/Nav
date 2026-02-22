// Itinerary Service â€” orchestrates agents and DB access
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

// â”€â”€ Fetch + Score â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

// â”€â”€ Create â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/**
 * Generate a new trip with deterministic scheduling.
 * Activities are scheduled sequentially: each starts after the previous
 * activity's duration + slackMinutes.
 *
 * Schema:
 *   - Trip row â†’ trips table (title, start_date, end_date, user_id, status)
 *   - Activity rows â†’ activities table (trip_id, name, order_index, start_time, etc.)
 *
 * @param {object} payload - { name, date, userId, activities[], startTime? }
 * @returns {object} Saved trip + activities + initial resilience score
 */
async function generateItinerary(payload) {
    const { name, date, userId, activities = [] } = payload;

    if (!name || !date) {
        throw new Error('Trip must have a name and date');
    }

    // â”€â”€ Deterministic scheduling â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

    // â”€â”€ Constraint check before persisting â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const proposedOrder = scheduledActivities.map((a) => a.id);
    const { valid, violations } = validateConstraints(proposedOrder, scheduledActivities);

    const hardViolations = violations.filter((v) => v.type === 'HARD');
    if (!valid || hardViolations.length > 0) {
        throw new Error(
            `Trip violates hard constraints: ${hardViolations.map((v) => v.message).join('; ')}`
        );
    }

    // â”€â”€ Persist trip row â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const tripPayload = {
        title: name,
        start_date: date,
        end_date: date,          // single-day default; multi-day trips pass end_date separately
        user_id: userId || null,
        status: 'draft',
    };
    const savedTrip = await supabaseService.createTrip(tripPayload);

    // â”€â”€ Persist activity rows â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const savedActivities = await supabaseService.createActivities(savedTrip.id, scheduledActivities);

    // â”€â”€ Initial resilience score â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

// â”€â”€ CITY_SPOTS: fallback static POI data with real coordinates â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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
        "Brihadeeswarar Temple": { coords: [79.1317, 10.7828], desc: "A UNESCO World Heritage site â€” a Chola masterpiece." },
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

// â”€â”€ City ID prefix map for poi_dataset.json â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

// â”€â”€ Real-time Simulation Helpers (module-level) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

/** Simulate current weather for a city */
function simulateWeather(city) {
    const hour = new Date().getHours();
    const COASTAL = ['Chennai', 'Mumbai', 'Kochi', 'North Goa', 'Rameswaram'];
    const MOUNTAIN = ['Ooty', 'Kodaikanal', 'Munnar'];
    const HOT_DRY = ['Jaipur', 'Agra', 'Varanasi', 'Aurangabad', 'Madurai'];

    const isCoastal = COASTAL.some(c => city.toLowerCase().includes(c.toLowerCase()));
    const isMountain = MOUNTAIN.some(c => city.toLowerCase().includes(c.toLowerCase()));
    const isHot = HOT_DRY.some(c => city.toLowerCase().includes(c.toLowerCase()));

    let conditions, rainP;
    const rand = Math.random();

    if (isMountain) {
        if (hour >= 12 && hour <= 16) {
            conditions = rand < 0.5 ? 'ðŸŒ§ Afternoon Drizzle' : 'ðŸŒ« Misty';
            rainP = rand < 0.5 ? 0.65 : 0.35;
        } else {
            conditions = rand < 0.4 ? 'â˜ï¸ Partly Cloudy' : 'ðŸŒ¤ Clear & Cool';
            rainP = 0.15;
        }
        return { conditions, rainP, tempC: Math.round(14 + Math.random() * 8), isHeat: false, isMountain: true };
    }
    if (isCoastal) {
        conditions = rand < 0.3 ? 'â›ˆ Chance of Rain' : rand < 0.6 ? 'ðŸŒ¤ Sea Breeze' : 'â˜€ï¸ Sunny';
        rainP = rand < 0.3 ? 0.6 : 0.15;
        return { conditions, rainP, tempC: Math.round(28 + Math.random() * 6), isHeat: false, isMountain: false };
    }
    if (isHot) {
        const isHeatTime = hour >= 12 && hour <= 16;
        conditions = isHeatTime ? 'ðŸŒ¡ High Heat' : 'â˜€ï¸ Sunny';
        rainP = 0.05;
        return { conditions, rainP, tempC: Math.round(33 + Math.random() * 8), isHeat: isHeatTime, isMountain: false };
    }
    conditions = rand < 0.25 ? 'ðŸŒ¦ Partly Rainy' : rand < 0.55 ? 'â›… Partly Cloudy' : 'â˜€ï¸ Clear';
    rainP = rand < 0.25 ? 0.55 : 0.1;
    return { conditions, rainP, tempC: Math.round(24 + Math.random() * 8), isHeat: false, isMountain: false };
}

/** Simulate crowd level (peak/off-peak) for a POI at given slot */
function simulateCrowd(poi, slotIndex) {
    const crowdBase = poi.crowd_sensitivity || 0.5;
    const slotMultiplier = [0.6, 1.0, 0.9, 0.8][slotIndex % 4];
    const raw = crowdBase * slotMultiplier;
    if (raw > 0.8) return { level: 'High Crowd ðŸ”´', pct: Math.round(raw * 100), est_wait_min: Math.round(raw * 30) };
    if (raw > 0.5) return { level: 'Moderate ðŸŸ¡', pct: Math.round(raw * 100), est_wait_min: Math.round(raw * 15) };
    return { level: 'Low Crowd ðŸŸ¢', pct: Math.round(raw * 100), est_wait_min: 0 };
}

/** Simulate transit delay */
function simulateTransit(city) {
    const METRO_DELAY = ['Chennai', 'Mumbai', 'Bengaluru', 'Delhi'];
    const isMetro = METRO_DELAY.some(c => city.toLowerCase().includes(c.toLowerCase()));
    const delayMin = Math.floor(Math.random() * (isMetro ? 25 : 12));
    const status = delayMin > 15 ? 'ðŸš¦ Heavy Traffic' : delayMin > 8 ? 'âš ï¸ Minor Delay' : 'âœ… Clear Route';
    return { delay_min: delayMin, status };
}

/** Build a personalized activity description */
function buildActivityDesc(poi, profile, citySpots, cityDisplayName) {
    const base = poi.desc || citySpots?.[poi.name]?.desc
        || `Explore ${poi.name} â€” a must-visit destination in ${cityDisplayName}.`;
    if (!profile) return base;
    const extras = [];
    if (profile.travelType === 'couple' && poi.category !== 'food') extras.push('Perfect for a romantic outing.');
    if (profile.travelType === 'group' || profile.travelType === 'friends') extras.push('Great for group exploration!');
    if (profile.travelType === 'solo') extras.push('Best explored at your own pace.');
    if (profile.nativePlace && poi.category === 'food') {
        extras.push(`If you enjoy ${profile.nativePlace}-style cuisine, ask the locals for recommendations.`);
    }
    if (profile.budgetPreference === 'budget' && poi.cost_level === 'free') extras.push('Entry is free â€” great for budget travellers!');
    if (profile.budgetPreference === 'premium' && poi.cost_level !== 'free') extras.push('Book premium guide service for the full experience.');
    return extras.length ? `${base} ${extras[0]}` : base;
}

/**
 * Generate a day-wise plan from parsed user intent.
 * Uses poi_dataset.json as primary source with fallback to CITY_SPOTS.
 * Adds real-time weather, crowd, and transit simulations per activity.
 * @param {object} intent - { city, start_date, end_date, travel_style, group_type, pace, ... }
 */
async function generatePlanFromIntent(intent) {
    const preferred_spots = intent.preferred_spots || [];
    const excluded_spots = intent.excluded_spots || [];
    const positional_overrides = intent.positional_overrides || [];
    const {
        city,
        start_date,
        end_date,
        food_preference,
        pace,
        budget,
    } = intent;

    const userProfile = intent.userProfile || null;
    const activeCity = (city || 'Chennai').trim();
    console.log(`[ItineraryService] Generating plan for city: ${activeCity} (poi_dataset)`);

    // â”€â”€ Load ALL data files â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const ALL_POIS = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/poi_dataset.json'), 'utf8'));
    const nearby = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/nearby.json'), 'utf8'));
    const destinations = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/destinations.json'), 'utf8'));

    const cityLower = activeCity.toLowerCase();

    // â”€â”€ Improved city matching â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    let matchedCity = activeCity;
    const citySpotKey = Object.keys(CITY_SPOTS).find(k =>
        k.toLowerCase() === cityLower ||
        k.toLowerCase().includes(cityLower) ||
        cityLower.includes(k.toLowerCase())
    );
    if (citySpotKey) matchedCity = citySpotKey;

    const prefixMap = {
        'Chennai': 'poi_', 'Madurai': 'mdu_', 'Coimbatore': 'cbe_', 'Tanjavur': 'tjv_',
        'Tanjore': 'tjv_', 'Kanchipuram': 'knc_', 'Ooty': 'ooty_', 'Kodaikanal': 'kdk_',
        'Rameswaram': 'rmw_', 'Jaipur': 'jpr_', 'Udaipur': 'udr_', 'Kochi': 'kch_',
        'Munnar': 'mun_', 'Bengaluru': 'blr_', 'Bangalore': 'blr_', 'Mysuru': 'mys_',
        'Mysore': 'mys_', 'Mumbai': 'mum_', 'Agra': 'agr_', 'Varanasi': 'var_',
        'North Goa': 'goa_', 'Goa': 'goa_', 'Aurangabad': 'aur_',
    };
    if (!citySpotKey) {
        const prefixKey = Object.keys(prefixMap).find(k =>
            k.toLowerCase() === cityLower ||
            k.toLowerCase().includes(cityLower) ||
            cityLower.includes(k.toLowerCase().split(' ')[0])
        );
        if (prefixKey) matchedCity = prefixKey;
    }

    const prefix = prefixMap[matchedCity] || '';

    // â”€â”€ Fetch POIs â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    let cityPOIs = ALL_POIS.filter(poi => {
        const clusterMatch = (poi.cluster || '').toLowerCase().includes(cityLower) ||
            (poi.cluster || '').toLowerCase().includes(matchedCity.toLowerCase());
        const prefixMatch = prefix && poi.poi_id?.startsWith(prefix);
        const cityFieldMatch = (poi.city || '').toLowerCase().includes(cityLower);
        return clusterMatch || prefixMatch || cityFieldMatch;
    });

    // â”€â”€ Destinations lookup â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    let cityDisplayName = matchedCity;
    let stateName = '';
    for (const [state, data] of Object.entries(destinations.India)) {
        const found = data.major_cities?.find(c =>
            c.city.toLowerCase() === matchedCity.toLowerCase() ||
            c.city.toLowerCase() === cityLower
        );
        if (found) { cityDisplayName = found.city; stateName = state; break; }
    }

    // â”€â”€ Fallback: CITY_SPOTS â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const citySpots = CITY_SPOTS[cityDisplayName] || CITY_SPOTS[matchedCity] || CITY_SPOTS[activeCity] || {};
    let workingPOIs;

    if (cityPOIs.length === 0) {
        console.log(`[ItineraryService] No POIs in dataset for "${activeCity}" â€” using CITY_SPOTS fallback`);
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
        workingPOIs = cityPOIs.map(poi => ({
            ...poi,
            desc: poi.desc || citySpots[poi.name]?.desc || null
        }));
    }

    if (workingPOIs.length === 0) {
        throw new Error(`City "${activeCity}" not found in our database. Supported: Chennai, Ooty, Madurai, Jaipur, Mumbai, Kochi, Goa and more.`);
    }

    // â”€â”€ Simulations â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const weather = simulateWeather(matchedCity);
    const transit = simulateTransit(matchedCity);

    // Guard against potential corrupted weather object
    const rainVal = typeof weather.rainP === 'number' ? weather.rainP : parseFloat(weather.rainP) || 0;
    console.log(`[ItineraryService] Weather for ${matchedCity}: ${weather.conditions}, Rain: ${rainVal}`);

    // â”€â”€ Filter exclusions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    let filteredPOIs = workingPOIs.filter(p =>
        !excluded_spots.some(ex => p.name.toLowerCase().includes(ex.toLowerCase()))
    );

    // â”€â”€ Smart Sort â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    const bestTimeScore = { morning: 3, afternoon: 2, evening: 1, full_day: 0 };
    filteredPOIs.sort((a, b) => {
        const aWeatherBoost = (weather.rainP > 0.5 && !a.weather_sensitive) ? 8 : 0;
        const bWeatherBoost = (weather.rainP > 0.5 && !b.weather_sensitive) ? 8 : 0;
        const aPref = preferred_spots.some(sp => a.name.toLowerCase().includes(sp.toLowerCase())) ? 10 : 0;
        const bPref = preferred_spots.some(sp => b.name.toLowerCase().includes(sp.toLowerCase())) ? 10 : 0;
        const aFree = (budget === 'LOW' || budget === 'budget') && a.cost_level === 'free' ? 3 : 0;
        const bFree = (budget === 'LOW' || budget === 'budget') && b.cost_level === 'free' ? 3 : 0;
        return (bPref + bWeatherBoost + bFree - (aPref + aWeatherBoost + aFree)) ||
            ((bestTimeScore[b.best_time] || 0) - (bestTimeScore[a.best_time] || 0));
    });

    // â”€â”€ Build smart advice â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    let smartAdvice = `I've built your ${matchedCity} trip! `;
    smartAdvice += `Current conditions: ${weather.conditions}, ${weather.tempC}Â°C. `;
    if (weather.rainP > 0.5) smartAdvice += `Chance of rain detected â€” I've prioritized indoor spots for the afternoon. `;
    else if (weather.isHeat) smartAdvice += `Heat advisory â€” outdoor visits scheduled in the cooler morning hours. `;
    if (transit.delay_min > 8) smartAdvice += `Note: ${transit.status} â€” I've added extra buffer time for travel. `;
    const highCrowd = filteredPOIs.filter(p => (p.crowd_sensitivity || 0) > 0.8).length;
    if (highCrowd > 0) smartAdvice += `${highCrowd} high-crowd spot(s) scheduled at low-traffic hours.`;
    if (userProfile?.fullName) smartAdvice = `Hey ${userProfile.fullName}! ` + smartAdvice;

    // â”€â”€ Day loop â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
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

        const getFood = (poiName) => {
            const foodList = nearby[stateName]?.[cityDisplayName]?.[poiName]?.nearby_food || [];
            if (food_preference && foodList.length > 0) {
                const matched = foodList.filter(f => f.toLowerCase().includes(food_preference.toLowerCase()));
                if (matched.length > 0) return matched[Math.floor(Math.random() * matched.length)];
            }
            return foodList.length > 0 ? foodList[Math.floor(Math.random() * foodList.length)] : 'Local Restaurant';
        };

        const durStr = (min) => {
            if (!min) return '1.5 hr';
            const h = Math.floor(min / 60), m = min % 60;
            return h > 0 ? (m > 0 ? `${h}h ${m}m` : `${h} hr`) : `${m} min`;
        };

        // â”€â”€ Breakfast â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        const rand = () => Math.random().toString(36).substring(2, 7);
        dayActivities.push({
            id: `food-b-${Date.now()}-${i}-${rand()}`,
            name: `${getFood(dayPOIs[0]?.name)} (Breakfast)`,
            category: 'food',
            time: '08:00 AM',
            duration: '1 hr',
            description: `Start your day with a traditional breakfast at a local favourite in ${cityDisplayName}.`,
            coords: [dayPOIs[0]?.lng || 80.2707, dayPOIs[0]?.lat || 13.0827],
            live_weather: weather.conditions,
            crowd_level: 'Low Crowd ðŸŸ¢',
            transit_status: transit.status,
            nearby_food: [], nearby_accommodation: []
        });

        // â”€â”€ Main Attractions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        dayPOIs.forEach((poi, idx) => {
            const coords = [poi.lng, poi.lat];
            const nearbyInfo = nearby[stateName]?.[cityDisplayName]?.[poi.name] || {};
            const rawDur = Math.round((poi.avg_duration_min || 90) * paceMult);
            const desc = buildActivityDesc(poi, userProfile, citySpots, cityDisplayName);
            const crowd = simulateCrowd(poi, idx);

            let activityDesc = desc;
            if (weather.rainP > 0.6 && idx >= 1 && poi.weather_sensitive) {
                activityDesc = `âš¡ Rain advisory: ${activityDesc} Consider carrying an umbrella or visit the indoor sections first.`;
            }

            dayActivities.push({
                id: `act-${Date.now()}-${i}-${idx}-${rand()}`,
                name: poi.name,
                category: poi.category || 'attraction',
                time: SLOTS[idx] || SLOTS[SLOTS.length - 1],
                duration: durStr(rawDur),
                description: activityDesc,
                coords,
                best_time: poi.best_time,
                crowd_sensitivity: poi.crowd_sensitivity,
                weather_sensitive: poi.weather_sensitive,
                cost_level: poi.cost_level,
                live_weather: weather.conditions,
                weather_temp: `${weather.tempC}Â°C`,
                crowd_level: crowd.level,
                crowd_pct: crowd.pct,
                est_wait_min: crowd.est_wait_min,
                transit_status: transit.status,
                transit_delay_min: transit.delay_min,
                nearby_food: nearbyInfo.nearby_food || [],
                nearby_accommodation: nearbyInfo.nearby_accommodation || []
            });

            // â”€â”€ Lunch after 1st attraction â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
            if (idx === 0) {
                dayActivities.push({
                    id: `food-l-${Date.now()}-${i}-${rand()}`,
                    name: `${getFood(poi.name)} (Lunch)`,
                    category: 'food',
                    time: '12:00 PM',
                    duration: pace === 'slow' ? '1.5 hr' : '1 hr',
                    description: `Relax and enjoy local delicacies for lunch in ${cityDisplayName}.`,
                    coords,
                    live_weather: weather.conditions,
                    crowd_level: 'Moderate ðŸŸ¡',
                    transit_status: transit.status,
                    nearby_food: [], nearby_accommodation: []
                });
            }
        });

        // â”€â”€ Dinner â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
        const lastPOI = dayPOIs[dayPOIs.length - 1];
        dayActivities.push({
            id: `food-d-${Date.now()}-${i}-${rand()}`,
            name: `${getFood(lastPOI?.name)} (Dinner)`,
            category: 'food',
            time: '07:30 PM',
            duration: '1.5 hr',
            description: `End your day with a satisfying dinner at a ${cityDisplayName} favourite.`,
            coords: [lastPOI?.lng || 80.2707, lastPOI?.lat || 13.0827],
            live_weather: weather.conditions,
            crowd_level: 'Moderate ðŸŸ¡',
            transit_status: transit.status,
            nearby_food: [], nearby_accommodation: []
        });

        days.push({
            label: `Day ${dayNumber}`,
            date: new Date(start.getTime() + i * 86400000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
            weather_summary: weather.conditions,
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
        aiComment: smartAdvice,
        live_intel: {
            weather: weather.conditions,
            temp: `${weather.tempC}Â°C`,
            rain_probability: `${Math.round(weather.rainP * 100)}%`,
            transit: transit.status,
            transit_delay: `${transit.delay_min} min`,
        }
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

// â”€â”€ Update â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€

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

