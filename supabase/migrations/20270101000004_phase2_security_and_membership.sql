-- ==============================================================================
-- Migration: 20270101000004_phase2_security_and_membership.sql
-- Description: Phase 2 hardening — fixes wash RPC auth bypasses, removes unsafe
-- direct session writes, aligns machine status, adds machine safety triggers,
-- updated_at triggers, profile bootstrap, invite codes, join-by-code RPC, and
-- owner/admin role protections.
--
-- Apply this migration after 20261109000002_rls_and_policies.sql in Supabase
-- SQL Editor (or via Supabase CLI).
-- ==============================================================================

-- ──────────────────────────────────────────────────────────────────────────────
-- 1. updated_at helpers + triggers
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_properties_updated_at ON public.properties;
CREATE TRIGGER trg_properties_updated_at
  BEFORE UPDATE ON public.properties
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_machines_updated_at ON public.machines;
CREATE TRIGGER trg_machines_updated_at
  BEFORE UPDATE ON public.machines
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_wash_sessions_updated_at ON public.wash_sessions;
CREATE TRIGGER trg_wash_sessions_updated_at
  BEFORE UPDATE ON public.wash_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ──────────────────────────────────────────────────────────────────────────────
-- 2. Align machine status vocabulary with the app ('maintenance')
-- ──────────────────────────────────────────────────────────────────────────────

ALTER TABLE public.machines DROP CONSTRAINT IF EXISTS machines_status_check;
UPDATE public.machines
  SET status = 'maintenance'
  WHERE status = 'out_of_service';
ALTER TABLE public.machines
  ADD CONSTRAINT machines_status_check
  CHECK (status IN ('available', 'occupied', 'maintenance'));

-- Enforce one physical hotspot slot per property.
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_machine_slot_per_property
  ON public.machines(property_id, slot_id)
  WHERE slot_id IS NOT NULL AND slot_id <> '';

-- Enforce that a wash session's machine belongs to the same property.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'machines_id_property_id_key'
      AND conrelid = 'public.machines'::regclass
  ) THEN
    ALTER TABLE public.machines
      ADD CONSTRAINT machines_id_property_id_key UNIQUE (id, property_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'wash_sessions_machine_property_fkey'
      AND conrelid = 'public.wash_sessions'::regclass
  ) THEN
    ALTER TABLE public.wash_sessions
      ADD CONSTRAINT wash_sessions_machine_property_fkey
      FOREIGN KEY (machine_id, property_id)
      REFERENCES public.machines(id, property_id)
      ON DELETE CASCADE;
  END IF;
END $$;

-- ──────────────────────────────────────────────────────────────────────────────
-- 3. Null-safe membership helpers + owner-only helper
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.is_member_of_property(target_property_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.property_members
      WHERE property_id = target_property_id
        AND user_id = auth.uid()
    );
$$;

CREATE OR REPLACE FUNCTION public.is_owner_or_admin(target_property_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.property_members
      WHERE property_id = target_property_id
        AND user_id = auth.uid()
        AND role IN ('owner', 'admin')
    );
$$;

CREATE OR REPLACE FUNCTION public.is_owner_of_property(target_property_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.property_members
      WHERE property_id = target_property_id
        AND user_id = auth.uid()
        AND role = 'owner'
    );
$$;

