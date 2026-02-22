import { useEffect, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';

const TOKEN = import.meta.env.VITE_MAPBOX_TOKEN as string | undefined;

export interface VisitPlace {
    id: number;
    name: string;
    lat: number;
    lng: number;
    type: 'flight' | 'place' | 'food' | 'hotel';
    day: number;
    desc: string;
    img: string;
}

// All Chennai visit locations with images from Unsplash
export const CHENNAI_PLACES: VisitPlace[] = [
    { id: 1, name: 'Marina Beach', lat: 13.0500, lng: 80.2824, type: 'place', day: 1, desc: 'World\'s second longest urban beach. Perfect for sunrise walks, kite flying and street food.', img: 'https://images.unsplash.com/photo-1596402184320-417e7178b2cd?w=400&h=220&fit=crop' },
    { id: 2, name: 'Kapaleeshwarar Temple', lat: 13.0337, lng: 80.2693, type: 'place', day: 1, desc: 'Ancient Dravidian-style Hindu temple dedicated to Lord Shiva. Famous for its colourful gopuram tower.', img: 'https://images.unsplash.com/photo-1582510003544-4d00b7f74220?w=400&h=220&fit=crop' },
    { id: 3, name: 'San Thome Cathedral', lat: 13.0344, lng: 80.2780, type: 'place', day: 1, desc: 'Neo-Gothic Catholic cathedral built over the tomb of Saint Thomas the Apostle on the Marina coast.', img: 'https://images.unsplash.com/photo-1548013146-72479768bada?w=400&h=220&fit=crop' },
    { id: 4, name: 'Mylapore Local Lunch', lat: 13.0330, lng: 80.2676, type: 'food', day: 1, desc: 'Authentic South Indian meals — rice, sambar, rasam, kootu and papad on a banana leaf.', img: 'https://images.unsplash.com/photo-1567337710282-00832b415979?w=400&h=220&fit=crop' },
    { id: 5, name: 'Government Museum', lat: 13.0638, lng: 80.2588, type: 'place', day: 2, desc: 'Second oldest museum in India with artefacts, bronzes, and the famous Amaravati sculptures.', img: 'https://images.unsplash.com/photo-1564507592333-c60657eea523?w=400&h=220&fit=crop' },
    { id: 6, name: 'T.Nagar Shopping', lat: 13.0418, lng: 80.2341, type: 'place', day: 2, desc: 'Chennai\'s busiest commercial district — silk sarees, jewellery, textiles and street shopping.', img: 'https://images.unsplash.com/photo-1555529771-7888783a18d3?w=400&h=220&fit=crop' },
    { id: 7, name: 'Murugan Idli Shop', lat: 13.0827, lng: 80.2707, type: 'food', day: 2, desc: 'Iconic Tamil Nadu chain famous for its soft idlis with podi, sambar and six varieties of chutney.', img: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=400&h=220&fit=crop' },
    { id: 8, name: 'Madras Dosa House', lat: 13.0878, lng: 80.2785, type: 'food', day: 3, desc: 'Classic breakfast spot famous for crispy paper dosa, masala dosa and filter coffee.', img: 'https://images.unsplash.com/photo-1589301761961-ac7a4cda1a5a?w=400&h=220&fit=crop' },
    { id: 9, name: 'Express Avenue Mall', lat: 13.0631, lng: 80.2622, type: 'place', day: 3, desc: 'One of Tamilnadu\'s largest malls with 200+ retail stores, multiplex cinema and food court.', img: 'https://images.unsplash.com/photo-1519566335946-e6f65f0f4fdf?w=400&h=220&fit=crop' },
    { id: 10, name: "Elliot's Beach", lat: 12.9988, lng: 80.2708, type: 'place', day: 3, desc: 'Quieter beach than Marina, popular with locals for evening walks and Tamil street snacks.', img: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=400&h=220&fit=crop' },
];

const TYPE_COLOR: Record<string, string> = {
    place: '#7c6fff',
    food: '#f59e0b',
    hotel: '#22D3EE',
    flight: '#34d399',
};

const TYPE_LABEL: Record<string, string> = {
    place: '📍 Attraction',
    food: '🍽️ Food',
    hotel: '🏨 Hotel',
    flight: '✈️ Transport',
};

interface VisitMapProps {
    activeDay?: number | null;
}

export default function VisitMap({ activeDay = null }: VisitMapProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<mapboxgl.Map | null>(null);
    const markersRef = useRef<mapboxgl.Marker[]>([]);
    const [selectedPlace, setSelectedPlace] = useState<VisitPlace | null>(null);

    useEffect(() => {
        const el = containerRef.current;
        if (!el || !TOKEN) return;

        mapboxgl.accessToken = TOKEN;

        const map = new mapboxgl.Map({
            container: el,
            style: 'mapbox://styles/mapbox/navigation-night-v1',
            center: [80.2707, 13.0450],
            zoom: 11.5,
            pitch: 40,
            bearing: -10,
            attributionControl: false,
        });

        mapRef.current = map;
        map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'bottom-right');

        map.on('load', () => {
            const filtered = activeDay
                ? CHENNAI_PLACES.filter(p => p.day === activeDay)
                : CHENNAI_PLACES;

            // Add dashed route line
            const coords = filtered.map(p => [p.lng, p.lat] as [number, number]);
            if (coords.length > 1) {
                map.addSource('route', {
                    type: 'geojson',
                    data: { type: 'Feature', geometry: { type: 'LineString', coordinates: coords }, properties: {} }
                });
                map.addLayer({
                    id: 'route-line',
                    type: 'line',
                    source: 'route',
                    layout: { 'line-join': 'round', 'line-cap': 'round' },
                    paint: { 'line-color': 'rgba(124,111,255,0.45)', 'line-width': 2, 'line-dasharray': [2, 3] }
                });
            }

            // Add markers
            filtered.forEach(place => {
                const markerEl = document.createElement('div');
                markerEl.className = 'vm-pin';
                markerEl.style.cssText = `
                    width: 34px; height: 34px;
                    border-radius: 50%;
                    background: ${TYPE_COLOR[place.type]};
                    border: 2.5px solid rgba(255,255,255,0.85);
                    display: flex; align-items: center; justify-content: center;
                    font-size: 13px; font-weight: 800; color: white;
                    box-shadow: 0 4px 16px rgba(0,0,0,0.6);
                    cursor: pointer;
                    user-select: none;
                    transition: transform 0.15s, box-shadow 0.15s;
                    position: relative;
                    z-index: 1;
                `;
                markerEl.textContent = `${place.id}`;

                // Hover glow
                markerEl.addEventListener('mouseenter', () => {
                    markerEl.style.transform = 'scale(1.25)';
                    markerEl.style.boxShadow = `0 6px 22px ${TYPE_COLOR[place.type]}80`;
                    markerEl.style.zIndex = '999';
                });
                markerEl.addEventListener('mouseleave', () => {
                    markerEl.style.transform = 'scale(1)';
                    markerEl.style.boxShadow = '0 4px 16px rgba(0,0,0,0.6)';
                    markerEl.style.zIndex = '1';
                });

                // Click — show React detail card WITHOUT moving map
                markerEl.addEventListener('click', (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setSelectedPlace(prev => prev?.id === place.id ? null : place);
                });

                const marker = new mapboxgl.Marker({ element: markerEl, anchor: 'center' })
                    .setLngLat([place.lng, place.lat])
                    .addTo(map);

                markersRef.current.push(marker);
            });
        });

        // Click on map canvas clears selection
        map.on('click', () => setSelectedPlace(null));

        return () => {
            markersRef.current.forEach(m => m.remove());
            markersRef.current = [];
            map.remove();
            mapRef.current = null;
        };
    }, [activeDay]);

    const filtered = activeDay ? CHENNAI_PLACES.filter(p => p.day === activeDay) : CHENNAI_PLACES;

    if (!TOKEN) {
        return (
            <div className="vm-fallback">
                {CHENNAI_PLACES.map(p => (
                    <div key={p.id} className="vm-fallback-pin" style={{ background: TYPE_COLOR[p.type] }}>
                        <span>{p.id}</span><p>{p.name}</p>
                    </div>
                ))}
            </div>
        );
    }

    return (
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
            {/* Mapbox canvas */}
            <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

            {/* Stop count badge */}
            <div className="vm-count-badge">📍 {filtered.length} stops</div>

            {/* Legend */}
            <div className="vm-legend">
                <div className="vm-legend-item"><span style={{ background: TYPE_COLOR.place }} />Places</div>
                <div className="vm-legend-item"><span style={{ background: TYPE_COLOR.food }} />Food</div>
                <div className="vm-legend-item"><span style={{ background: TYPE_COLOR.hotel }} />Hotel</div>
            </div>

            {/* React-rendered place detail card (no map jump!) */}
            {selectedPlace && (
                <div className="vm-detail-card" onClick={e => e.stopPropagation()}>
                    <button className="vm-detail-close" onClick={() => setSelectedPlace(null)}>✕</button>
                    <img
                        src={selectedPlace.img}
                        alt={selectedPlace.name}
                        className="vm-detail-img"
                        onError={e => { (e.target as HTMLImageElement).src = `https://picsum.photos/seed/${selectedPlace.id}/400/220`; }}
                    />
                    <div className="vm-detail-body">
                        <div className="vm-detail-top">
                            <span className="vm-detail-num" style={{ background: TYPE_COLOR[selectedPlace.type] }}>{selectedPlace.id}</span>
                            <span className="vm-detail-type">{TYPE_LABEL[selectedPlace.type]}</span>
                            <span className="vm-detail-day">Day {selectedPlace.day}</span>
                        </div>
                        <h3 className="vm-detail-name">{selectedPlace.name}</h3>
                        <p className="vm-detail-desc">{selectedPlace.desc}</p>
                    </div>
                </div>
            )}
        </div>
    );
}
