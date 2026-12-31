-- ==============================================================================
-- Migration: 20261109000001_initial_nest_schema.sql
-- Description: Core schema for Nest shared laundry management.
-- Tables: properties, profiles, property_members, machines, wash_sessions.
-- ==============================================================================

-- Enable UUID extension if not already enabled
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ------------------------------------------------------------------------------
-- 1. PROPERTIES
-- Represents a PG, hostel, or residential facility with laundry amenities.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE,
  location TEXT DEFAULT 'Ground Floor',
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_properties_slug ON public.properties(slug);

-- ------------------------------------------------------------------------------
-- 2. PROFILES
-- Extended user profile linked 1:1 to Supabase auth.users.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  room_number TEXT DEFAULT '',
  phone_number TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- ------------------------------------------------------------------------------
-- 3. PROPERTY_MEMBERS
-- Connects residents and owners/admins to specific properties with RBAC roles.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.property_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('resident', 'owner', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE(property_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_property_members_user ON public.property_members(user_id);
CREATE INDEX IF NOT EXISTS idx_property_members_property ON public.property_members(property_id);

-- ------------------------------------------------------------------------------
-- 4. MACHINES
-- Washing machines scoped strictly to individual properties.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.machines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  code TEXT NOT NULL,                         -- stable identifier like 'M1', 'M2', 'SUN-1'
  name TEXT NOT NULL,                         -- friendly name e.g. 'Machine 1'
  location TEXT NOT NULL DEFAULT 'Ground Floor',
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'occupied', 'out_of_service')),
  slot_id TEXT,                               -- visual hotspot slot identifier ('M1', 'M2', etc.)
  cycles JSONB NOT NULL DEFAULT '[
    {"name": "Quick Wash", "duration": 30, "icon": "flash"},
    {"name": "Delicate", "duration": 40, "icon": "flower"},
    {"name": "Normal", "duration": 55, "icon": "shirt"},
    {"name": "Heavy Duty", "duration": 75, "icon": "basket"}
  ]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  UNIQUE(property_id, code)
);

CREATE INDEX IF NOT EXISTS idx_machines_property_id ON public.machines(property_id);
CREATE INDEX IF NOT EXISTS idx_machines_status ON public.machines(status);

-- ------------------------------------------------------------------------------
-- 5. WASH_SESSIONS
-- Active and historical wash sessions created by residents.
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wash_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  stable_id TEXT UNIQUE NOT NULL,             -- deterministic key e.g. 'hist-<machine_id>-<timestamp>'
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  machine_id UUID NOT NULL REFERENCES public.machines(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  cycle_name TEXT NOT NULL,
  total_minutes INTEGER NOT NULL CHECK (total_minutes > 0),
  started_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  completed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_wash_sessions_user_id ON public.wash_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_wash_sessions_machine_id ON public.wash_sessions(machine_id);
CREATE INDEX IF NOT EXISTS idx_wash_sessions_property_status ON public.wash_sessions(property_id, status);
CREATE INDEX IF NOT EXISTS idx_wash_sessions_stable_id ON public.wash_sessions(stable_id);

-- Enforce at most ONE active session per machine at any given time
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_session_per_machine
  ON public.wash_sessions(machine_id)
  WHERE (status = 'active');

-- Enforce at most ONE active session per user at any given time
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_active_session_per_user
  ON public.wash_sessions(user_id)
  WHERE (status = 'active');

