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
    activities: Activity[];
    center: [number, number];
    activeIdx: number;
    rainMode: boolean;
    disruptedIds?: Set<string>;
}

export default function SimulationMap({ activities, center, activeIdx, rainMode, disruptedIds = new Set() }: Props) {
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
            center,
            zoom: 11.5,
            pitch: 35,
            attributionControl: false,
        });

        mapRef.current = map;
        return () => { map.remove(); mapRef.current = null; };
    }, []);

    // Redraw when activities, rainMode, or activeIdx changes
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        const draw = () => {
            // Remove old markers
            markersRef.current.forEach(m => m.remove());
            markersRef.current = [];

            // Add markers
            activities.forEach((act, idx) => {
                const done = idx < activeIdx;
                const active = idx === activeIdx;
                const disrupted = rainMode && disruptedIds.has(act.id);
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
                    .setLngLat(act.coords)
                    .addTo(map);

                // Popup on click
                el.addEventListener('click', () => {
                    setPopupActivity(act);
                    setPopupIndex(idx + 1);
                });

                markersRef.current.push(marker);
            });

            // Route polyline
            const coords = activities.map(a => a.coords);
            const routeData: GeoJSON.Feature<GeoJSON.LineString> = {
                type: 'Feature', properties: {},
                geometry: { type: 'LineString', coordinates: coords },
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
                        'line-dasharray': rainMode ? [2, 3] : [1, 0],
                        'line-opacity': 0.75,
                    },
                });
            }

            // Fit bounds
            if (coords.length > 1) {
                const bounds = coords.reduce(
                    (b, c) => b.extend(c as [number, number]),
                    new mapboxgl.LngLatBounds(coords[0], coords[0])
                );
                map.fitBounds(bounds, { padding: 90, maxZoom: 13, duration: 1200 });
            }
        };

        if (map.isStyleLoaded()) {
            sourceAddedRef.current = true;
            draw();
        } else {
            map.once('load', () => { sourceAddedRef.current = true; draw(); });
        }
    }, [activities, activeIdx, rainMode]);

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
