import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import TravelLoader from '../components/TravelLoader';

interface Trip {
    id: string;
    operationalTitle: string;
    city: string;
    dates: string;
    resilience: number;
    status: 'Live' | 'Upcoming' | 'Completed';
    lastUpdated: string;
    predictionAccuracy: number;
    history: string[];
}

const MOCK_TRIPS: Trip[] = [
    {
        id: 'trip_1',
        operationalTitle: "Operational: Chennai Coastal Zone",
        city: "Chennai",
        dates: "Oct 2 – Oct 4",
        resilience: 82,
        status: "Live",
        lastUpdated: "2 hrs ago",
        predictionAccuracy: 98.4,
        history: [
            "[AUTONOMOUS] Rerouted via Blue Line to bypass crowd spike at Teynampet.",
            "Day 2 reordered due to rain (+14 resilience gain).",
            "Predictive: Weather instability detected; fallback indoor alternatives pre-cached."
        ]
    },
    {
        id: 'trip_2',
        operationalTitle: "Optimal: Tokyo Metro Hub",
        city: "Tokyo",
        dates: "Nov 10 – Nov 15",
        resilience: 94,
        status: "Completed",
        lastUpdated: "1 day ago",
        predictionAccuracy: 99.1,
        history: [
            "Seamless execution. Zero intervention required over 5 days.",
            "Weather patterns remained stable within nominal parameters.",
            "High-efficiency transit routes maintained 100% schedule adherence."
        ]
    },
    {
        id: 'trip_3',
        operationalTitle: "Warning: Paris Central District",
        city: "Paris",
        dates: "Dec 20 – Dec 25",
        resilience: 58,
        status: "Upcoming",
        lastUpdated: "4 hrs ago",
        predictionAccuracy: 84.5,
        history: [
            "Risk Assessment: Low resilience due to transit congestion (Pre-trip).",
            "AI Recommendation: Shift morning museum visits to afternoon sequence.",
            "Conflict detected: Strike action likely in central district. Generating alternate buffers."
        ]
    }
];

