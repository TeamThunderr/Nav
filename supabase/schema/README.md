# Supabase Schema

> Schema is managed via the Supabase Dashboard. No raw SQL is committed to this repository.

## Tables

### `itineraries`
Stores the top-level itinerary record per user.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `user_id` | uuid | FK → auth.users |
| `name` | text | Trip name |
| `date` | date | Trip date |
| `created_at` | timestamptz | |
| `updated_at` | timestamptz | |

### `activities`
Each row is one activity belonging to an itinerary.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `itinerary_id` | uuid | FK → itineraries |
| `name` | text | Activity name |
| `start_time` | time | HH:MM |
| `duration_min` | integer | Duration in minutes |
| `slack_minutes` | integer | Buffer after activity |
| `weight` | float4 | Importance 0–1 |
| `location` | text | Optional |
| `order_index` | integer | Current sort order |
| `constraints` | text[] | Constraint IDs |

### `feedback_events`
Audit log of every Accept/Reject decision.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `itinerary_id` | uuid | FK → itineraries |
| `action` | text | `accept` or `reject` |
| `proposed_order` | text[] | Activity IDs in proposed order |
| `created_at` | timestamptz | |

## RLS Policy (summary)
- Users can only read/write their own `itineraries` and `activities`
- `feedback_events` are write-only for users; read via service role only
