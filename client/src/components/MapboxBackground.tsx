import { useEffect, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;

// World cities tour — longitude, latitude, zoom, pitch, bearing
const TOUR: Array<{
    center: [number, number];
    zoom: number;
    pitch: number;
    bearing: number;
    duration: number; // ms
}> = [
        { center: [2.35, 48.86], zoom: 3.2, pitch: 20, bearing: -10, duration: 8000 }, // Paris
        { center: [77.21, 28.61], zoom: 3.5, pitch: 25, bearing: 15, duration: 7500 }, // New Delhi
        { center: [-73.94, 40.65], zoom: 3.0, pitch: 15, bearing: -20, duration: 9000 }, // New York
        { center: [139.69, 35.69], zoom: 3.4, pitch: 30, bearing: 10, duration: 8000 }, // Tokyo
        { center: [-43.18, -22.91], zoom: 3.2, pitch: 20, bearing: -5, duration: 7000 }, // Rio
        { center: [18.42, -33.93], zoom: 3.1, pitch: 15, bearing: 20, duration: 8500 }, // Cape Town
        { center: [151.21, -33.87], zoom: 3.3, pitch: 25, bearing: -15, duration: 7500 }, // Sydney
        { center: [-0.13, 51.51], zoom: 3.0, pitch: 10, bearing: 5, duration: 9000 }, // London
    ];

// CSS keyframes injected once
const CSS_ID = 'mapbox-bg-keyframes';
if (typeof document !== 'undefined' && !document.getElementById(CSS_ID)) {
    const style = document.createElement('style');
    style.id = CSS_ID;
    style.textContent = `
    @keyframes mapBreath {
      0%   { filter: brightness(0.45) saturate(0.80) blur(1px); }
      50%  { filter: brightness(0.62) saturate(1.00) blur(0.3px); }
      100% { filter: brightness(0.45) saturate(0.80) blur(1px); }
    }
  `;
    document.head.appendChild(style);
}

export default function MapboxBackground() {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<mapboxgl.Map | null>(null);
    const tourIdxRef = useRef(0);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        const el = containerRef.current;
        if (!el || !TOKEN) {
            if (!TOKEN) console.warn('[TRAVAULT] VITE_MAPBOX_TOKEN missing in client/.env');
            return;
        }

        mapboxgl.accessToken = TOKEN;

        const map = new mapboxgl.Map({
            container: el,
            style: 'mapbox://styles/mapbox/navigation-night-v1',
            center: TOUR[0].center,
            zoom: TOUR[0].zoom,
            pitch: TOUR[0].pitch,
            bearing: TOUR[0].bearing,
            interactive: false,
            attributionControl: false,
            logoPosition: 'bottom-right',
        });

        mapRef.current = map;

        const flyToNext = () => {
            if (!mapRef.current) return;
            const idx = tourIdxRef.current;
            const stop = TOUR[idx];

            mapRef.current.flyTo({
                center: stop.center,
                zoom: stop.zoom,
                pitch: stop.pitch,
                bearing: stop.bearing,
                duration: stop.duration,
                easing: (t) => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t, // ease-in-out
            });

            tourIdxRef.current = (idx + 1) % TOUR.length;
            // Next hop starts just before current one finishes (overlap for seamlessness)
            timerRef.current = setTimeout(flyToNext, stop.duration - 600);
        };

        map.on('load', () => {
            // Hide all symbol (label / icon) layers
            const layers = map.getStyle()?.layers ?? [];
            for (const layer of layers) {
                if (layer.type === 'symbol') {
                    map.setLayoutProperty(layer.id, 'visibility', 'none');
                }
            }

            // Start city 1, then queue the tour
            tourIdxRef.current = 1;
            timerRef.current = setTimeout(flyToNext, TOUR[0].duration - 600);
        });

        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
            map.remove();
            mapRef.current = null;
        };
    }, []);

    return (
        <div
            ref={containerRef}
            style={{
                position: 'fixed',
                inset: 0,
                width: '100%',
                height: '100%',
                zIndex: 0,
                pointerEvents: 'none',
                animation: 'mapBreath 9s ease-in-out infinite',
            }}
        />
    );
}
