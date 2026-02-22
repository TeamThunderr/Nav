import { useEffect, useRef, useMemo } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import type { Activity, Day } from '../../data/mockItinerary';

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

    // Calculate global sequence and flatten activities with day info
    const flatActivities = useMemo(() => {
        let globalIdx = 0;
        return allDays.flatMap((day, dIdx) =>
            day.activities.map((act) => ({
                ...act,
                dayIndex: dIdx,
                globalNumber: ++globalIdx,
                isCurrentDay: dIdx === activeDayIdx,
                localIdx: day.activities.indexOf(act)
            }))
        );
    }, [allDays, activeDayIdx]);

    // Init map once
    useEffect(() => {
        if (!containerRef.current || mapRef.current) return;
        mapboxgl.accessToken = TOKEN;

        const map = new mapboxgl.Map({
            container: containerRef.current,
            style: 'mapbox://styles/mapbox/dark-v11',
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
                let backgroundColor = baseColor;
                let opacity = 1;
                let scale = 1;

                if (!act.isCurrentDay) {
                    opacity = 0.4;
                    scale = 0.75;
                    // For other days, we can use a desaturated version or just slightly dimmed
                    backgroundColor = '#475569'; // Neutral slate for other days
                } else if (isDone) {
                    opacity = 0.6;
                    backgroundColor = '#cbd5e1'; // Light grey for done activities
                }

                const el = document.createElement('div');
                el.className = 'sim-pin' +
                    (isActive ? ' sim-pin--active' : '') +
                    (isDisrupted ? ' sim-pin--disrupted' : '') +
                    (!act.isCurrentDay ? ' sim-pin--other-day' : '');

                el.style.cssText = `
                    width:32px;height:32px;border-radius:50%;
                    background:${backgroundColor};
                    opacity:${opacity};
                    transform: scale(${scale});
                    border:2px solid ${isDone ? 'rgba(255,255,255,0.15)' : 'rgba(255,255,255,0.4)'};
                    display:flex;align-items:center;justify-content:center;
                    font-size:13px;font-weight:700;color:#fff;
                    cursor:pointer;
                    box-shadow:${isActive ? `0 0 16px 6px ${backgroundColor}55` : isDisrupted ? '0 0 12px 4px #F8717155' : '0 2px 8px rgba(0,0,0,0.5)'};
                    transition:all 0.4s ease;
                `;
                el.textContent = String(act.globalNumber);

                const marker = new mapboxgl.Marker({ element: el, anchor: 'center' })
                    .setLngLat(act.coords as [number, number])
                    .addTo(map);

                el.addEventListener('click', () => {
                    new mapboxgl.Popup({ offset: 18, className: 'travault-popup', closeButton: true, closeOnClick: true, maxWidth: '260px' })
                        .setLngLat(act.coords as [number, number])
                        .setHTML(`
                            <div class="mp-popup">
                                <div class="mp-popup-img-wrap">
                                    <img class="mp-popup-img" src="https://picsum.photos/seed/${encodeURIComponent(act.name)}/400/200" onerror="this.style.display='none'" />
                                    <div class="mp-popup-num" style="background:${backgroundColor}">${act.globalNumber}</div>
                                </div>
                                <div class="mp-popup-body">
                                    <div class="mp-popup-meta">
                                        <span class="mp-popup-time">Day ${act.dayIndex + 1} · ${act.time}</span>
                                        ${isDisrupted ? '<span class="mp-popup-dur" style="color:#F87171">⚠ Disrupted</span>' : ''}
                                    </div>
                                    <h3 class="mp-popup-name">${act.name}</h3>
                                    <p class="mp-popup-desc">${act.description}</p>
                                    <div class="mp-popup-bar" style="background:${backgroundColor}"></div>
                                </div>
                            </div>
                        `)
                        .addTo(map);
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
