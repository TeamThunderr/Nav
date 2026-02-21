# TRAVAULT — System Architecture

## Overview

TRAVAULT is a Smart Itinerary Optimizer that uses risk-aware, constraint-based local reordering to maximize travel resilience.

```
 ┌─────────────────────────────────────┐
 │           React Frontend            │
 │  PlannerPage │ SimulationPage       │
 │  Accept / Reject UI                 │
 └──────────────┬──────────────────────┘
                │ HTTP / Supabase Realtime
 ┌──────────────▼──────────────────────┐
 │         Node.js Backend             │
 │                                     │
 │  itinerary.service (orchestrator)   │
 │    │                                │
 │    ├── riskAgent       (P_disruption)│
 │    ├── resilienceAgent (R score)    │
 │    ├── reorderAgent    (window)     │
 │    └── constraintAgent (validate)   │
 │                                     │
 │  feedback.service (accept/reject)   │
 └──────────────┬──────────────────────┘
                │ Supabase SDK (service role)
 ┌──────────────▼──────────────────────┐
 │       Supabase (Postgres)           │
 │  itineraries │ activities │ feedback│
 └─────────────────────────────────────┘
```

## Data Flow — Disruption Detected

1. Frontend detects or user reports a disruption
2. POST `/api/reorder/suggest` → `reorderAgent` builds local window
3. `constraintAgent` validates proposed order
4. `resilienceAgent` scores the proposal
5. Proposal sent to frontend via Supabase Realtime
6. User clicks **Accept** or **Reject**
7. `feedback.service` commits or discards

## Key Design Decisions

| Decision | Rationale |
|---|---|
| Local reorder window only | Prevents cascading changes; reduces cognitive load |
| Intelligence in Node.js agents | Testable, portable, not locked into DB |
| Supabase Realtime for push | No polling; instant feedback to frontend |
| Simulation mode | Judges can see system work without real data |
