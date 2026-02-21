# TRAVAULT — Smart Itinerary Optimizer

> Risk-aware, resilience-optimized travel planning with human-in-the-loop reordering.

## Tech Stack
- **Frontend:** React (Vite + TypeScript)
- **Backend:** Node.js + Express
- **Database:** Supabase (Postgres + Realtime)
- **Pattern:** Agent-based, no monolithic logic

## Quick Start

```bash
# Install dependencies
cd server && npm install
cd ../client && npm install

# Copy env and configure
cp .env.example .env

# Run backend
cd server && npm run dev

# Run frontend
cd client && npm run dev
```

## Core Concepts
| Concept | Location |
|---|---|
| Risk calculation | `server/agents/riskAgent.js` |
| Resilience scoring | `server/agents/resilienceAgent.js` |
| Local reordering | `server/agents/reorderAgent.js` |
| Constraint validation | `server/agents/constraintAgent.js` |

## Docs
- [Architecture](docs/architecture.md)
- [Resilience Score](docs/resilience-score.md)
- [Agent Map](docs/agent-map.md)
- [Demo Guide](docs/demo-guide.md)
