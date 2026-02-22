// Shared mock-data types and generator for the planner

export type TransportMode = 'walk' | 'auto' | 'bus' | 'taxi' | 'car';

/** km estimate for each mode's "sweet spot" upper-distance threshold */
const MODE_THRESHOLDS: Record<string, [number, TransportMode][]> = {
    // [maxDistKm, mode] — first match wins
    budget: [[0.8, 'walk'], [3.5, 'bus'], [12, 'bus'], [Infinity, 'bus']],
    luxury: [[0.5, 'walk'], [2, 'taxi'], [8, 'taxi'], [Infinity, 'car']],
    explorer: [[1.2, 'walk'], [4, 'auto'], [10, 'auto'], [Infinity, 'bus']],
    default: [[0.8, 'walk'], [3, 'auto'], [10, 'auto'], [Infinity, 'taxi']],
};

function haversineKm(a: [number, number], b: [number, number]): number {
    const R = 6371;
    const dLat = ((b[1] - a[1]) * Math.PI) / 180;
    const dLon = ((b[0] - a[0]) * Math.PI) / 180;
    const lat1 = (a[1] * Math.PI) / 180;
    const lat2 = (b[1] * Math.PI) / 180;
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.asin(Math.sqrt(s));
}

function pickTransport(distKm: number, style: string): TransportMode {
    const thresholds = MODE_THRESHOLDS[style] ?? MODE_THRESHOLDS['default'];
    for (const [maxDist, mode] of thresholds) {
        if (distKm <= maxDist) return mode;
    }
    return 'taxi';
}

export interface Activity {
    id: string;
    time: string;
    name: string;
    category: 'food' | 'attraction' | 'transit' | 'hotel';
    description: string;
    coords: [number, number]; // [lng, lat]
    duration: string; // e.g. "2 hrs"
    nearby_food?: string[];
    nearby_accommodation?: string[];
    /** Suggested mode of transport from this activity to the next one */
    transport_to_next?: TransportMode;
    /** Estimated travel time to next spot in minutes */
    travel_mins_to_next?: number;
    weather_sensitive?: boolean;
    crowd_sensitivity?: number;
    best_time?: string;
    cost_level?: string;
}

export interface Day {
    label: string;
    date: string;
    fullDate: string; // ISO YYYY-MM-DD
    activities: Activity[];
}

