import { useEffect, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;

// Inject breathing keyframes once
const CSS_ID = 'mapbox-bg-keyframes';
if (!document.getElementById(CSS_ID)) {
    const style = document.createElement('style');
    style.id = CSS_ID;
    style.textContent = `
    @keyframes mapBreath {
      0%   { filter: brightness(0.45) saturate(0.80) blur(1px); }
      50%  { filter: brightness(0.62) saturate(1.00) blur(0.4px); }
      100% { filter: brightness(0.45) saturate(0.80) blur(1px); }
    }
    @keyframes mapScale {
      0%   { transform: scale(1.04); }
      50%  { transform: scale(1.08); }
      100% { transform: scale(1.04); }
    }
  `;
    document.head.appendChild(style);
}

export default function MapboxBackground() {
    const containerRef = useRef<HTMLDivElement>(null);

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
            center: [20, 15],   // centred on the world
            zoom: 2.2,
            pitch: 0,
            bearing: 0,
            interactive: false,
            attributionControl: false,
            logoPosition: 'bottom-right',
        });

        map.on('load', () => {
            // Hide text/icon layers — keep road/water/land geometry
            const layers = map.getStyle()?.layers ?? [];
            for (const layer of layers) {
                if (layer.type === 'symbol') {
                    map.setLayoutProperty(layer.id, 'visibility', 'none');
                }
            }

            let bearing = 0;
            let zoom = 2.2;
            let zoomDir = 1;

            // Continuous slow pan across the globe + zoom breathe
            const timer = setInterval(() => {
                bearing += 0.025;           // ~1.5° per second — visible drift
                zoom += 0.0008 * zoomDir;
                if (zoom > 2.7) zoomDir = -1;
                if (zoom < 1.9) zoomDir = 1;

                map.setBearing(bearing % 360);
                map.setZoom(zoom);
            }, 80);

            map.once('remove', () => clearInterval(timer));
        });

        return () => { map.remove(); };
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
                transformOrigin: 'center center',
                animation: 'mapBreath 9s ease-in-out infinite, mapScale 20s ease-in-out infinite',
            }}
        />
    );
}
