import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { Activity } from '../../data/mockItinerary';
import PlacePopup from './PlacePopup';

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string;

const CAT_COLOR: Record<string, string> = {
    attraction: '#00c9ff',
    food: '#34d399',
    transit: '#fbbf24',
    hotel: '#f472b6',
};

const CAT_LABEL: Record<string, string> = {
    attraction: 'Attraction',
    food: 'Food & Drink',
    transit: 'Transit',
    hotel: 'Accommodation',
};

interface Props {
    activities: Activity[];
    center: [number, number];
    hoveredId: string | null;
    onMarkerHover: (id: string | null) => void;
    mode?: 'planning' | 'explore';
}

export default function ItineraryMap({ activities, center, hoveredId, onMarkerHover, mode = 'planning' }: Props) {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<mapboxgl.Map | null>(null);
    const markersRef = useRef<mapboxgl.Marker[]>([]);
    const popupRef = useRef<mapboxgl.Popup | null>(null);
    const sourceAddedRef = useRef<boolean>(false);

    const isExplore = mode === 'explore';
    const [popupActivity, setPopupActivity] = useState<Activity | null>(null);
    const [popupIndex, setPopupIndex] = useState<number>(1);

    // Initial Map Setup
    useEffect(() => {
        if (!containerRef.current || mapRef.current || !TOKEN) return;
        mapboxgl.accessToken = TOKEN;

        const map = new mapboxgl.Map({
            container: containerRef.current,
            style: 'mapbox://styles/mapbox/dark-v11',
            center,
            zoom: isExplore ? 13 : 11,
            pitch: isExplore ? 55 : 30,
            bearing: isExplore ? 20 : -10,
            attributionControl: false,
            interactive: isExplore, // Disable interaction in planning
        });

        mapRef.current = map;

        return () => {
            map.remove();
            mapRef.current = null;
        };
    }, []);

    // Update Interactive State
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        if (isExplore) {
            map.dragPan.enable();
            map.scrollZoom.enable();
            map.boxZoom.enable();
            map.dragRotate.enable();
            map.keyboard.enable();
            map.doubleClickZoom.enable();
            map.touchZoomRotate.enable();
        } else {
            map.dragPan.disable();
            map.scrollZoom.disable();
            map.boxZoom.disable();
            map.dragRotate.disable();
            map.keyboard.disable();
            map.doubleClickZoom.disable();
            map.touchZoomRotate.disable();
        }
    }, [isExplore]);

    // Center and Zoom on selection or data change
    useEffect(() => {
        const map = mapRef.current;
        if (!map || !activities.length) return;

        const currentHovered = activities.find(a => a.id === hoveredId);

        if (currentHovered && isExplore) {
            map.easeTo({
                center: currentHovered.coords as [number, number],
                zoom: 15.5,
                duration: 1200,
                pitch: 65,
                bearing: 30
            });
        } else if (!isExplore) {
            const coords = activities.map(a => a.coords);
            const bounds = new mapboxgl.LngLatBounds();
            coords.forEach(c => bounds.extend(c as [number, number]));

            map.fitBounds(bounds, {
                padding: 40,
                duration: 2000,
                maxZoom: 12,
                pitch: 15,
                bearing: -5
            });
        } else {
            const coords = activities.map(a => a.coords);
            const bounds = new mapboxgl.LngLatBounds();
            coords.forEach(c => bounds.extend(c as [number, number]));

            map.fitBounds(bounds, {
                padding: { top: 100, bottom: 260, left: 100, right: 100 },
                duration: 1800,
                maxZoom: 14,
                pitch: 45,
                bearing: 10
            });
        }
    }, [activities, hoveredId, isExplore]);

    // Draw Markers and Route
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        const drawMarkers = () => {
            markersRef.current.forEach(m => m.remove());
            markersRef.current = [];

            activities.forEach((act, idx) => {
                const color = CAT_COLOR[act.category] ?? '#00c9ff';
                const isHovered = hoveredId === act.id;

                const el = document.createElement('div');
                el.className = `imap-pin ${isHovered ? 'imap-pin--active' : ''} ${isExplore ? 'imap-pin--pulse' : ''}`;
                el.dataset.id = act.id;

                if (isExplore) {
                    el.animate([
                        { boxShadow: `0 0 0 0px ${color}66` },
                        { boxShadow: `0 0 0 15px ${color}00` }
                    ], {
                        duration: 3000,
                        iterations: Infinity
                    });
                }

                el.style.cssText = `
                    width: 32px; height: 32px; border-radius: 50%;
                    background: ${isExplore ? color : 'rgba(255,255,255,0.05)'};
                    border: 2px solid ${isExplore ? '#fff' : 'rgba(255,255,255,0.2)'};
                    box-shadow: ${isHovered ? `0 0 24px ${color}` : '0 4px 12px rgba(0,0,0,0.4)'};
                    display: flex; align-items: center; justify-content: center;
                    font-size: 11px; font-weight: 900; color: #fff;
                    cursor: ${isExplore ? 'pointer' : 'default'}; 
                    transition: all 0.4s cubic-bezier(0.22, 1, 0.36, 1);
                    transform: ${isHovered ? 'scale(1.2) translateY(-6px)' : 'scale(1)'};
                    z-index: ${isHovered ? 100 : 1};
                    backdrop-filter: ${isExplore ? 'none' : 'blur(4px)'};
                `;
                el.textContent = String(idx + 1);

                if (isExplore) {
                    el.onmouseenter = () => onMarkerHover(act.id);
                    el.onmouseleave = () => onMarkerHover(null);
                    el.onclick = () => {
                        setPopupActivity(act);
                        setPopupIndex(idx + 1);
                    };
                }

                const marker = new mapboxgl.Marker({ element: el })
                    .setLngLat(act.coords as [number, number])
                    .addTo(map);

                markersRef.current.push(marker);
            });
        };

        const drawRoute = () => {
            const routeId = 'itinerary-route';
            const routeData = {
                type: 'Feature',
                properties: {},
                geometry: { type: 'LineString', coordinates: activities.map(a => a.coords) }
            };

            if (map.getSource(routeId)) {
                (map.getSource(routeId) as mapboxgl.GeoJSONSource).setData(routeData as any);
            } else {
                map.addSource(routeId, { type: 'geojson', data: routeData as any });
                map.addLayer({
                    id: routeId,
                    type: 'line',
                    source: routeId,
                    layout: { 'line-join': 'round', 'line-cap': 'round' },
                    paint: {
                        'line-color': isExplore ? '#00c9ff' : 'rgba(255,255,255,0.1)',
                        'line-width': isExplore ? 4 : 2,
                        'line-opacity': 0.6,
                        'line-dasharray': isExplore ? [1] : [2, 2]
                    }
                });
            }
        };

        if (map.isStyleLoaded()) {
            sourceAddedRef.current = true;
            drawMarkers();
            drawRoute();
        } else {
            map.once('load', () => {
                sourceAddedRef.current = true;
                drawMarkers();
                drawRoute();
            });
        }
    }, [activities, isExplore]);

    // Update Hover Classes without recreating markers
    useEffect(() => {
        markersRef.current.forEach(marker => {
            const el = marker.getElement();
            const id = el.dataset.id;
            const isHovered = id === hoveredId;
            const act = activities.find(a => a.id === id);
            const color = act ? (CAT_COLOR[act.category] ?? '#00c9ff') : '#00c9ff';

            if (isHovered) {
                el.classList.add('travault-map-pin--hovered');
                el.style.transform = 'scale(1.2) translateY(-6px)';
                el.style.boxShadow = `0 0 24px ${color}`;
                el.style.zIndex = '100';
            } else {
                el.classList.remove('travault-map-pin--hovered');
                el.style.transform = 'scale(1)';
                el.style.boxShadow = '0 4px 12px rgba(0,0,0,0.4)';
                el.style.zIndex = '1';
            }
        });
    }, [hoveredId, activities]);

    return (
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
            <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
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
