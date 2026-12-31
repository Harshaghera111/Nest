-- ==============================================================================
-- Seed: 20261109000003_seed_green_nest.sql
-- Description: Seed data for Green Nest PG with 2 default washing machines.
-- NOTE: Do not apply automatically. Execute via Supabase SQL Editor when ready.
-- ==============================================================================

-- 1. Insert Green Nest PG property
INSERT INTO public.properties (id, name, slug, location)
VALUES (
  'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
  'Green Nest PG',
  'green-nest-pg',
  'Ground Floor'
)
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name, location = EXCLUDED.location;

-- 2. Insert Default Machine 1
INSERT INTO public.machines (
  id,
  property_id,
  code,
  name,
  location,
  status,
  slot_id,
  cycles
)
VALUES (
  'b2c3d4e5-f6a7-8b9c-0d1e-2f3a4b5c6d7e',
  'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
  'M1',
  'Machine 1',
  'Ground Floor',
  'available',
  'M1',
  '[
    {"name": "Quick Wash", "duration": 30, "icon": "flash"},
    {"name": "Delicate", "duration": 40, "icon": "flower"},
    {"name": "Normal", "duration": 55, "icon": "shirt"},
    {"name": "Heavy Duty", "duration": 75, "icon": "basket"}
  ]'::jsonb
)
ON CONFLICT (property_id, code) DO UPDATE
SET name = EXCLUDED.name, slot_id = EXCLUDED.slot_id, cycles = EXCLUDED.cycles;

-- 3. Insert Default Machine 2
INSERT INTO public.machines (
  id,
  property_id,
  code,
  name,
  location,
  status,
  slot_id,
  cycles
)
VALUES (
  'c3d4e5f6-a7b8-9c0d-1e2f-3a4b5c6d7e8f',
  'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
  'M2',
  'Machine 2',
  'Ground Floor',
  'available',
  'M2',
  '[
    {"name": "Quick Wash", "duration": 30, "icon": "flash"},
    {"name": "Delicate", "duration": 40, "icon": "flower"},
    {"name": "Normal", "duration": 55, "icon": "shirt"},
    {"name": "Heavy Duty", "duration": 75, "icon": "basket"}
  ]'::jsonb
)
ON CONFLICT (property_id, code) DO UPDATE
SET name = EXCLUDED.name, slot_id = EXCLUDED.slot_id, cycles = EXCLUDED.cycles;

