import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import PlannerPage from './pages/PlannerPage';
import SimulationPage from './pages/SimulationPage';
import VoiceInput from './components/VoiceInput';

export default function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Navigate to="/planner" replace />} />
                <Route path="/planner" element={<PlannerPage />} />
                <Route path="/simulation" element={<SimulationPage />} />
                <Route path="/voice" element={<VoiceInput />} />
            </Routes>
        </BrowserRouter>
    );
}
