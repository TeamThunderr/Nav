# TRAVAULT — Supabase Schema Reference

> Schema is applied via the [Supabase SQL Editor](https://app.supabase.com).
> Full SQL: [`schema.sql`](./schema.sql)
> No triggers · No stored procedures · All intelligence in `server/agents/`

---

## Table Overview

| Table | Purpose | Mutable? |
|---|---|---|
| `users` | User profiles, extends `auth.users` | ✅ |
| `cities` | City master data (India-ready, seeded) | Read-only |
| `pois` | Points of interest per city | Read-only |
| `trips` | Top-level trip container | ✅ |
| `activities` | Current itinerary state (active plan) | ✅ |
| `trip_versions` | Immutable snapshots on every accepted reorder | Append-only |
| `risk_events` | Disruption log from `riskAgent` | Append-only |
| `feedback` | Accept/Reject decisions (human-in-the-loop) | Append-only |
| `notifications` | Realtime push records (Supabase Realtime) | ✅ (is_read) |
| `system_state` | Demo mode flags, simulation config, feature toggles | ✅ |

---

## Key Design Decisions

### `activities` — Current State Only
Holds the **live, mutable** itinerary. When a reorder is accepted, `reorderAgent` updates `order_index` values here. Historical state is preserved in `trip_versions`.

### `trip_versions` — Immutable Audit Log
Every accepted reorder writes a new `trip_versions` row with a full `snapshot` JSONB of activities. Enables rollback, diff views, and judge demos.

### `risk_events` — Disruption Ledger
One row per disruption detected by `riskAgent`. Contains `p_disruption` (probability), `event_type`, and `raw_payload` from the data source (weather API, user report, simulation). Explains *why* a reorder was proposed.

### `feedback` — Human-in-the-Loop Audit
One row per Accept/Reject. Stores both `proposed_order` and `original_order` as JSONB. `resilience_before` and `resilience_after` written by `resilienceAgent` at decision time.

### `system_state` — Demo Mode Control
Key-value store. `demo_mode` key toggles simulation behaviour globally. `simulation_config` drives the `SimulationPage` scenario.

### `notifications` — Realtime Bridge
Backend inserts rows here; frontend subscribes via Supabase Realtime. `payload` JSONB carries structured data the frontend needs (e.g. the full reorder proposal to show in the Accept/Reject UI).

---

## Column Conventions

| Pattern | Meaning |
|---|---|
| `id UUID DEFAULT gen_random_uuid()` | All PKs are UUIDs |
| `created_at TIMESTAMPTZ DEFAULT NOW()` | All timestamps are timezone-aware |
| `JSONB DEFAULT '{}'` | Extensible fields without schema migration |
| `TEXT[]` | Array columns (e.g. `constraint_ids`, `window_ids`) |
| `NUMERIC(5,2)` for scores | Resilience scores stored with 2 decimal precision |
| `NUMERIC(4,3)` for probabilities | `p_disruption` stored as `0.000–1.000` |

---

## How to Apply

1. Open [Supabase SQL Editor](https://supabase.com/dashboard/project/zsitejgmrpoyylndepyq/sql)
2. Paste contents of `schema.sql`
3. Run — all tables, indexes, and seed data created in one shot
4. Enable RLS per table in **Authentication → Policies** per the policy summary in `schema.sql`