export default function DashboardPage() {
    const navigate = useNavigate();
    const [expandedTrip, setExpandedTrip] = useState<string | null>(null);

    // Dynamic Calculations
    const averageResilience = Math.round(
        MOCK_TRIPS.reduce((sum, t) => sum + t.resilience, 0) / MOCK_TRIPS.length
    );
    const totalTrips = MOCK_TRIPS.length;
    const disruptionsAvoided = 7;

    const getResilienceColor = (score: number) => {
        if (score > 80) return "text-emerald-400";
        if (score >= 60) return "text-amber-400";
        return "text-rose-400";
    };

    const getResilienceGlow = (score: number) => {
        if (score > 80) return "shadow-[0_0_20px_rgba(52,211,153,0.15)] border-emerald-500/30";
        if (score >= 60) return "shadow-[0_0_20px_rgba(251,191,36,0.15)] border-amber-500/30";
        return "shadow-[0_0_20px_rgba(244,63,94,0.15)] border-rose-500/30";
    };

    const getStatusStyles = (status: string) => {
        switch (status) {
            case 'Live': return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-[0_0_10px_rgba(6,182,212,0.2)]';
            case 'Upcoming': return 'bg-violet-500/20 text-violet-300 border-violet-500/40';
            case 'Completed': return 'bg-slate-700/30 text-slate-400 border-slate-700/50';
            default: return 'bg-slate-700/30 text-slate-400 border-slate-700';
        }
    };
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        // Simulate loading trips from a backend
        const timer = setTimeout(() => setIsLoading(false), 1500);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="min-h-screen bg-[#06080f] text-slate-200 p-4 md:p-10 font-sans selection:bg-cyan-500/30">
            {/* Background Decorative Elements */}
            <div className="fixed inset-0 overflow-hidden pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-cyan-500/5 blur-[120px] rounded-full" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-violet-500/5 blur-[120px] rounded-full" />
            </div>

            {/* Header Area */}
            <header className="max-w-7xl mx-auto mb-12 flex flex-col md:flex-row md:items-end justify-between gap-8 relative z-10">
                <div className="space-y-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-cyan-500/10 border border-cyan-500/30 rounded-xl flex items-center justify-center shadow-lg shadow-cyan-500/10">
                            <svg className="w-6 h-6 text-cyan-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 2L2 7l10 5 10-5-10-5z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2 17l10 5 10-5" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2 12l10 5 10-5" />
                            </svg>
                        </div>
                        <span className="text-cyan-500 font-bold tracking-[0.2em] text-xs uppercase">Enterprise Travel OS</span>
                    </div>
                    <h1 className="text-4xl md:text-5xl font-black tracking-tight text-white leading-tight">
                        Smart Travel <span className="bg-gradient-to-r from-cyan-400 to-blue-500 bg-clip-text text-fill-transparent text-transparent">Control Center</span>
                    </h1>
                    <p className="text-slate-400 text-lg max-w-2xl font-medium">
                        Autonomous monitoring. AI-driven resilience. Predictive adaptation logs.
                    </p>
                </div>

                <Link
                    to="/simulation"
                    className="group relative inline-flex items-center justify-center px-8 py-4 bg-slate-900 border border-slate-800 text-white font-bold rounded-2xl transition-all duration-300 hover:border-cyan-500/50 hover:bg-slate-800 shadow-2xl overflow-hidden"
                >
                    <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/10 to-blue-500/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                    <svg className="w-5 h-5 mr-3 text-cyan-400 group-hover:rotate-12 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Run Live Simulation
                </Link>
            </header>

            {/* Metrics Dashboard */}
            <section className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6 mb-16 relative z-10">
                {[
                    { label: "Average Resilience", value: averageResilience, suffix: "/ 100", color: getResilienceColor(averageResilience), sub: "System Optimal" },
                    { label: "Active Nodes", value: totalTrips, suffix: "Trips", color: "text-white", sub: "Monitoring across 3 regions" },
                    { label: "Disruptions Neutralized", value: disruptionsAvoided, suffix: "Events", color: "text-cyan-400", sub: "AI Self-Correction Active" }
                ].map((stat, i) => (
                    <div key={i} className="group relative bg-[#0d111c]/80 backdrop-blur-2xl border border-white/5 p-8 rounded-[32px] transition-all duration-500 hover:translate-y-[-4px] hover:bg-[#121829]">
                        <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-transparent via-cyan-500/20 to-transparent scale-x-0 group-hover:scale-x-100 transition-transform duration-500" />
                        <p className="text-slate-500 text-xs font-black uppercase tracking-[0.2em] mb-4">{stat.label}</p>
                        <div className="flex items-baseline gap-2 mb-2">
                            <span className={`text - 6xl font - black tracking - tighter ${stat.color} `}>{stat.value}</span>
                            <span className="text-slate-600 font-bold text-xl">{stat.suffix}</span>
                        </div>
                        <p className="text-slate-400 text-sm font-semibold flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
                            {stat.sub}
                        </p>
                    </div>
                ))}
            </section>

            {/* Main Operational Interface */}
            <main className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-10 relative z-10">
                {/* Operational Log Section */}
                <div className="lg:col-span-2 space-y-8">
                    <div className="flex items-center justify-between">
                        <h2 className="text-2xl font-black flex items-center tracking-tight">
                            <span className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mr-3">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            </span>
                            Live Deployment Feed
                        </h2>
                        <button onClick={() => navigate('/')} className="px-5 py-2 bg-white/5 hover:bg-white/10 text-white text-xs font-black uppercase tracking-widest border border-white/10 rounded-xl transition-all">
                            New Command
                        </button>
                    </div>

                    <div className="space-y-6">
                        {MOCK_TRIPS.map((trip) => (
                            <div
                                key={trip.id}
                                className={`group bg - [#0d111c] / 60 backdrop - blur - md border ${expandedTrip === trip.id ? 'border-cyan-500/50 ring-1 ring-cyan-500/20' : 'border-white/5'} rounded - [32px] transition - all duration - 500 overflow - hidden shadow - 2xl`}
                            >
                                <div className="p-8 md:p-10 flex flex-col md:flex-row gap-10">
                                    <div className="flex-1 space-y-6">
                                        <div className="flex items-center gap-4">
                                            <span className={`px - 4 py - 1.5 rounded - full text - [10px] font - black uppercase tracking - [0.2em] border ${getStatusStyles(trip.status)} `}>
                                                {trip.status}
                                            </span>
                                            <span className="text-slate-500 text-xs font-bold tracking-wider">Operational ID: {trip.id.toUpperCase()}</span>
                                        </div>

                                        <div>
                                            <p className="text-cyan-400 text-xs font-black uppercase tracking-[.15em] mb-2">{trip.operationalTitle}</p>
                                            <h3 className="text-4xl font-black text-white mb-2">{trip.city}</h3>
                                            <p className="text-slate-400 font-bold flex items-center text-sm">
                                                <svg className="w-4 h-4 mr-2 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                                {trip.dates}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-6 pt-4 border-t border-white/5">
                                            <button
                                                onClick={() => navigate('/simulation')}
                                                className="px-8 py-3.5 bg-cyan-600 hover:bg-cyan-500 text-white text-sm font-black rounded-2xl transition-all shadow-lg shadow-cyan-900/40 active:scale-95"
                                            >
                                                RESUME STREAM
                                            </button>
                                            <button
                                                onClick={() => setExpandedTrip(expandedTrip === trip.id ? null : trip.id)}
                                                className="text-slate-400 hover:text-white text-sm font-black uppercase tracking-widest flex items-center group/btn transition-colors"
                                            >
                                                {expandedTrip === trip.id ? 'Hide Logs' : 'Engine Logs'}
                                                <svg className={`w - 5 h - 5 ml - 2 transition - transform duration - 500 ${expandedTrip === trip.id ? 'rotate-180 text-cyan-400' : 'group-hover:translate-y-1'} `} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" /></svg>
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex flex-col items-center md:items-end justify-center min-w-[140px]">
                                        <div className={`p - 6 rounded - [24px] bg - black / 40 border transition - all duration - 500 ${getResilienceGlow(trip.resilience)} `}>
                                            <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.2em] mb-2 text-center">Resilience</p>
                                            <div className={`text - 5xl font - black tracking - tighter ${getResilienceColor(trip.resilience)} `}>
                                                {trip.resilience}%
                                            </div>
                                        </div>
                                        <div className="mt-4 flex flex-col items-end gap-1">
                                            <span className="text-slate-500 text-[10px] font-bold uppercase">Prediction Accuracy</span>
                                            <span className="text-emerald-500 font-mono text-sm font-black">{trip.predictionAccuracy}%</span>
                                        </div>
                                    </div>
                                </div>

                                {/* Intelligent Expansion Section */}
                                <div className={`transition - all duration - 500 ease -in -out bg - [#06080f] / 50 overflow - hidden ${expandedTrip === trip.id ? 'max-h-[500px] border-t border-white/5 opacity-100' : 'max-h-0 opacity-0'} `}>
                                    <div className="p-10 space-y-6">
                                        <div className="flex items-center justify-between mb-4">
                                            <span className="text-slate-500 text-[10px] font-black uppercase tracking-[0.2em]">Engine Diagnostic Trail</span>
                                            <span className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 text-[10px] font-bold">LIVE SYNC OK</span>
                                        </div>
                                        <div className="space-y-4 font-mono">
                                            {trip.history.map((log, i) => (
                                                <div key={i} className="flex gap-4 group/log">
                                                    <span className="text-slate-600 text-xs mt-1">0{i + 1}</span>
                                                    <p className="text-slate-300 text-sm font-medium leading-relaxed group-hover/log:text-white transition-colors">
                                                        <span className="text-cyan-500/60 mr-2">❯</span>
                                                        {log}
                                                    </p>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* System Intel Sidepanel */}
                <div className="space-y-10">
                    <div className="flex items-center gap-3">
                        <span className="w-1.5 h-6 bg-cyan-500 rounded-full" />
                        <h2 className="text-2xl font-black tracking-tight">System Intel</h2>
                    </div>

                    <div className="bg-gradient-to-b from-[#0d111c] to-[#080b0f] border border-white/5 rounded-[32px] p-8 shadow-2xl relative overflow-hidden group">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-500/5 blur-3xl pointer-events-none" />

                        <div className="flex items-center gap-2 mb-8 p-3 rounded-2xl bg-cyan-500/5 border border-cyan-500/10">
                            <div className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.8)] animate-pulse" />
                            <span className="text-cyan-400 text-xs font-black uppercase tracking-[0.2em]">Cortex Engine Online</span>
                        </div>

                        <div className="space-y-10">
                            {[
                                { label: "System Insight", val: "Outdoor activities show critical weather sensitivity (Coastal zone detected). Auto-swapping protocols pre-warmed." },
                                { label: "Cognitive Learning", val: "Travel style pattern identified: Balanced Comfort. Optimization priority moved to: Reduced Transit Friction." },
                                { label: "Risk Matrix", val: "Crowd density threshold exceeded in Central. 2 autonomous replans executed (+21 resilience gain total)." }
                            ].map((intel, idx) => (
                                <div key={idx} className="space-y-3 group/item">
                                    <p className="text-slate-500 text-[10px] font-black uppercase tracking-[0.2em] group-hover/item:text-cyan-400 transition-colors">{intel.label}</p>
                                    <p className="text-slate-200 text-sm font-semibold border-l-2 border-slate-800 group-hover/item:border-cyan-500 pl-4 py-1 leading-relaxed transition-all">
                                        {intel.val}
                                    </p>
                                </div>
                            ))}
                        </div>

                        <button
                            className="w-full mt-12 py-4 bg-slate-800/50 hover:bg-slate-800 text-slate-400 hover:text-white text-xs font-black uppercase tracking-widest border border-white/5 rounded-2xl transition-all shadow-xl"
                            onClick={() => navigate('/demo')}
                        >
                            Trigger Global Disruption
                        </button>
                    </div>

                    {/* Operational Performance Card */}
                    <div className="bg-[#0d111c]/60 backdrop-blur-md border border-white/5 rounded-[32px] p-8">
                        <h4 className="text-xs font-extrabold text-slate-400 mb-6 uppercase tracking-[0.2em]">Engine Telemetry</h4>
                        <div className="space-y-4">
                            {[
                                { label: "Compute Latency", val: "42ms", color: "text-white" },
                                { label: "Optimization Cycle", val: "1,240 Iterations", color: "text-white" },
                                { label: "Goal Adherence", val: "99.8%", color: "text-emerald-400" }
                            ].map((tele, idx) => (
                                <div key={idx} className="flex justify-between items-center py-2 border-b border-white/5 last:border-0">
                                    <span className="text-xs font-bold text-slate-500 uppercase">{tele.label}</span>
                                    <span className={`text - xs font - mono font - black ${tele.color} `}>{tele.val}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </main>

            <TravelLoader isVisible={isLoading} message="Synchronizing your global itineraries" />
        </div>
    );
}