// City seed data
const CITY_SEEDS: Record<string, {
    center: [number, number];
    name: string;
    days: Array<Omit<Activity, 'id'>[]>;
}> = {
    default: {
        center: [80.27, 13.08],
        name: 'Chennai',
        days: [
            [
                { time: '08:00 AM', name: 'Marina Beach Sunrise Walk', category: 'attraction', description: 'Start the day with a walk along the world\'s second-longest beach.', coords: [80.2824, 13.0491], duration: '1.5 hrs' },
                { time: '10:00 AM', name: 'Kapaleeshwarar Temple', category: 'attraction', description: 'Dravidian-style temple with towering gopuram in Mylapore.', coords: [80.2699, 13.0338], duration: '1 hr' },
                { time: '12:30 PM', name: 'Murugan Idli Shop', category: 'food', description: 'Famous for soft idlis and sambar — a Chennai institution.', coords: [80.2656, 13.0569], duration: '1 hr' },
                { time: '02:30 PM', name: 'Government Museum', category: 'attraction', description: 'One of India\'s oldest museums with art and archaeological exhibits.', coords: [80.2576, 13.0695], duration: '2 hrs' },
                { time: '07:00 PM', name: 'Madras Dosa House', category: 'food', description: 'Dinner at a local favourite for crispy dosas and fresh coconut chutney.', coords: [80.2523, 13.0605], duration: '1 hr' },
            ],
            [
                { time: '09:00 AM', name: 'Fort St. George', category: 'attraction', description: 'The first English fortress in India, now housing a state museum.', coords: [80.2888, 13.0801], duration: '2 hrs' },
                { time: '11:30 AM', name: 'Pondy Bazaar', category: 'attraction', description: 'Bustling street market perfect for local textiles and street food.', coords: [80.2453, 13.0465], duration: '1.5 hrs' },
                { time: '01:30 PM', name: 'Hot Breads Lunch', category: 'food', description: 'Popular bakery-café for a leisurely lunch.', coords: [80.2487, 13.0494], duration: '1 hr' },
                { time: '03:30 PM', name: 'Santhome Cathedral', category: 'attraction', description: 'Neo-Gothic cathedral built over the tomb of St. Thomas the Apostle.', coords: [80.2793, 13.0292], duration: '1 hr' },
                { time: '06:00 PM', name: 'Dum Dum Biryani', category: 'food', description: 'Aromatic Chettinad biryani dinner near Adyar.', coords: [80.2567, 13.0048], duration: '1.5 hrs' },
            ],
            [
                { time: '09:30 AM', name: 'Crocodile Bank', category: 'attraction', description: 'Reptile sanctuary on the East Coast Road, 40 km from Chennai.', coords: [80.2464, 12.7686], duration: '2 hrs' },
                { time: '12:00 PM', name: 'Mahabalipuram Shore Temple', category: 'attraction', description: 'UNESCO World Heritage site with ancient rock-cut temples.', coords: [80.1927, 12.6168], duration: '2 hrs' },
                { time: '02:30 PM', name: 'Le Café Lunch', category: 'food', description: 'French colonial-era café in Pondicherry, a short drive south.', coords: [79.8449, 11.9339], duration: '1.5 hrs' },
                { time: '05:00 PM', name: 'Auroville', category: 'attraction', description: 'Experimental township and the iconic Matrimandir golden sphere.', coords: [79.8100, 11.9776], duration: '2 hrs' },
                { time: '08:30 PM', name: 'Hotel Arrival & Rest', category: 'hotel', description: 'Check in and wind down at your boutique hotel.', coords: [80.2707, 13.0827], duration: '' },
            ],
        ],
    },
    paris: {
        center: [2.3522, 48.8566],
        name: 'Paris',
        days: [
            [
                { time: '08:30 AM', name: 'Eiffel Tower', category: 'attraction', description: 'Morning visit before the crowds arrive.', coords: [2.2945, 48.8584], duration: '2 hrs' },
                { time: '11:00 AM', name: 'Café de Flore', category: 'food', description: 'Iconic Parisian café — croissants and café au lait.', coords: [2.3323, 48.8540], duration: '1 hr' },
                { time: '01:00 PM', name: 'Le Louvre', category: 'attraction', description: 'World\'s largest art museum — home of the Mona Lisa.', coords: [2.3376, 48.8606], duration: '3 hrs' },
                { time: '05:00 PM', name: 'Seine River Cruise', category: 'attraction', description: 'Sunset boat cruise past Notre-Dame and Île Saint-Louis.', coords: [2.3522, 48.8566], duration: '1.5 hrs' },
                { time: '08:00 PM', name: 'Le Procope Dinner', category: 'food', description: 'Paris\'s oldest restaurant, founded 1686.', coords: [2.3399, 48.8519], duration: '2 hrs' },
            ],
            [
                { time: '09:00 AM', name: 'Musée d\'Orsay', category: 'attraction', description: 'Impressionist masterpieces in a stunning converted railway station.', coords: [2.3266, 48.8600], duration: '2.5 hrs' },
                { time: '12:00 PM', name: 'Le Marais Picnic', category: 'food', description: 'Grab charcuterie and cheese from the market for a park picnic.', coords: [2.3547, 48.8566], duration: '1.5 hrs' },
                { time: '02:30 PM', name: 'Notre-Dame Cathedral', category: 'attraction', description: 'Iconic Gothic cathedral on Île de la Cité.', coords: [2.3499, 48.8530], duration: '1 hr' },
                { time: '04:30 PM', name: 'Sainte-Chapelle', category: 'attraction', description: 'Breathtaking Gothic chapel with floor-to-ceiling stained glass.', coords: [2.3450, 48.8554], duration: '1 hr' },
                { time: '07:30 PM', name: 'Jules Verne Dinner', category: 'food', description: 'Fine dining inside the Eiffel Tower — panoramic night views.', coords: [2.2945, 48.8584], duration: '2 hrs' },
            ],
            [
                { time: '09:30 AM', name: 'Palace of Versailles', category: 'attraction', description: 'The opulent royal palace and its sprawling gardens.', coords: [2.1204, 48.8049], duration: '4 hrs' },
                { time: '02:00 PM', name: 'Angelina Tea Room', category: 'food', description: 'Famous for their mont blanc and rich hot chocolate.', coords: [2.3306, 48.8651], duration: '1.5 hrs' },
                { time: '04:30 PM', name: 'Montmartre & Sacré-Cœur', category: 'attraction', description: 'Artist\'s neighbourhood and the white basilica on the hill.', coords: [2.3431, 48.8867], duration: '2 hrs' },
                { time: '08:00 PM', name: 'Bistrot Paul Bert', category: 'food', description: 'Classic Parisian bistro — steak frites and Burgundy wine.', coords: [2.3826, 48.8535], duration: '2 hrs' },
            ],
        ],
    },
};

