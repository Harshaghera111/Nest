-- ==============================================================================
-- Migration: 20270101000005_phase3_server_data_and_machine_rpcs.sql
-- Description: Phase 3 — server-backed machine inventory mutations.
--
-- Adds owner/admin-only RPCs for creating, updating, and deleting machines:
--   * create_machine  -> adds a machine with a stable per-property code
--   * update_machine  -> edits details with active-session status protection
--   * remove_machine  -> removes a machine only when no wash is active
--
-- Existing RLS policies already allow property members to read machines and
-- wash sessions in their property, and the Phase 2 trigger
-- prevent_unsafe_machine_changes remains as the final database safety net.
--
-- Apply this migration after 20270101000004_phase2_security_and_membership.sql
-- in Supabase SQL Editor (or via Supabase CLI).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. create_machine — owner/admin only, stable code generation
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.create_machine(
  p_property_id UUID,
  p_name TEXT,
  p_location TEXT,
  p_slot_id TEXT DEFAULT NULL,
  p_status TEXT DEFAULT 'available'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_name TEXT := trim(COALESCE(p_name, ''));
  v_location TEXT := trim(COALESCE(p_location, ''));
  v_slot TEXT := NULLIF(trim(COALESCE(p_slot_id, '')), '');
  v_status TEXT := COALESCE(NULLIF(trim(COALESCE(p_status, '')), ''), 'available');
  v_code TEXT;
  v_next_number INTEGER;
  v_counter INTEGER := 0;
  v_machine public.machines%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  IF p_property_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Property is required.');
  END IF;

  IF NOT public.is_owner_or_admin(p_property_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Owner or admin access required.');
  END IF;

  IF length(v_name) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine display name is required.');
  END IF;

  IF length(v_name) > 80 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine display name must be 80 characters or fewer.');
  END IF;

  IF length(v_location) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Floor / room location is required.');
  END IF;

  IF length(v_location) > 120 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Location must be 120 characters or fewer.');
  END IF;

  -- Occupied is derived from an active wash session, never set manually.
  IF v_status NOT IN ('available', 'maintenance') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'New machines can only be added as Available or Out of Service.'
    );
  END IF;

  IF v_slot IS NOT NULL AND v_slot NOT IN ('M1', 'M2', 'M3', 'M4', 'M5', 'M6') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid room illustration slot.');
  END IF;

  -- Serialize inventory changes per property so code generation and duplicate
  -- checks stay deterministic under concurrent owner/admin requests.
  PERFORM 1 FROM public.properties WHERE id = p_property_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Property not found.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.machines
    WHERE property_id = p_property_id
      AND lower(name) = lower(v_name)
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('A machine named "%s" already exists in this property. Please use a unique name.', v_name)
    );
  END IF;

  IF v_slot IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.machines
    WHERE property_id = p_property_id
      AND slot_id = v_slot
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Slot %s is already assigned to another machine in this property.', v_slot)
    );
  END IF;

  -- Stable per-property machine code: M1, M2, M3, ...
  SELECT COALESCE(
    MAX(CASE WHEN code ~ '^M[0-9]+$' THEN substring(code from 2)::integer ELSE 0 END),
    0
  )
  INTO v_next_number
  FROM public.machines
  WHERE property_id = p_property_id;

  LOOP
    v_counter := v_counter + 1;
    v_code := 'M' || (v_next_number + v_counter)::text;
    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.machines
      WHERE property_id = p_property_id AND code = v_code
    );
  END LOOP;

  INSERT INTO public.machines (
    property_id, code, name, location, status, slot_id
  ) VALUES (
    p_property_id, v_code, v_name, v_location, v_status, v_slot
  )
  RETURNING * INTO v_machine;

  RETURN jsonb_build_object(
    'success', true,
    'machine', to_jsonb(v_machine)
  );
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'A machine with this code or room slot already exists. Please refresh and try again.'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.create_machine(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_machine(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 2. update_machine — owner/admin only, preserves active-session safety
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.update_machine(
  p_machine_id UUID,
  p_name TEXT,
  p_location TEXT,
  p_slot_id TEXT DEFAULT NULL,
  p_status TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_machine public.machines%ROWTYPE;
  v_name TEXT := trim(COALESCE(p_name, ''));
  v_location TEXT := trim(COALESCE(p_location, ''));
  v_slot TEXT := NULLIF(trim(COALESCE(p_slot_id, '')), '');
  v_status TEXT;
  v_active BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  IF p_machine_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine is required.');
  END IF;

  SELECT * INTO v_machine
  FROM public.machines
  WHERE id = p_machine_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine not found.');
  END IF;

  IF NOT public.is_owner_or_admin(v_machine.property_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Owner or admin access required.');
  END IF;

  -- Serialize inventory edits per property so duplicate name/slot checks stay
  -- deterministic when two owner/admin updates run concurrently.
  PERFORM 1 FROM public.properties WHERE id = v_machine.property_id FOR UPDATE;

  v_status := COALESCE(NULLIF(trim(COALESCE(p_status, '')), ''), v_machine.status);

  IF length(v_name) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine display name is required.');
  END IF;

  IF length(v_name) > 80 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine display name must be 80 characters or fewer.');
  END IF;

  IF length(v_location) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Floor / room location is required.');
  END IF;

  IF length(v_location) > 120 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Location must be 120 characters or fewer.');
  END IF;

  IF v_status NOT IN ('available', 'occupied', 'maintenance') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid machine status.');
  END IF;

  IF v_slot IS NOT NULL AND v_slot NOT IN ('M1', 'M2', 'M3', 'M4', 'M5', 'M6') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid room illustration slot.');
  END IF;

  v_active := EXISTS (
    SELECT 1 FROM public.wash_sessions
    WHERE machine_id = p_machine_id AND status = 'active'
  );

  IF v_active AND v_status <> 'occupied' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Cannot change status while an active wash session is running on this machine.'
    );
  END IF;

  IF NOT v_active AND v_status = 'occupied' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'In use status is managed automatically by active wash sessions. Choose Available or Out of Service.'
    );
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.machines
    WHERE property_id = v_machine.property_id
      AND id <> p_machine_id
      AND lower(name) = lower(v_name)
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Another machine named "%s" already exists in this property.', v_name)
    );
  END IF;

  IF v_slot IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.machines
    WHERE property_id = v_machine.property_id
      AND id <> p_machine_id
      AND slot_id = v_slot
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format('Slot %s is already assigned to another machine in this property.', v_slot)
    );
  END IF;

  UPDATE public.machines
  SET name = v_name,
      location = v_location,
      slot_id = v_slot,
      status = v_status
  WHERE id = p_machine_id
  RETURNING * INTO v_machine;

  RETURN jsonb_build_object(
    'success', true,
    'machine', to_jsonb(v_machine)
  );
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Another machine already uses that room slot. Please refresh and try again.'
    );
  WHEN check_violation OR raise_exception THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', SQLERRM
    );
