-- =============================================================
-- TRAVAULT — Supabase PostgreSQL Schema
-- Smart Itinerary Optimizer
-- ALL intelligence lives in Node.js backend. DB = storage only.
-- No triggers · No stored procedures · No ML logic in DB
-- =============================================================

-- =============================================================
-- 1. USERS
-- Extends Supabase auth.users. Stores profile & preferences.
-- =============================================================
CREATE TABLE users (
    id UUID PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    phone TEXT,
    preferred_lang TEXT DEFAULT 'en',
    avatar_url TEXT,
    is_demo_user BOOLEAN DEFAULT FALSE, -- pre-seeded for simulation mode
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================================
-- 2. CITIES
-- Master data for cities (India-ready). Seeded once, read-only.
-- =============================================================
CREATE TABLE cities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    name TEXT NOT NULL,
    state TEXT,
    country TEXT NOT NULL DEFAULT 'India',
    lat NUMERIC(9, 6) NOT NULL,
    lng NUMERIC(9, 6) NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    is_active BOOLEAN DEFAULT TRUE
);

-- =============================================================
-- 3. POINTS OF INTEREST (POIs)
-- Master catalogue of locations per city.
-- Risk levels seeded; actual P(disruption) computed in backend.
-- =============================================================
CREATE TABLE pois (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    city_id UUID NOT NULL REFERENCES cities (id),
    name TEXT NOT NULL,
    category TEXT NOT NULL, -- 'landmark' | 'restaurant' | 'hotel' | 'transport_hub'
    address TEXT,
    lat NUMERIC(9, 6),
    lng NUMERIC(9, 6),
    base_risk_level TEXT DEFAULT 'low', -- 'low' | 'medium' | 'high' — static hint for riskAgent
    avg_visit_min INTEGER DEFAULT 60, -- average visit duration in minutes
    opening_time TIME,
    closing_time TIME,
    is_active BOOLEAN DEFAULT TRUE,
    metadata JSONB DEFAULT '{}' -- extensible: ratings, tags, etc.
);

-- =============================================================
-- 4. TRIPS
-- Top-level container for a user's travel plan.
-- =============================================================
CREATE TABLE trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    city_id UUID REFERENCES cities (id),
    title TEXT NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    -- status: 'draft' | 'active' | 'completed' | 'cancelled' | 'simulation'
    resilience_score NUMERIC(5, 2), -- cached from last resilienceAgent run (0–100)
    is_simulation BOOLEAN DEFAULT FALSE,
    current_version INTEGER DEFAULT 1, -- tracks active trip_versions.version_number
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT valid_dates CHECK (end_date >= start_date),
    CONSTRAINT valid_resilience CHECK (
        resilience_score IS NULL
        OR (
            resilience_score >= 0
            AND resilience_score <= 100
        )
    )
);

-- =============================================================
-- 5. ACTIVITIES
-- The CURRENT itinerary state for a trip (mutable).
-- Each row = one activity in the plan. order_index defines sequence.
-- Historical snapshots live in trip_versions.
-- =============================================================
CREATE TABLE activities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    trip_id UUID NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    poi_id UUID REFERENCES pois (id),
    name TEXT NOT NULL,
    day_number INTEGER NOT NULL DEFAULT 1, -- which day of the trip (1-based)
    order_index INTEGER NOT NULL, -- position within the day
    start_time TIME NOT NULL,
    duration_min INTEGER NOT NULL DEFAULT 60,
    slack_min INTEGER NOT NULL DEFAULT 15, -- buffer after activity (for resilienceAgent)
    weight NUMERIC(3, 2) NOT NULL DEFAULT 0.5, -- importance weight 0–1 (for resilienceAgent)
    status TEXT NOT NULL DEFAULT 'planned',
    -- status: 'planned' | 'confirmed' | 'disrupted' | 'skipped' | 'completed'
    hard_constraint BOOLEAN DEFAULT FALSE, -- if TRUE, must not be moved (constraintAgent)
    constraint_ids TEXT [] DEFAULT '{}', -- references shared/constants/constraints.ts
    notes TEXT,
    metadata JSONB DEFAULT '{}',
    CONSTRAINT valid_weight CHECK (
        weight >= 0
        AND weight <= 1
    ),
    CONSTRAINT valid_duration CHECK (duration_min > 0),
    CONSTRAINT valid_slack CHECK (slack_min >= 0)
);

-- =============================================================
-- 6. TRIP VERSIONS
-- Immutable snapshot of activities at a point in time.
-- Written by Node.js backend on every accepted reorder.
-- Enables full audit trail and rollback support.
-- =============================================================
CREATE TABLE trip_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    trip_id UUID NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    snapshot JSONB NOT NULL, -- full activities array at time of save
    resilience_score NUMERIC(5, 2), -- score at the time of this version
    change_reason TEXT, -- 'initial' | 'reorder_accepted' | 'manual_edit'
    created_by UUID REFERENCES users (id),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT unique_trip_version UNIQUE (trip_id, version_number)
);

