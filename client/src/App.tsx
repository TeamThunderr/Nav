import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import PlannerPage from './pages/PlannerPage';
import SimulationPage from './pages/SimulationPage';

export default function App() {
    return (
        <BrowserRouter>
            <Routes>
                {/* Screen 1: Landing / Start Planning */}
                <Route path="/" element={<LandingPage />} />

                {/* Screen 2: Itinerary Review (will be built next) */}
                <Route path="/itinerary" element={<PlannerPage />} />

                {/* Screen 5: Demo / Simulation Panel */}
                <Route path="/simulation" element={<SimulationPage />} />

                {/* Legacy redirect */}
                <Route path="/planner" element={<Navigate to="/" replace />} />
            </Routes>
        </BrowserRouter>
    );
}
