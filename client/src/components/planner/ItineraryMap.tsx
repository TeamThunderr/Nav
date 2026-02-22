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
    onTourEnd?: () => void;
}

export default function ItineraryMap({
    activities,
    center,
    hoveredId,
    onMarkerHover,
    mode = 'planning',
    onTourEnd
}: Props) {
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
            style: 'mapbox://styles/mapbox/streets-v12',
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

    // Cinematic Tour Logic
    useEffect(() => {
        const map = mapRef.current;
        if (!map || !isExplore || !activities.length) return;

        let isCancelled = false;

        const runTour = async () => {
            // 1. Initial Overview (Start)
            const allCoords = activities.map(a => a.coords);
            const fullBounds = new mapboxgl.LngLatBounds();
            allCoords.forEach(c => fullBounds.extend(c as [number, number]));

            map.fitBounds(fullBounds, {
                padding: { top: 100, bottom: 250, left: 100, right: 100 },
                duration: 2000, pitch: 30, essential: true
            });
            await new Promise(r => setTimeout(r, 2500));
            if (isCancelled) return;

            // 2. Journey Panning (Start -> Mid -> End)
            // We'll fly to Start, then a few key points, then End
            const tourPoints = [
                activities[0],
                ...activities.slice(1, -1).filter((_, i) => i % Math.max(1, Math.floor(activities.length / 3)) === 0),
                activities[activities.length - 1]
            ];

            for (let i = 0; i < tourPoints.length; i++) {
                map.flyTo({
                    center: tourPoints[i].coords as [number, number],
                    zoom: 15, pitch: 50, bearing: i % 2 === 0 ? 10 : -10,
                    duration: 4000, essential: true
                });
                await new Promise(r => setTimeout(r, 4500));
                if (isCancelled) return;
            }

            // 3. Final Full Overview (Back to Source View)
            map.fitBounds(fullBounds, {
                padding: { top: 120, bottom: 280, left: 120, right: 120 },
                duration: 4000, pitch: 35, bearing: 0, essential: true
            });

            // Signal end of tour
            if (onTourEnd) {
                setTimeout(onTourEnd, 4500); // Give time for the final animation to finish
            }
        };

        runTour();

        return () => { isCancelled = true; };
    }, [isExplore, activities.length]); // Added activities.length as safely trigger

    // Center and Zoom on selection
    useEffect(() => {
        const map = mapRef.current;
        if (!map || !activities.length || !isExplore) return;

        const currentHovered = activities.find(a => a.id === hoveredId);

        if (currentHovered) {
            map.flyTo({
                center: currentHovered.coords as [number, number],
                zoom: 16.5,
                duration: 1500,
                pitch: 65,
                bearing: 30,
                essential: true
            });
        }
    }, [hoveredId]);

    // Static FitBounds for Planning Mode
    useEffect(() => {
        const map = mapRef.current;
        if (!map || !activities.length || isExplore) return;

        const coords = activities.map(a => a.coords);
        const bounds = new mapboxgl.LngLatBounds();
        coords.forEach(c => bounds.extend(c as [number, number]));

        map.fitBounds(bounds, {
            padding: 40,
            duration: 2000,
            pitch: 15,
            bearing: -5
        });
    }, [activities, isExplore]);

    // Draw Markers and Route
    useEffect(() => {
        const map = mapRef.current;
        if (!map) return;

        const CAT_ICON: Record<string, string> = {
            attraction: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/></svg>',
            food: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M18 8h1a4 4 0 010 8h-1M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4V8zM6 1v3M10 1v3M14 1v3"/></svg>',
            transit: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M19 17h2m-2-4h2m-2-4h2m-2-4h2M9 9h6v6H9zM5 21l1-4h12l1 4M12 3v6"/></svg>',
            hotel: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
        };

        const drawMarkers = () => {
            markersRef.current.forEach(m => m.remove());
            markersRef.current = [];

            activities.forEach((act, idx) => {
                const color = CAT_COLOR[act.category] ?? '#00c9ff';
                const isHovered = hoveredId === act.id;
                const icon = CAT_ICON[act.category] ?? CAT_ICON.attraction;

                const el = document.createElement('div');
                el.className = `imap-pin ${isHovered ? 'imap-pin--active' : ''}`;
                el.dataset.id = act.id;

                el.style.cssText = `
                    width: 36px; height: 36px; border-radius: 50%;
                    background: ${isExplore ? color : 'rgba(15, 23, 42, 0.8)'};
                    border: 2px solid ${isExplore ? '#fff' : 'rgba(255,255,255,0.1)'};
                    box-shadow: ${isExplore ? `0 0 20px ${color}66` : '0 4px 12px rgba(0,0,0,0.4)'};
                    display: flex; flex-direction: column; align-items: center; justify-content: center;
                    color: #fff; cursor: pointer; transition: all 0.5s cubic-bezier(0.23, 1, 0.32, 1);
                    transform: ${isHovered ? 'scale(1.3) translateY(-8px)' : 'scale(1)'};
                    z-index: ${isHovered ? 100 : 1};
                    backdrop-filter: blur(8px);
                `;

                el.innerHTML = `
                    <div style="font-size: 8px; font-weight: 900; opacity: 0.8; margin-bottom: -1px">${idx + 1}</div>
                    ${icon}
                `;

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

                // Base line
                map.addLayer({
                    id: routeId,
                    type: 'line',
                    source: routeId,
                    layout: { 'line-join': 'round', 'line-cap': 'round' },
                    paint: {
                        'line-color': isExplore ? '#00c9ff' : 'rgba(255,255,255,0.05)',
                        'line-width': isExplore ? 5 : 2,
                        'line-opacity': 0.4,
                    }
                });

                if (isExplore) {
                    // Animated glow line
                    map.addLayer({
                        id: `${routeId}-glow`,
                        type: 'line',
                        source: routeId,
                        layout: { 'line-join': 'round', 'line-cap': 'round' },
                        paint: {
                            'line-color': '#00c9ff',
                            'line-width': 3,
                            'line-dasharray': [2, 2],
                        }
                    });

                    // Dash animation
                    let step = 0;
                    const animateDash = () => {
                        step = (step + 0.2) % 4;
                        if (map.getLayer(`${routeId}-glow`)) {
                            map.setPaintProperty(`${routeId}-glow`, 'line-dasharray', [step, 4 - step]);
                            requestAnimationFrame(animateDash);
                        }
                    };
                    animateDash();
                }
            }
        };

        if (map.isStyleLoaded()) {
            drawMarkers();
            drawRoute();
        } else {
            map.once('load', () => {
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
