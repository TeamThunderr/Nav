import os

path = r'c:\Users\Libin\PROJECT\HACKATHON\Nav\server\services\itinerary.service.js'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

target = """        const activities = dayAttractions.map((name, idx) => {
            const nearbyInfo = nearby[stateName]?.[cityDisplayName]?.[name] || {};
            const spotInfo = citySpots[name] || {};
            
            // Use specific coordinates if available, else slight offset from city center
            const coords = spotInfo.coords || [80.2707 + (Math.random() - 0.5) * 0.05, 13.0827 + (Math.random() - 0.5) * 0.05];

            return {
                id: `act-${Date.now()}-${i}-${idx}`,
                name: name,
                category: 'attraction',
                time: idx === 0 ? '09:00 AM' : idx === 1 ? '01:00 PM' : '04:00 PM',
                duration: '2h',
                description: spotInfo.desc || `A top-rated cultural destination in ${cityDisplayName}. Discover local heritage and architecture.`,
                coords: coords,
                nearby_food: nearbyInfo.nearby_food || [],
                nearby_accommodation: nearbyInfo.nearby_accommodation || []
            };
        });

        days.push({
            label: `Day ${i + 1}`,
            date: new Date(start.getTime() + i * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
            activities
        });"""

replacement = """        const dayActivities = [];
        const getFood = (attractionIdx) => {
            const attrName = dayAttractions[attractionIdx] || dayAttractions[0];
            const foodList = nearby[stateName]?.[cityDisplayName]?.[attrName]?.nearby_food || [];
            return foodList.length > 0 ? foodList[Math.floor(Math.random() * foodList.length)] : 'Local Restaurant';
        };

        dayActivities.push({
            id: `food-b-${Date.now()}-${i}`,
            name: `${getFood(0)} (Breakfast)`,
            category: 'food',
            time: '08:00 AM',
            duration: '1 hr',
            description: 'Start your day with a traditional breakfast.',
            coords: citySpots[dayAttractions[0]]?.coords || [80.2707, 13.0827],
            nearby_food: [],
            nearby_accommodation: []
        });

        dayAttractions.forEach((name, idx) => {
            const spotInfo = citySpots[name] || {};
            const coords = spotInfo.coords || [80.2707 + (Math.random() - 0.5) * 0.05, 13.0827 + (Math.random() - 0.5) * 0.05];
            const nearbyInfo = nearby[stateName]?.[cityDisplayName]?.[name] || {};

            dayActivities.push({
                id: `act-${Date.now()}-${i}-${idx}`,
                name: name,
                category: 'attraction',
                time: idx === 0 ? '10:00 AM' : idx === 1 ? '02:30 PM' : '04:30 PM',
                duration: '2h',
                description: spotInfo.desc || `Cultural destination in ${cityDisplayName}.`,
                coords: coords,
                nearby_food: nearbyInfo.nearby_food || [],
                nearby_accommodation: nearbyInfo.nearby_accommodation || []
            });

            if (idx === 0) {
                dayActivities.push({
                    id: `food-l-${Date.now()}-${i}`,
                    name: `${getFood(0)} (Lunch)`,
                    category: 'food',
                    time: '12:30 PM',
                    duration: '1.5 hrs',
                    description: 'Enjoy local delicacies for lunch.',
                    coords: coords,
                    nearby_food: [],
                    nearby_accommodation: []
                });
            }
        });

        dayActivities.push({
            id: `food-d-${Date.now()}-${i}`,
            name: `${getFood(dayAttractions.length - 1)} (Dinner)`,
            category: 'food',
            time: '07:30 PM',
            duration: '2 hrs',
            description: 'Wrap up your day with dinner.',
            coords: citySpots[dayAttractions[dayAttractions.length - 1]]?.coords || [80.2707, 13.0827],
            nearby_food: [],
            nearby_accommodation: []
        });

        days.push({
            label: `Day ${i + 1}`,
            date: new Date(start.getTime() + i * 24 * 60 * 60 * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
            activities: dayActivities
        });"""

if target in content:
    new_content = content.replace(target, replacement)
    with open(path, 'w', encoding='utf-8') as f:
        f.write(new_content)
    print("Successfully updated")
else:
    print("Target not found exactly. Trying fuzzy match.")
    # Fallback to a simpler replace if whitespace is the issue
    import re
    # Normalize whitespace for matching
    normalized_target = re.sub(r'\s+', ' ', target).strip()
    # This is complex, better just print the content around the lines to debug
    lines = content.splitlines()
    for i, line in enumerate(lines[175:185]):
        print(f"{i+176}: {repr(line)}")
