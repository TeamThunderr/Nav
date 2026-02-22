import React, { useEffect, useRef, useState } from 'react';

interface Props {
    onClose: () => void;
    dayLabel: string;
    isTripEnd?: boolean;
}

export default function CelebrationView({ onClose, dayLabel, isTripEnd }: Props) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [rating, setRating] = useState(0);
    const [feedback, setFeedback] = useState('');
    const [submitted, setSubmitted] = useState(false);
    const [showForm, setShowForm] = useState(false);

    useEffect(() => {
        // Show form after 3.5 seconds of pure celebration
        const timer = setTimeout(() => setShowForm(true), 3500);
        return () => clearTimeout(timer);
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        let animationFrameId: number;

        const resize = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        };

        window.addEventListener('resize', resize);
        resize();

        // Firecrackers / particles
        class Particle {
            x: number;
            y: number;
            color: string;
            radius: number;
            velocity: { x: number; y: number };
            alpha: number;
            friction: number;
            gravity: number;

            constructor(x: number, y: number, color: string) {
                this.x = x;
                this.y = y;
                this.color = color;
                this.radius = Math.random() * 3 + 1;
                const angle = Math.random() * Math.PI * 2;
                const force = Math.random() * 7 + 5; // Slightly faster for trip end
                this.velocity = {
                    x: Math.cos(angle) * force,
                    y: Math.sin(angle) * force
                };
                this.alpha = 1;
                this.friction = 0.96;
                this.gravity = 0.15;
            }

            draw() {
                if (!ctx) return;
                ctx.save();
                ctx.globalAlpha = this.alpha;
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
                ctx.fillStyle = this.color;
                ctx.fill();
                ctx.restore();
            }

            update() {
                this.velocity.x *= this.friction;
                this.velocity.y *= this.friction;
                this.velocity.y += this.gravity;
                this.x += this.velocity.x;
                this.y += this.velocity.y;
                this.alpha -= 0.01;
            }
        }

        let particles: Particle[] = [];
        const colors = ['#22D3EE', '#a78bfa', '#34d399', '#FB923C', '#F87171', '#F472B6', '#FACC15'];

        const createFirework = (x: number, y: number) => {
            const color = colors[Math.floor(Math.random() * colors.length)];
            const count = isTripEnd ? 60 : 40;
            for (let i = 0; i < count; i++) {
                particles.push(new Particle(x, y, color));
            }
        };

        let timerCount = 0;
        const animate = () => {
            animationFrameId = requestAnimationFrame(animate);
            ctx.clearRect(0, 0, canvas.width, canvas.height);

            const interval = isTripEnd ? 30 : 45;
            if (timerCount % interval === 0) {
                createFirework(Math.random() * canvas.width, Math.random() * (canvas.height * 0.7));
            }
            timerCount++;

            particles = particles.filter(p => p.alpha > 0);
            particles.forEach(p => {
                p.update();
                p.draw();
            });
        };

        animate();

        return () => {
            cancelAnimationFrame(animationFrameId);
            window.removeEventListener('resize', resize);
        };
    }, [isTripEnd]);

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitted(true);
        setTimeout(() => onClose(), 2000);
    };

    return (
        <div className="celebration-overlay">
            <canvas ref={canvasRef} className="celebration-canvas" />

            {!showForm ? (
                <div className="celebration-grand-title">
                    <span className="celebration-icon-large">🎊</span>
                    <h1>{isTripEnd ? "Journey Completed!" : "Day Completed!"}</h1>
                    <p>{isTripEnd ? "You've finished your entire 3-day adventure." : `Great job finishing ${dayLabel}.`}</p>
                </div>
            ) : (
                <div className="celebration-card">
                    {!submitted ? (
                        <>
                            <div className="celebration-header">
                                <span className="celebration-icon">🎉</span>
                                <h2>{isTripEnd ? "How was the trip?" : "Great Success!"}</h2>
                                <p>{isTripEnd ? "Share your thoughts on the overall experience." : `You've successfully completed ${dayLabel}.`}</p>
                            </div>

                            <form className="celebration-form" onSubmit={handleSubmit}>
                                <div className="feedback-group">
                                    <label>Rate your {isTripEnd ? "entire trip" : "day"}</label>
                                    <div className="star-rating">
                                        {[1, 2, 3, 4, 5].map(star => (
                                            <button
                                                key={star}
                                                type="button"
                                                className={`star-btn ${rating >= star ? 'active' : ''}`}
                                                onClick={() => setRating(star)}
                                            >
                                                ★
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="feedback-group">
                                    <label>Your feedback matters</label>
                                    <textarea
                                        value={feedback}
                                        onChange={(e) => setFeedback(e.target.value)}
                                        placeholder={isTripEnd ? "What was your favorite part of the journey?" : "Tell us what you liked..."}
                                        required
                                    />
                                </div>

                                <button type="submit" className="finish-btn" disabled={rating === 0}>
                                    {isTripEnd ? "Complete Journey" : "Finish Day"}
                                </button>
                            </form>
                        </>
                    ) : (
                        <div className="celebration-success">
                            <span className="success-check">✓</span>
                            <h3>Feedback Received!</h3>
                            <p>Thank you for traveling with TRAVAULT.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
