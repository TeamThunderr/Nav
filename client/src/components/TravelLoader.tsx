import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';

interface Props {
    isVisible: boolean;
    message?: string;
}

const QUOTES = [
    "Preparing your passport...",
    "Fueling the jet engines...",
    "Scanning global horizons...",
    "Plotting the perfect route...",
    "Syncing with local timezones...",
    "Gathering local secrets...",
    "Consulting the travel gods...",
    "Packing your digital bags...",
];

const overlayStyle: React.CSSProperties = {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100vw',
    height: '100vh',
    zIndex: 2147483647,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'rgba(4, 7, 14, 0.97)',
    backdropFilter: 'blur(16px)',
    WebkitBackdropFilter: 'blur(16px)',
};

const globeContainerStyle: React.CSSProperties = {
    position: 'relative',
    width: '200px',
    height: '200px',
    marginBottom: '48px',
};

const globeStyle: React.CSSProperties = {
    width: '100%',
    height: '100%',
    borderRadius: '50%',
    background: 'radial-gradient(circle at 30% 30%, #1e3a5f, #04070e)',
    boxShadow: '0 0 80px rgba(0,201,255,0.25), inset -20px -20px 50px rgba(0,0,0,0.7), inset 10px 10px 30px rgba(255,255,255,0.05)',
    overflow: 'hidden',
    position: 'relative',
};

const textContainerStyle: React.CSSProperties = {
    textAlign: 'center',
    maxWidth: '380px',
};

const msgStyle: React.CSSProperties = {
    fontSize: '20px',
    fontWeight: 700,
    color: '#ffffff',
    marginBottom: '12px',
    letterSpacing: '0.05em',
    textTransform: 'uppercase',
    fontFamily: 'Inter, system-ui, sans-serif',
};

const submsgStyle: React.CSSProperties = {
    fontSize: '15px',
    color: '#64748b',
    fontStyle: 'italic',
    fontFamily: 'Inter, system-ui, sans-serif',
};

export default function TravelLoader({ isVisible, message }: Props) {
    const [quoteIdx, setQuoteIdx] = useState(0);
    const [angle, setAngle] = useState(0);

    useEffect(() => {
        if (!isVisible) return;
        const q = setInterval(() => setQuoteIdx(p => (p + 1) % QUOTES.length), 2500);
        return () => clearInterval(q);
    }, [isVisible]);

    useEffect(() => {
        if (!isVisible) return;
        let frame: number;
        let last = performance.now();
        const tick = (now: number) => {
            const delta = now - last;
            last = now;
            setAngle(a => a + delta * 0.08); // ~0.08 deg per ms = ~1 revolution per ~4.5s
            frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(frame);
    }, [isVisible]);

    if (!isVisible) return null;

    // Plane orbiting: compute x,y on an ellipse
    const rad = (angle * Math.PI) / 180;
    const rx = 130; // horizontal radius
    const ry = 50;  // vertical radius (foreshortened)
    const px = Math.cos(rad) * rx;
    const py = Math.sin(rad) * ry;
    // depth for opacity
    const depth = (Math.sin(rad) + 1) / 2;

    const orbitRingStyle: React.CSSProperties = {
        position: 'absolute',
        top: '50%',
        left: '50%',
        width: `${rx * 2}px`,
        height: `${ry * 2}px`,
        marginLeft: `-${rx}px`,
        marginTop: `-${ry}px`,
        border: '1px dashed rgba(0,201,255,0.25)',
        borderRadius: '50%',
        pointerEvents: 'none',
    };

    const planeStyle: React.CSSProperties = {
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: `translate(calc(-50% + ${px}px), calc(-50% + ${py}px)) rotate(${angle + 90}deg)`,
        color: '#00c9ff',
        filter: `drop-shadow(0 0 ${8 + depth * 6}px #00c9ff)`,
        opacity: 0.5 + depth * 0.5,
    };

    const loader = (
        <div style={overlayStyle}>
            {/* Globe */}
            <div style={globeContainerStyle}>
                {/* Rotating map */}
                <div style={globeStyle}>
                    <div style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '200%',
                        height: '100%',
                        backgroundImage: `url('https://upload.wikimedia.org/wikipedia/commons/e/ec/World_map_blank_without_borders.svg')`,
                        backgroundSize: '50% 100%',
                        backgroundRepeat: 'repeat-x',
                        opacity: 0.2,
                        filter: 'invert(1) brightness(2)',
                        animation: 'globeRotate 10s linear infinite',
                    }} />
                </div>

                {/* Orbit ring */}
                <div style={orbitRingStyle} />

                {/* Animated plane */}
                <div style={planeStyle}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
                    </svg>
                </div>
            </div>

            {/* Text */}
            <div style={textContainerStyle}>
                <h3 style={msgStyle}>{message || 'Preparing your journey'}</h3>
                <p style={{ ...submsgStyle, opacity: 0.7 + Math.sin(Date.now() / 700) * 0.3 }}>
                    {QUOTES[quoteIdx]}
                </p>
            </div>
        </div>
    );

    // Render via portal directly into document.body - bypasses ALL stacking contexts
    return createPortal(loader, document.body);
}