END;
$$;

REVOKE ALL ON FUNCTION public.update_machine(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_machine(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. remove_machine — owner/admin only, blocked during active sessions
-- Existing wash_sessions FK uses ON DELETE CASCADE, so removing a machine also
-- removes its completed history rows; the client warns before removal.
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.remove_machine(
  p_machine_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_machine public.machines%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  IF p_machine_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine is required.');
  END IF;

  SELECT * INTO v_machine
  FROM public.machines
  WHERE id = p_machine_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine not found.');
  END IF;

  IF NOT public.is_owner_or_admin(v_machine.property_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Owner or admin access required.');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.wash_sessions
    WHERE machine_id = p_machine_id AND status = 'active'
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', format(
        'Cannot remove "%s": it has an active wash session in progress. Complete or resolve the session first.',
        v_machine.name
      )
    );
  END IF;

  DELETE FROM public.machines WHERE id = p_machine_id;

  RETURN jsonb_build_object('success', true);
EXCEPTION
  WHEN foreign_key_violation THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Cannot remove this machine while it is referenced by active laundry data.'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.remove_machine(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_machine(UUID) TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. Helpful index for server-backed session/history reads
-- ------------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_wash_sessions_property_completed_at
  ON public.wash_sessions(property_id, completed_at DESC)
  WHERE status = 'completed';
