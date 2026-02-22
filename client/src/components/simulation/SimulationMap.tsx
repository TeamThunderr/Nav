import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { Activity } from '../../data/mockItinerary';
import PlacePopup from '../planner/PlacePopup';

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string;

const CAT_COLOR: Record<string, string> = {
    attraction: '#22D3EE',
    food: '#34D399',
    transit: '#FBBF24',
    hotel: '#A78BFA',
};

interface Props {
    allDays: Day[];
    activeDayIdx: number;
    activeIdx: number;
    rainMode: boolean;
    disruptedIds?: Set<string>;
}

export default function SimulationMap({
    allDays,
    activeDayIdx,
    activeIdx,
    rainMode,
    disruptedIds = new Set()
}: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<mapboxgl.Map | null>(null);
    const markersRef = useRef<mapboxgl.Marker[]>([]);
    const sourceAddedRef = useRef(false);

    const [popupActivity, setPopupActivity] = useState<Activity | null>(null);
    const [popupIndex, setPopupIndex] = useState<number>(1);

    // Init map once
    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;
        mapboxgl.accessToken = TOKEN;

        const map = new mapboxgl.Map({
            container: containerRef.current,
            style: 'mapbox://styles/mapbox/navigation-night-v1',
            center: [80.2707, 13.0827] as [number, number], // Default to Chennai coords if none provided
            zoom: 11.5,
            pitch: 35,
            attributionControl: false,
        });

        mapRef.current = map;
        return () => { map.remove(); mapRef.current = null; };
    }, []);

    // Redraw when any pertinent state changes
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        const draw = () => {
            // 1. Remove old markers
            markersRef.current.forEach(m => m.remove());
            markersRef.current = [];

            // 2. Filter current day's activities for routing
            const currentDayActs = flatActivities.filter(a => a.isCurrentDay);
            const currentDayCoords = currentDayActs.map(a => a.coords);

            // 3. Render markers for ALL days
            flatActivities.forEach((act) => {
                const isDone = act.dayIndex < activeDayIdx || (act.isCurrentDay && act.localIdx < activeIdx);
                const isActive = act.isCurrentDay && act.localIdx === activeIdx;
                const isDisrupted = rainMode && disruptedIds.has(act.id);

                const baseColor = CAT_COLOR[act.category] ?? '#22D3EE';

                // Color logic
                const markerColor = disrupted ? '#F87171' : baseColor;

                const el = document.createElement('div');
                el.className = 'travault-map-pin';
                if (active) el.classList.add('travault-map-pin--hovered');

                el.style.setProperty('--pin-color', markerColor);
                if (done) el.style.opacity = '0.35';
                if (disrupted) el.style.zIndex = '10';

                const inner = document.createElement('div');
                inner.className = 'travault-map-pin-inner';

                // Show caution icon if disrupted, otherwise number
                if (disrupted) {
                    inner.innerHTML = '⚠';
                    inner.style.fontSize = '16px';
                } else {
                    inner.textContent = String(idx + 1);
                }

                el.appendChild(inner);

                const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
                    .setLngLat(act.coords as [number, number])
                    .addTo(map);

                el.addEventListener('click', () => {
                    setPopupActivity(act);
                    setPopupIndex(idx + 1);
                });

                markersRef.current.push(marker);
            });

            // 4. Update Route Line (Active Day only for clarity, but could be whole trip)
            const routeData: GeoJSON.Feature<GeoJSON.LineString> = {
                type: 'Feature', properties: {},
                geometry: { type: 'LineString', coordinates: currentDayCoords as number[][] },
            };

            if (map.getSource('sim-route')) {
                (map.getSource('sim-route') as mapboxgl.GeoJSONSource).setData(routeData);
                map.setPaintProperty('sim-route-line', 'line-color', rainMode ? '#F87171' : '#22D3EE');
            } else if (sourceAddedRef.current) {
                map.addSource('sim-route', { type: 'geojson', data: routeData });
                map.addLayer({
                    id: 'sim-route-line',
                    type: 'line',
                    source: 'sim-route',
                    paint: {
                        'line-color': rainMode ? '#F87171' : '#22D3EE',
                        'line-width': 2.5,
                        'line-opacity': 0.6,
                    },
                });

                // Add arrow layer
                map.addLayer({
                    id: 'sim-route-arrows',
                    type: 'symbol',
                    source: 'sim-route',
                    layout: {
                        'symbol-placement': 'line',
                        'symbol-spacing': 80,
                        'text-field': '▶',
                        'text-size': 12,
                        'text-font': ['Open Sans Regular', 'Arial Unicode MS Regular'],
                        'text-rotation-alignment': 'map',
                        'text-keep-upright': false,
                        'text-offset': [0, 0]
                    },
                    paint: {
                        'text-color': rainMode ? '#F87171' : '#22D3EE',
                        'text-opacity': 0.8
                    }
                });
            }

            // 5. Auto-center on active spot or fit bounds
            const currentActive = currentDayActs.find(a => a.localIdx === activeIdx);
            if (currentActive) {
                map.easeTo({
                    center: currentActive.coords as [number, number],
                    duration: 1200,
                    pitch: 45,
                    zoom: 14
                });
            } else if (currentDayCoords.length > 1) {
                const bounds = currentDayCoords.reduce(
                    (b, c) => b.extend(c as [number, number]),
                    new mapboxgl.LngLatBounds(currentDayCoords[0] as [number, number], currentDayCoords[0] as [number, number])
                );
                map.fitBounds(bounds, { padding: 80, maxZoom: 13, duration: 1500 });
            }
        };

        if (map.isStyleLoaded()) {
            sourceAddedRef.current = true;
            draw();
        } else {
            map.once('load', () => { sourceAddedRef.current = true; draw(); });
        }
    }, [flatActivities, activeIdx, rainMode, activeDayIdx]);

    return (
        <div className="sim-map-wrap">
            <div ref={containerRef} className="sim-map" />
            {popupActivity && (
                <PlacePopup
                    activity={popupActivity}
                    index={popupIndex}
                    onClose={() => setPopupActivity(null)}
                />
            )}
        </div>
    );
}
