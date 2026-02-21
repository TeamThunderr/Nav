# TRAVAULT — Agent Map

## Overview

All intelligence lives in `server/agents/`. Each agent has exactly one responsibility and communicates only through its documented interface.

---

## riskAgent

**File:** `server/agents/riskAgent.js`

| | |
|---|---|
| **Input** | `activity: Activity`, `context: { weather?, traffic?, timeOfDay? }` |
| **Output** | `{ activityId, pDisruption: 0–1, factors: string[] }` |
| **Calls** | Nothing (pure function) |
| **Called by** | `itinerary.service` |

---

## resilienceAgent

**File:** `server/agents/resilienceAgent.js`

| | |
|---|---|
| **Input** | `itinerary: Itinerary`, `risks: RiskFactor[]` |
| **Output** | `{ score: 0–100, breakdown: ScoreComponent[] }` |
| **Calls** | `utils/scoring.js` |
| **Called by** | `itinerary.service` |

---

## reorderAgent

**File:** `server/agents/reorderAgent.js`

| | |
|---|---|
| **Input** | `itinerary: Itinerary`, `disruptedId: string`, `windowSize?: number` |
| **Output** | `{ proposedOrder: string[], windowIds: string[], reason: string }` |
| **Calls** | `utils/windowSelector.js`, `constraintAgent` |
| **Called by** | `reorder.controller` |

---

## constraintAgent

**File:** `server/agents/constraintAgent.js`

| | |
|---|---|
| **Input** | `proposedOrder: string[]`, `activities: Activity[]` |
| **Output** | `{ valid: boolean, violations: { constraintId, type, message }[] }` |
| **Calls** | `shared/constants/constraints.ts` |
| **Called by** | `reorderAgent` |

---

## Rules for All Agents

1. Agents are pure functions — same input always yields same output
2. No agent writes to the database (use `supabase.service.js`)
3. No agent imports another service (only other agents when documented above)
4. Each agent has a comment block at the top documenting its contract
