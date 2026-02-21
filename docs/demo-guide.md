# TRAVAULT — Demo Guide

## Running in Demo / Simulation Mode

No real user data or Supabase credentials required.

### Start the Server

```bash
cd server
npm install
cp ../.env.example .env   # fill in SUPABASE vars or use stub
node index.js
```

### Get the Sample Itinerary

```bash
GET http://localhost:3001/api/simulation/sample
```

Returns a pre-built "Goa Weekend Trip" itinerary with 5 activities.

### Simulate a Disruption

```bash
POST http://localhost:3001/api/simulation/run
Content-Type: application/json

{
  "disruptedActivityId": "act-3"
}
```

Returns a reorder proposal for the local window around `act-3`.

### Accept or Reject via Frontend

1. Open the SimulationPage in the React frontend
2. Select an activity to disrupt
3. Click **"Simulate Disruption"**
4. Review the resilience score before/after
5. Click **Accept** or **Reject**

## What Judges Should Look For

| Feature | Where to see it |
|---|---|
| Resilience score (R) | Top of PlannerPage — updates live |
| Local window boundary | Highlighted activities in reorder modal |
| Hard constraint violation | Red badge — reorder is blocked |
| Soft constraint penalty | Yellow badge — score reduced |
| Accept/Reject log | Browser console → feedback events |
