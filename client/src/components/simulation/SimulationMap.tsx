import { useEffect, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { Activity } from '../../data/mockItinerary';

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
                const color = disrupted ? '#F87171' : done ? 'rgba(255,255,255,0.25)' : baseColor;

                const el = document.createElement('div');
                el.className = 'sim-pin' + (active ? ' sim-pin--active' : '') + (disrupted ? ' sim-pin--disrupted' : '');
                el.style.cssText = `
          width:32px;height:32px;border-radius:50%;
          background:${color};
          border:2px solid ${done ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.4)'};
          display:flex;align-items:center;justify-content:center;
          font-size:13px;font-weight:700;color:#fff;
          cursor:pointer;
          box-shadow:${active ? `0 0 16px 6px ${color}55` : disrupted ? '0 0 12px 4px #F8717155' : '0 2px 8px rgba(0,0,0,0.5)'};
          transition:all 0.4s ease;
        `;
                el.textContent = String(idx + 1);

                const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
                    .setLngLat(act.coords)
                    .addTo(map);

                // Popup on click
                el.addEventListener('click', () => {
                    new mapboxgl.Popup({ offset: 18, className: 'travault-popup', closeButton: true, closeOnClick: true, maxWidth: '260px' })
                        .setLngLat(act.coords)
                        .setHTML(`
              <div class="mp-popup">
                <div class="mp-popup-img-wrap">
                  <img class="mp-popup-img" src="https://picsum.photos/seed/${encodeURIComponent(act.name)}/400/200" onerror="this.style.display='none'" />
                  <div class="mp-popup-num" style="background:${color}">${idx + 1}</div>
                </div>
                <div class="mp-popup-body">
                  <div class="mp-popup-meta">
                    <span class="mp-popup-time">${act.time}</span>
                    ${disrupted ? '<span class="mp-popup-dur" style="color:#F87171">⚠ Disrupted</span>' : ''}
                  </div>
                  <h3 class="mp-popup-name">${act.name}</h3>
                  <p class="mp-popup-desc">${act.description}</p>
                  <div class="mp-popup-bar" style="background:${color}"></div>
                </div>
              </div>
            `)
                        .addTo(map);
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
        </div>
    );
}
