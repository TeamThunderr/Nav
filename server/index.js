require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });


const express = require('express');
const cors = require('cors');

const itineraryRoutes = require('./routes/itinerary.routes');
const reorderRoutes = require('./routes/reorder.routes');
const simulationRoutes = require('./routes/simulation.routes');
const intentRoutes = require('./routes/intent.routes');
const tripRoutes = require('./routes/trip.routes');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', service: 'TRAVAULT API', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/itinerary', itineraryRoutes);
app.use('/api/reorder', reorderRoutes);
app.use('/api/simulation', simulationRoutes);
app.use('/api/trip', tripRoutes);
app.use('/api/intent', intentRoutes);

// 404 handler
app.use((req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

// Error handler
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
    console.log(`TRAVAULT API running on port ${PORT}`);
});

module.exports = app;