-- =============================================================
-- 7. RISK EVENTS
-- Records every disruption the riskAgent detects.
-- Explains WHY a reorder was triggered. Append-only log.
-- =============================================================
CREATE TABLE risk_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    trip_id UUID NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    activity_id UUID REFERENCES activities (id),
    event_type TEXT NOT NULL,
    -- event_type: 'weather' | 'traffic' | 'crowd' | 'transit_delay' | 'closure' | 'manual'
    severity TEXT NOT NULL DEFAULT 'medium',
    -- severity: 'low' | 'medium' | 'high' | 'critical'
    p_disruption NUMERIC(4, 3) NOT NULL, -- probability 0.000–1.000 (from riskAgent)
    description TEXT,
    source TEXT, -- 'openweather' | 'user_report' | 'simulation'
    raw_payload JSONB DEFAULT '{}', -- raw API response stored for debugging
    resolved BOOLEAN DEFAULT FALSE,
    detected_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================================
-- 8. FEEDBACK
-- Human-in-the-loop decisions: Accept or Reject a reorder proposal.
-- One row per decision. Append-only. Used for audit + future ML.
-- =============================================================
CREATE TABLE feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    trip_id UUID NOT NULL REFERENCES trips (id) ON DELETE CASCADE,
    risk_event_id UUID REFERENCES risk_events (id),
    user_id UUID REFERENCES users (id),
    action TEXT NOT NULL, -- 'accept' | 'reject'
    proposed_order JSONB NOT NULL, -- activity IDs in proposed sequence
    original_order JSONB NOT NULL, -- activity IDs in original sequence
    window_ids TEXT [] DEFAULT '{}', -- activity IDs that were in the reorder window
    resilience_before NUMERIC(5, 2),
    resilience_after NUMERIC(5, 2), -- NULL if rejected
    decided_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT valid_action CHECK (
        action IN ('accept', 'reject')
    )
);

-- =============================================================
-- 9. NOTIFICATIONS
-- Realtime push records. Supabase Realtime subscribes to this table.
-- Node.js backend inserts; frontend consumes via Realtime channel.
-- =============================================================
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid (),
    user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    trip_id UUID REFERENCES trips (id),
    type TEXT NOT NULL,
    -- type: 'risk_detected' | 'reorder_proposed' | 'reorder_result' | 'trip_updated' | 'simulation_event'
    title TEXT NOT NULL,
    body TEXT,
    payload JSONB DEFAULT '{}', -- structured data frontend needs to act on
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- =============================================================
-- 10. SYSTEM_STATE
-- Global key-value store for demo mode flags, simulation state,
-- and feature toggles. Never contains computed scores.
-- =============================================================
CREATE TABLE system_state (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    description TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed demo mode defaults
INSERT INTO
    system_state (key, value, description)
VALUES (
        'demo_mode',
        'false',
        'Enable/disable demo mode globally'
    ),
    (
        'simulation_active',
        'false',
        'Whether a simulation run is in progress'
    ),
    (
        'simulation_config',
        '{"scenario":"none","speed_multiplier":1}',
        'Active simulation scenario config'
    ),
    (
        'feature_flags',
        '{"reorder_enabled":true,"notifications":true}',
        'Runtime feature toggles'
    );

-- =============================================================
-- INDEXES (performance for common query patterns)
-- =============================================================
CREATE INDEX idx_activities_trip_day ON activities (
    trip_id,
    day_number,
    order_index
);

CREATE INDEX idx_risk_events_trip ON risk_events (trip_id, detected_at DESC);

CREATE INDEX idx_feedback_trip ON feedback (trip_id, decided_at DESC);

CREATE INDEX idx_notifications_user ON notifications (
    user_id,
    is_read,
    created_at DESC
);

CREATE INDEX idx_trip_versions_trip ON trip_versions (trip_id, version_number DESC);

CREATE INDEX idx_pois_city ON pois (city_id);

-- =============================================================
-- ROW LEVEL SECURITY (RLS) — Summary
-- Enable via Supabase Dashboard. Policies:
--   users        → SELECT/UPDATE own row (auth.uid() = id)
--   trips        → ALL own rows (user_id = auth.uid())
--   activities   → via trip ownership
--   trip_versions→ via trip ownership (read-only for users)
--   risk_events  → via trip ownership (read-only for users)
--   feedback     → INSERT own, SELECT own
--   notifications→ SELECT/UPDATE own (user_id = auth.uid())
--   cities/pois  → SELECT for all authenticated users
--   system_state → SELECT for all, INSERT/UPDATE via service role only
-- =============================================================

-- =============================================================
-- TRAVEL PROFILES
-- Device-ID based user preferences (no auth required).
-- Identifies users via a UUID stored in browser localStorage.
-- =============================================================

create table if not exists travel_profiles (
  device_id    uuid         primary key,
  full_name    text         not null,
  travel_style text         not null check (travel_style in ('budget', 'balanced', 'premium')),
  created_at   timestamptz  default now()
);

-- Allow anonymous (no-auth) reads and writes
alter table travel_profiles enable row level security;

create policy "Public upsert travel_profiles"
  on travel_profiles for all
  using (true)
  with check (true);
