import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { Activity } from '../../data/mockItinerary';
import PlacePopup from './PlacePopup';

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string;

const CAT_COLOR: Record<string, string> = {
    attraction: '#00a8e6',
    food: '#22c472',
    transit: '#d97706',
    hotel: '#9d3ebe',
};

interface Props {
    activities: Activity[];
    center: [number, number];
    hoveredId: number | null;
    onMarkerHover: (id: number | null) => void;
}

export default function ItineraryMap({ activities, center, hoveredId, onMarkerHover }: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<mapboxgl.Map | null>(null);
    const markersRef = useRef<mapboxgl.Marker[]>([]);
    const sourceAddedRef = useRef(false);
    const [popupActivity, setPopupActivity] = useState<Activity | null>(null);

    // Init map once — with cinematic fly-in
    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;
        mapboxgl.accessToken = TOKEN;

        // Start at world view — the fly-in will zoom us into the city
        const map = new mapboxgl.Map({
            container: containerRef.current,
            style: 'mapbox://styles/mapbox/navigation-night-v1',
            center,
            zoom: 1.8,          // world level
            pitch: 0,
            bearing: -15,
            attributionControl: false,
        });

        map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
        mapRef.current = map;

        // Stage 1 → continent level after a beat
        const t1 = setTimeout(() => {
            map.flyTo({
                center,
                zoom: 4.5,
                pitch: 20,
                bearing: -10,
                duration: 2400,
                easing: t => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
            });
        }, 700);

        // Stage 2 → city level — dramatic 3-D dive into the first spot
        const t2 = setTimeout(() => {
            map.flyTo({
                center,
                zoom: 11.5,
                pitch: 55,
                bearing: 20,
                duration: 3200,
                easing: t => t < 0.5 ? 4 * t * t * t : (t - 1) * (2 * t - 2) * (2 * t - 2) + 1,
            });
        }, 3200);

        return () => {
            clearTimeout(t1);
            clearTimeout(t2);
            map.remove();
            mapRef.current = null;
        };
    }, []);

    // Redraw markers + route when activities change
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        const draw = () => {
            // Remove old markers
            markersRef.current.forEach(m => m.remove());
            markersRef.current = [];

            activities.forEach((act, idx) => {
                const color = CAT_COLOR[act.category] ?? '#00c9ff';
                const isHovered = hoveredId === act.id;

                const el = document.createElement('div');
                el.className = 'imap-pin' + (isHovered ? ' imap-pin--hovered' : '');
                el.style.cssText = `
                    width: 32px; height: 32px; border-radius: 50%;
                    background: ${color};
                    border: 2.5px solid rgba(255,255,255,${isHovered ? 0.9 : 0.4});
                    display: flex; align-items: center; justify-content: center;
                    font-size: 13px; font-weight: 700; color: #fff;
                    cursor: pointer;
                    box-shadow: ${isHovered ? `0 0 18px 6px ${color}88` : '0 2px 8px rgba(0,0,0,0.55)'};
                    transition: all 0.25s ease;
                    z-index: ${isHovered ? 10 : 1};
                `;
                el.textContent = String(idx + 1);

                el.addEventListener('mouseenter', () => onMarkerHover(act.id));
                el.addEventListener('mouseleave', () => onMarkerHover(null));
                el.addEventListener('click', () => setPopupActivity(act));

                const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
                    .setLngLat(act.coords)
                    .addTo(map);

                markersRef.current.push(marker);
            });

            // Route polyline
            const coords = activities.map(a => a.coords);
            const routeData: GeoJSON.Feature<GeoJSON.LineString> = {
                type: 'Feature', properties: {},
                geometry: { type: 'LineString', coordinates: coords },
            };

            if (map.getSource('plan-route')) {
                (map.getSource('plan-route') as mapboxgl.GeoJSONSource).setData(routeData);
            } else if (sourceAddedRef.current) {
                map.addSource('plan-route', { type: 'geojson', data: routeData });
                map.addLayer({
                    id: 'plan-route-line',
                    type: 'line',
                    source: 'plan-route',
                    paint: {
                        'line-color': '#00c9ff',
                        'line-width': 2,
                        'line-dasharray': [2, 2],
                        'line-opacity': 0.6,
                    },
                });
            }

            // Fit bounds to all markers — delayed on first draw to let fly-in finish
            if (coords.length > 1) {
                const bounds = coords.reduce(
                    (b, c) => b.extend(c as [number, number]),
                    new mapboxgl.LngLatBounds(coords[0], coords[0])
                );
                const isFirstDraw = !sourceAddedRef.current;
                const fitDelay = isFirstDraw ? 6600 : 600;
                setTimeout(() => {
                    map.fitBounds(bounds, { padding: 80, maxZoom: 14, duration: 1200, pitch: 30 });
                }, fitDelay);
            }

        };

        if (map.isStyleLoaded()) {
            sourceAddedRef.current = true;
            draw();
        } else {
            map.once('load', () => { sourceAddedRef.current = true; draw(); });
        }
    }, [activities, hoveredId]);

    return (
        <div className="imap-root" style={{ position: 'relative', width: '100%', height: '100%' }}>
            <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
            {popupActivity && (
                <PlacePopup activity={popupActivity} onClose={() => setPopupActivity(null)} />
            )}
        </div>
    );
}