function detectCity(query: string): keyof typeof CITY_SEEDS {
    const q = query.toLowerCase();
    if (q.includes('paris')) return 'paris';
    return 'default';
}

// City-specific alternative places for editing
export const ALTERNATIVE_PLACES: Record<string, Omit<Activity, 'id' | 'time'>[]> = {
    'Chennai': [
        { name: 'Santhome Cathedral', category: 'attraction', description: 'Neo-Gothic cathedral built over the tomb of St. Thomas the Apostle.', coords: [80.2793, 13.0292], duration: '1 hr' },
        { name: 'Fort St. George', category: 'attraction', description: 'The first English fortress in India, now housing a state museum.', coords: [80.2888, 13.0801], duration: '2 hrs' },
        { name: 'Pondy Bazaar', category: 'attraction', description: 'Bustling street market perfect for local textiles and street food.', coords: [80.2453, 13.0465], duration: '1.5 hrs' },
        { name: 'Hot Breads', category: 'food', description: 'Popular bakery-café for a leisurely lunch.', coords: [80.2487, 13.0494], duration: '1 hr' },
        { name: 'Dum Dum Biryani', category: 'food', description: 'Aromatic Chettinad biryani dinner near Adyar.', coords: [80.2567, 13.0048], duration: '1.5 hrs' },
        { name: 'Marina Light House', category: 'attraction', description: 'Tall lighthouse offering panoramic views of the coast.', coords: [80.2785, 13.0378], duration: '45 min' },
        { name: 'Mylapore Kitchen', category: 'food', description: 'Traditional South Indian thali in a heritage setting.', coords: [80.2680, 13.0320], duration: '1.5 hrs' },
    ],
    'Paris': [
        { name: 'Musée d\'Orsay', category: 'attraction', description: 'Impressionist masterpieces in a stunning converted railway station.', coords: [2.3266, 48.8600], duration: '2.5 hrs' },
        { name: 'Notre-Dame Cathedral', category: 'attraction', description: 'Iconic Gothic cathedral on Île de la Cité.', coords: [2.3499, 48.8530], duration: '1 hr' },
        { name: 'Sainte-Chapelle', category: 'attraction', description: 'Breathtaking Gothic chapel with floor-to-ceiling stained glass.', coords: [2.3450, 48.8554], duration: '1 hr' },
        { name: 'Angelina', category: 'food', description: 'Famous for their mont blanc and rich hot chocolate.', coords: [2.3306, 48.8651], duration: '1.5 hrs' },
        { name: 'Bistrot Paul Bert', category: 'food', description: 'Classic Parisian bistro — steak frites and Burgundy wine.', coords: [2.3826, 48.8535], duration: '2 hrs' },
        { name: 'Sacré-Cœur', category: 'attraction', description: 'The white basilica on the hill with city views.', coords: [2.3431, 48.8867], duration: '1 hr' },
    ]
};

export function enrichActivitiesWithTransport(activities: Activity[], style: string): Activity[] {
    return activities.map((a, ai) => {
        const next = activities[ai + 1];
        let transport_to_next: TransportMode | undefined;
        let travel_mins_to_next: number | undefined;

        if (next) {
            const distKm = haversineKm(a.coords, next.coords);
            transport_to_next = pickTransport(distKm, style);
            // Rough speed estimates (km/h): walk=5, auto=20, bus=18, taxi=30, car=40
            const speeds: Record<TransportMode, number> = {
                walk: 5, auto: 20, bus: 18, taxi: 30, car: 40,
            };
            travel_mins_to_next = Math.round((distKm / speeds[transport_to_next]) * 60);
        }

        return { ...a, transport_to_next, travel_mins_to_next };
    });
}

export function generateItinerary(
    query: string,
    startDate?: string,
    travelStyle?: string,
): { cityName: string; center: [number, number]; days: Day[] } {
    const key = detectCity(query);
    const seed = CITY_SEEDS[key];
    const style = travelStyle ?? 'default';

    // Parse date or default to today
    const base = startDate ? new Date(startDate) : new Date();

    const days: Day[] = seed.days.map((acts, di) => {
        const d = new Date(base);
        d.setDate(d.getDate() + di);

        const activities = enrichActivitiesWithTransport(
            acts.map((a, ai) => ({ ...a, id: `mock-${di}-${ai}-${Date.now()}` })),
            style
        );

        return {
            label: `Day ${di + 1}`,
            date: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
            fullDate: d.toISOString().split('T')[0],
            activities,
        };
    });

    return { cityName: seed.name, center: seed.center, days };
}
