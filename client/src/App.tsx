import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import PlannerPage from './pages/PlannerPage';
import SimulationPage from './pages/SimulationPage';
import DemoPanel from './pages/DemoPanel';
import DashboardPage from './pages/DashboardPage';
import ProfilePage from './pages/ProfilePage';
import BookingPage from './pages/BookingPage';
import BookingDetailsPage from './pages/BookingDetailsPage';

export default function App() {
    return (
        <BrowserRouter>
            <Routes>
                {/* Screen 1: Landing */}
                <Route path="/" element={<LandingPage />} />

                {/* Screen 5: Minimal Dashboard */}
                <Route path="/dashboard" element={<DashboardPage />} />

                {/* Screen 2: Itinerary Review */}
                <Route path="/itinerary" element={<PlannerPage />} />

                {/* Screen 3: Live Trip View */}
                <Route path="/simulation" element={<SimulationPage />} />

                {/* Screen 4: Judge / Demo Control Panel */}
                <Route path="/demo" element={<DemoPanel />} />

                {/* Profile Page */}
                <Route path="/profile" element={<ProfilePage />} />

                {/* Booking Flow */}
                <Route path="/booking" element={<BookingPage />} />
                <Route path="/booking/details" element={<BookingDetailsPage />} />

                {/* Legacy redirect */}
                <Route path="/planner" element={<Navigate to="/" replace />} />
            </Routes>
        </BrowserRouter>
    );
}