REVOKE ALL ON FUNCTION public.is_member_of_property(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_owner_or_admin(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.is_owner_of_property(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_member_of_property(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_owner_or_admin(UUID) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_owner_of_property(UUID) TO anon, authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 4. Auto-create profile on auth signup + backfill existing auth users
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

INSERT INTO public.profiles (id, email, full_name)
SELECT
  u.id,
  COALESCE(u.email, ''),
  COALESCE(u.raw_user_meta_data ->> 'full_name', '')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- ──────────────────────────────────────────────────────────────────────────────
-- 5. Machine mutation safety trigger (blocks removal / status change while active)
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.prevent_unsafe_machine_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF EXISTS (
      SELECT 1 FROM public.wash_sessions
      WHERE machine_id = OLD.id AND status = 'active'
    ) THEN
      RAISE EXCEPTION 'Cannot remove machine % while it has an active wash session.', OLD.code
        USING ERRCODE = '23503';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF EXISTS (
      SELECT 1 FROM public.wash_sessions
      WHERE machine_id = OLD.id AND status = 'active'
    ) THEN
      IF NEW.status IS DISTINCT FROM 'occupied'
         OR NEW.property_id IS DISTINCT FROM OLD.property_id
         OR NEW.code IS DISTINCT FROM OLD.code THEN
        RAISE EXCEPTION 'Cannot change status, property or code for machine % while it has an active wash session.', OLD.code
          USING ERRCODE = '23514';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_unsafe_machine_changes ON public.machines;
CREATE TRIGGER trg_prevent_unsafe_machine_changes
  BEFORE UPDATE OR DELETE ON public.machines
  FOR EACH ROW EXECUTE FUNCTION public.prevent_unsafe_machine_changes();

REVOKE ALL ON FUNCTION public.prevent_unsafe_machine_changes() FROM PUBLIC, anon, authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 6. Remove direct wash_session writes — all session changes go through RPCs
-- ──────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Residents can create their own wash sessions" ON public.wash_sessions;
DROP POLICY IF EXISTS "Residents can update their own active wash sessions" ON public.wash_sessions;

REVOKE INSERT, UPDATE, DELETE ON public.wash_sessions FROM anon, authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 7. Replace start_wash_session (validated inputs, explicit auth guard)
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.start_wash_session(
  p_property_id UUID,
  p_machine_id UUID,
  p_cycle_name TEXT,
  p_duration_minutes INTEGER,
  p_stable_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_machine RECORD;
  v_active_user_session RECORD;
  v_session_id UUID;
  v_started_at TIMESTAMPTZ := timezone('utc'::text, now());
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  IF p_property_id IS NULL OR p_machine_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Property and machine are required.');
  END IF;

  IF p_cycle_name IS NULL OR length(trim(p_cycle_name)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'A wash cycle is required.');
  END IF;

  IF p_duration_minutes IS NULL OR p_duration_minutes <= 0 OR p_duration_minutes > 600 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid wash duration.');
  END IF;

  IF p_stable_id IS NULL OR length(trim(p_stable_id)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'A stable session id is required.');
  END IF;

  IF NOT public.is_member_of_property(p_property_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'You are not a registered member of this property.');
  END IF;

  -- Lock and verify machine status + property scoping
  SELECT * INTO v_machine
  FROM public.machines
  WHERE id = p_machine_id AND property_id = p_property_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine not found.');
  END IF;

  IF v_machine.status <> 'available' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine is not available.');
  END IF;

  -- Guard against stale machine status with an existing active session record
  IF EXISTS (
    SELECT 1 FROM public.wash_sessions
    WHERE machine_id = p_machine_id AND status = 'active'
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine is not available.');
  END IF;

  -- Verify user has no unresolved active wash session
  SELECT * INTO v_active_user_session
  FROM public.wash_sessions
  WHERE user_id = v_uid AND status = 'active'
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'You already have an active wash session running. Please complete it before starting another machine.'
    );
  END IF;

  BEGIN
    INSERT INTO public.wash_sessions (
      stable_id,
      property_id,
      machine_id,
      user_id,
      cycle_name,
      total_minutes,
      started_at,
      status
    ) VALUES (
      trim(p_stable_id),
      p_property_id,
      p_machine_id,
      v_uid,
      trim(p_cycle_name),
      p_duration_minutes,
      v_started_at,
      'active'
    )
    RETURNING id INTO v_session_id;
  EXCEPTION WHEN unique_violation THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'A conflicting wash session already exists. Please refresh and try again.'
    );
  END;

  UPDATE public.machines
    SET status = 'occupied', updated_at = v_started_at
    WHERE id = p_machine_id;

  RETURN jsonb_build_object(
    'success', true,
    'session_id', v_session_id,
    'started_at', v_started_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.start_wash_session(UUID, UUID, TEXT, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_wash_session(UUID, UUID, TEXT, INTEGER, TEXT) TO authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 8. Fix complete_wash_session (NULL auth bypass) + preserve maintenance status
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.complete_wash_session(
  p_session_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_session RECORD;
  v_completed_at TIMESTAMPTZ := timezone('utc'::text, now());
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  SELECT * INTO v_session
  FROM public.wash_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session not found.');
  END IF;

  -- IS DISTINCT FROM is null-safe and blocks any other resident.
  IF v_session.user_id IS DISTINCT FROM v_uid THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: You cannot complete another resident''s wash.');
  END IF;

  IF v_session.status <> 'active' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session is already finished.');
  END IF;

  UPDATE public.wash_sessions
    SET status = 'completed',
        completed_at = v_completed_at,
        updated_at = v_completed_at
    WHERE id = p_session_id;

  -- Only release machines currently occupied; never overwrite maintenance.
  UPDATE public.machines
    SET status = 'available',
        updated_at = v_completed_at
    WHERE id = v_session.machine_id
      AND status = 'occupied';

  RETURN jsonb_build_object(
    'success', true,
    'completed_at', v_completed_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_wash_session(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_wash_session(UUID) TO authenticated;

-- Owner/admin override for stuck or abandoned sessions.
CREATE OR REPLACE FUNCTION public.owner_complete_wash_session(
  p_session_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_session RECORD;
  v_completed_at TIMESTAMPTZ := timezone('utc'::text, now());
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  SELECT * INTO v_session
  FROM public.wash_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session not found.');
  END IF;

  IF NOT public.is_owner_or_admin(v_session.property_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Owner or admin access required.');
  END IF;

  IF v_session.status <> 'active' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session is already finished.');
  END IF;

  UPDATE public.wash_sessions
    SET status = 'completed',
        completed_at = v_completed_at,
        updated_at = v_completed_at
    WHERE id = p_session_id;

  UPDATE public.machines
    SET status = 'available',
        updated_at = v_completed_at
    WHERE id = v_session.machine_id
      AND status = 'occupied';

  RETURN jsonb_build_object(
    'success', true,
    'completed_at', v_completed_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.owner_complete_wash_session(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.owner_complete_wash_session(UUID) TO authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 9. Membership protection: only actual owners manage property_members rows
-- ──────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "Owners can manage property memberships" ON public.property_members;
CREATE POLICY "Owners can manage property memberships"
  ON public.property_members
  FOR ALL
  USING (public.is_owner_of_property(property_id))
  WITH CHECK (public.is_owner_of_property(property_id));

-- ──────────────────────────────────────────────────────────────────────────────
-- 10. Invitation codes table + RLS
-- ──────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.invite_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE CHECK (code = upper(code) AND length(code) >= 4),
  role TEXT NOT NULL DEFAULT 'resident' CHECK (role IN ('resident', 'admin')),
  max_uses INTEGER CHECK (max_uses IS NULL OR max_uses > 0),
  uses_count INTEGER NOT NULL DEFAULT 0 CHECK (uses_count >= 0),
  expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE INDEX IF NOT EXISTS idx_invite_codes_property_id
  ON public.invite_codes(property_id);

ALTER TABLE public.invite_codes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.invite_codes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.invite_codes TO authenticated;

DROP POLICY IF EXISTS "Owners and admins can view invite codes" ON public.invite_codes;
CREATE POLICY "Owners and admins can view invite codes"
  ON public.invite_codes
  FOR SELECT
  USING (public.is_owner_or_admin(property_id));

DROP POLICY IF EXISTS "Owners and admins can create invite codes" ON public.invite_codes;
CREATE POLICY "Owners and admins can create invite codes"
  ON public.invite_codes
  FOR INSERT
  WITH CHECK (
    public.is_owner_or_admin(property_id)
    AND created_by = auth.uid()
  );

DROP POLICY IF EXISTS "Owners and admins can update invite codes" ON public.invite_codes;
CREATE POLICY "Owners and admins can update invite codes"
  ON public.invite_codes
  FOR UPDATE
  USING (public.is_owner_or_admin(property_id))
  WITH CHECK (public.is_owner_or_admin(property_id));

DROP POLICY IF EXISTS "Owners and admins can delete invite codes" ON public.invite_codes;
CREATE POLICY "Owners and admins can delete invite codes"
  ON public.invite_codes
  FOR DELETE
  USING (public.is_owner_or_admin(property_id));

-- ──────────────────────────────────────────────────────────────────────────────
-- 11. Bootstrap RPC: create first property + owner membership + 2 default machines
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.create_property_with_owner(
  p_name TEXT,
  p_location TEXT DEFAULT 'Ground Floor',
  p_slug TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_property_id UUID;
  v_slug TEXT;
  v_base_slug TEXT;
  v_counter INTEGER := 0;
  v_location TEXT := COALESCE(NULLIF(trim(COALESCE(p_location, '')), ''), 'Ground Floor');
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  IF p_name IS NULL OR length(trim(p_name)) < 2 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Property name must be at least 2 characters.');
  END IF;

  -- Make sure a profile row exists for the owner (also covers pre-trigger users).
  INSERT INTO public.profiles (id, email, full_name)
  SELECT
    u.id,
    COALESCE(u.email, ''),
    COALESCE(u.raw_user_meta_data ->> 'full_name', '')
  FROM auth.users u
  WHERE u.id = v_uid
  ON CONFLICT (id) DO NOTHING;

  v_base_slug := COALESCE(
    NULLIF(trim(COALESCE(p_slug, '')), ''),
    lower(regexp_replace(trim(p_name), '[^a-zA-Z0-9]+', '-', 'g'))
  );
  v_base_slug := trim(both '-' from v_base_slug);
  IF v_base_slug = '' THEN
    v_base_slug := 'property';
  END IF;

  v_slug := v_base_slug;
  WHILE EXISTS (SELECT 1 FROM public.properties WHERE slug = v_slug) LOOP
    v_counter := v_counter + 1;
    v_slug := v_base_slug || '-' || v_counter::text;
  END LOOP;

  INSERT INTO public.properties (name, slug, location)
  VALUES (trim(p_name), v_slug, v_location)
  RETURNING id INTO v_property_id;

  INSERT INTO public.property_members (property_id, user_id, role)
  VALUES (v_property_id, v_uid, 'owner');

  -- Default inventory: two washing machines.
  INSERT INTO public.machines (property_id, code, name, location, status, slot_id)
  VALUES
    (v_property_id, 'M1', 'Machine 1', v_location, 'available', 'M1'),
    (v_property_id, 'M2', 'Machine 2', v_location, 'available', 'M2');

  RETURN jsonb_build_object(
    'success', true,
    'property_id', v_property_id,
    'slug', v_slug,
    'role', 'owner'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_property_with_owner(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_property_with_owner(TEXT, TEXT, TEXT) TO authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 12. Owner/admin RPC: generate an invite code
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.create_invite_code(
  p_property_id UUID,
  p_role TEXT DEFAULT 'resident',
  p_expires_at TIMESTAMPTZ DEFAULT NULL,
  p_max_uses INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT;
  v_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  IF NOT public.is_owner_or_admin(p_property_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Owner or admin access required.');
  END IF;

  IF p_role IS NULL OR p_role NOT IN ('resident', 'admin') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invite role must be resident or admin.');
  END IF;

  IF p_max_uses IS NOT NULL AND p_max_uses <= 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'max_uses must be positive.');
  END IF;

  IF p_expires_at IS NOT NULL AND p_expires_at <= timezone('utc'::text, now()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Expiry must be in the future.');
  END IF;

  LOOP
    v_code := 'NEST-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    BEGIN
      INSERT INTO public.invite_codes (
        property_id, code, role, max_uses, expires_at, created_by
      ) VALUES (
        p_property_id, v_code, p_role, p_max_uses, p_expires_at, v_uid
      )
      RETURNING id INTO v_id;
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      -- Extremely unlikely collision; retry with a fresh code.
    END;
  END LOOP;

  RETURN jsonb_build_object(
    'success', true,
    'invite_id', v_id,
    'code', v_code,
    'role', p_role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_invite_code(UUID, TEXT, TIMESTAMPTZ, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_invite_code(UUID, TEXT, TIMESTAMPTZ, INTEGER) TO authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 13. Resident RPC: join a property using an invite code
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.join_property_by_code(
  p_code TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT := upper(trim(COALESCE(p_code, '')));
  v_invite RECORD;
  v_property RECORD;
  v_existing public.property_members%ROWTYPE;
  v_now TIMESTAMPTZ := timezone('utc'::text, now());
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  IF length(v_code) < 4 THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired invitation code.');
  END IF;

  -- Ensure profile exists before creating membership FK reference.
  INSERT INTO public.profiles (id, email, full_name)
  SELECT
    u.id,
    COALESCE(u.email, ''),
    COALESCE(u.raw_user_meta_data ->> 'full_name', '')
  FROM auth.users u
  WHERE u.id = v_uid
  ON CONFLICT (id) DO NOTHING;

  SELECT * INTO v_invite
  FROM public.invite_codes
  WHERE code = v_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired invitation code.');
  END IF;

  SELECT * INTO v_property
  FROM public.properties
  WHERE id = v_invite.property_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired invitation code.');
  END IF;

  -- Idempotent re-join: existing members succeed even if the invite is now used up.
  SELECT * INTO v_existing
  FROM public.property_members
  WHERE property_id = v_invite.property_id
    AND user_id = v_uid;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_member', true,
      'property_id', v_property.id,
      'property_name', v_property.name,
      'role', v_existing.role
    );
  END IF;

  IF v_invite.revoked_at IS NOT NULL
     OR (v_invite.expires_at IS NOT NULL AND v_invite.expires_at <= v_now)
     OR (v_invite.max_uses IS NOT NULL AND v_invite.uses_count >= v_invite.max_uses) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invalid or expired invitation code.');
  END IF;

  INSERT INTO public.property_members (property_id, user_id, role)
  VALUES (v_invite.property_id, v_uid, v_invite.role);

  UPDATE public.invite_codes
    SET uses_count = uses_count + 1
    WHERE id = v_invite.id;

  RETURN jsonb_build_object(
    'success', true,
    'already_member', false,
    'property_id', v_property.id,
    'property_name', v_property.name,
    'role', v_invite.role
  );
END;
$$;

REVOKE ALL ON FUNCTION public.join_property_by_code(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_property_by_code(TEXT) TO authenticated;
