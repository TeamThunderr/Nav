import { useEffect, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { Activity } from '../../data/mockItinerary';

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string;

const CAT_COLOR: Record<string, string> = {
    attraction: '#00a8e6',
    food: '#22c472',
    transit: '#d97706',
    hotel: '#9d3ebe',
};

const CAT_LABEL: Record<string, string> = {
    attraction: 'Attraction',
    food: 'Food & Drink',
    transit: 'Transit',
    hotel: 'Accommodation',
};

function placeImageUrl(name: string) {
    // Better source for travel-specific images
    return `https://images.unsplash.com/photo-1548013146-72479768bbaa?auto=format&fit=crop&q=80&w=400&h=200&ixlib=rb-4.0.3`; // Default Chennai-ish photo
}

interface Props {
    activities: Activity[];
    center: [number, number];
    hoveredId: string | null;
    onMarkerHover: (id: string | null) => void;
    onPinClick?: (activity: Activity) => void;
}

export default function ItineraryMap({
    activities,
    center,
    hoveredId,
    onMarkerHover,
    onPinClick,
}: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<mapboxgl.Map | null>(null);
    const markersRef = useRef<{ marker: mapboxgl.Marker; activity: Activity }[]>([]);
    const popupRef = useRef<mapboxgl.Popup | null>(null);
    const sourceLoadedRef = useRef(false);

    // Initialise map once
    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;
        if (!TOKEN) {
            console.warn('[ItineraryMap] VITE_MAPBOX_TOKEN missing — map disabled. Add it to client/.env.local');
            return;
        }
        mapboxgl.accessToken = TOKEN;

        const map = new mapboxgl.Map({
            container: containerRef.current,
            style: 'mapbox://styles/mapbox/dark-v11',
            center,
            zoom: 11,
            pitch: 30,
            attributionControl: false,
        });

        mapRef.current = map;
        return () => {
            popupRef.current?.remove();
            map.remove();
            mapRef.current = null;
        };
    }, []);


    // Re-draw markers + route whenever activities change
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        // Close any open popup when activities change (day switch)
        popupRef.current?.remove();
        popupRef.current = null;

        const draw = () => {
            markersRef.current.forEach(({ marker }) => marker.remove());
            markersRef.current = [];

            activities.forEach((act, idx) => {
                const el = document.createElement('div');
                el.className = `map-pin map-pin--${act.category}`;
                el.textContent = String(idx + 1);
                el.title = act.name;

                el.addEventListener('mouseenter', () => onMarkerHover(act.id));
                el.addEventListener('mouseleave', () => onMarkerHover(null));

                el.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (onPinClick) onPinClick(act);

                    // Close previous popup
                    popupRef.current?.remove();

                    const color = CAT_COLOR[act.category] ?? '#00c9ff';
                    const imgUrl = placeImageUrl(act.name);

                    const html = `
            <div class="mp-popup">
              <div class="mp-popup-img-wrap">
                <img class="mp-popup-img" src="https://loremflickr.com/400/200/travel,india,${encodeURIComponent(act.name)}" alt="${act.name}" />
                <div class="mp-popup-num" style="background:${color}">${idx + 1}</div>
              </div>
              <div class="mp-popup-body">
                <div class="mp-popup-meta">
                  <span class="mp-popup-time">${act.time}</span>
                  ${act.duration ? `<span class="mp-popup-dur">${act.duration}</span>` : ''}
                  <span class="mp-popup-cat" style="color:${color}">${CAT_LABEL[act.category] ?? ''}</span>
                </div>
                <h3 class="mp-popup-name">${act.name}</h3>
                <p class="mp-popup-desc">${act.description}</p>
                ${act.nearby_food && act.nearby_food.length > 0 ? `
                  <div class="nearby-section">
                    <span class="nearby-label">Nearby Food</span>
                    <div class="nearby-tags">
                      ${act.nearby_food.slice(0, 3).map((f: string) => `<span class="nearby-tag">${f}</span>`).join('')}
                    </div>
                  </div>
                ` : ''}
                ${act.nearby_accommodation && act.nearby_accommodation.length > 0 ? `
                  <div class="nearby-section">
                    <span class="nearby-label">Nearby Accommodation</span>
                    <div class="nearby-tags">
                      ${act.nearby_accommodation.slice(0, 3).map((a: string) => `<span class="nearby-tag nearby-tag--hotel">${a}</span>`).join('')}
                    </div>
                  </div>
                ` : ''}
                <div class="mp-popup-bar" style="background:${color}"></div>
              </div>
            </div>
          `;

                    const popup = new mapboxgl.Popup({
                        closeButton: true,
                        closeOnClick: true,
                        offset: 18,
                        maxWidth: '290px',
                        className: 'travault-popup',
                    })
                        .setLngLat(act.coords)
                        .setHTML(html)
                        .addTo(map);

                    popupRef.current = popup;
                });

                const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
                    .setLngLat(act.coords)
                    .addTo(map);

                markersRef.current.push({ marker, activity: act });
            });

            // Route line
            const coords = activities.map(a => a.coords);
            const geojson: GeoJSON.Feature<GeoJSON.LineString> = {
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: coords },
            };

            if (map.getSource('route')) {
                (map.getSource('route') as mapboxgl.GeoJSONSource).setData(geojson);
            } else if (sourceLoadedRef.current) {
                map.addSource('route', { type: 'geojson', data: geojson });
                map.addLayer({
                    id: 'route-line',
                    type: 'line',
                    source: 'route',
                    paint: {
                        'line-color': '#00c9ff',
                        'line-width': 2,
                        'line-dasharray': [2, 3],
                        'line-opacity': 0.6,
                    },
                });
            }

            if (coords.length > 1) {
                const bounds = coords.reduce(
                    (b, c) => b.extend(c as [number, number]),
                    new mapboxgl.LngLatBounds(coords[0], coords[0])
                );
                map.fitBounds(bounds, { padding: 80, maxZoom: 13, duration: 1000 });
            }
        };

        if (map.isStyleLoaded()) {
            sourceLoadedRef.current = true;
            draw();
        } else {
            map.once('load', () => { sourceLoadedRef.current = true; draw(); });
        }
    }, [activities]);

    // Highlight hovered marker
    useEffect(() => {
        markersRef.current.forEach(({ marker, activity }) => {
            const el = marker.getElement();
            el.classList.toggle('map-pin--active', activity.id === hoveredId);
        });
    }, [hoveredId]);

    return (
        <div className="planner-map-wrap">
            <div ref={containerRef} className="planner-map" />
        </div>
    );
}
