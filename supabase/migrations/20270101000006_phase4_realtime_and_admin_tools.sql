-- ==============================================================================
-- Migration: 20270101000006_phase4_realtime_and_admin_tools.sql
-- Description: Phase 4 — real-time property sync + owner/admin management RPCs.
--
-- 1. Enables Supabase Realtime for property-scoped machines, wash sessions,
--    memberships, and invite codes (with REPLICA IDENTITY FULL so DELETE
--    payloads include property_id for filters and client state updates).
-- 2. Adds owner/admin RPCs:
--      * revoke_invite_code
--      * list_property_members
--      * update_property_member_role (owner only)
--      * remove_property_member (owner/admin, active-session guarded)
--
-- Apply this migration after 20270101000005_phase3_server_data_and_machine_rpcs.sql
-- in Supabase SQL Editor (or via Supabase CLI).
-- ==============================================================================

-- ──────────────────────────────────────────────────────────────────────────────
-- 1. Realtime publication + replica identity
-- ──────────────────────────────────────────────────────────────────────────────

DO $$
DECLARE
  v_table TEXT;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    EXECUTE 'CREATE PUBLICATION supabase_realtime';
  END IF;

  FOREACH v_table IN ARRAY ARRAY[
    'machines',
    'wash_sessions',
    'property_members',
    'invite_codes'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = v_table
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
    END IF;
  END LOOP;
END $$;

ALTER TABLE public.machines REPLICA IDENTITY FULL;
ALTER TABLE public.wash_sessions REPLICA IDENTITY FULL;
ALTER TABLE public.property_members REPLICA IDENTITY FULL;
ALTER TABLE public.invite_codes REPLICA IDENTITY FULL;

-- ──────────────────────────────────────────────────────────────────────────────
-- 2. revoke_invite_code — owner/admin only, idempotent
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.revoke_invite_code(
  p_invite_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_invite public.invite_codes%ROWTYPE;
  v_now TIMESTAMPTZ := timezone('utc'::text, now());
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  IF p_invite_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invite code is required.');
  END IF;

  SELECT * INTO v_invite
  FROM public.invite_codes
  WHERE id = p_invite_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Invite code not found.');
  END IF;

  IF NOT public.is_owner_or_admin(v_invite.property_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Owner or admin access required.');
  END IF;

  IF v_invite.revoked_at IS NOT NULL THEN
    RETURN jsonb_build_object(
      'success', true,
      'already_revoked', true,
      'revoked_at', v_invite.revoked_at
    );
  END IF;

  UPDATE public.invite_codes
  SET revoked_at = v_now
  WHERE id = p_invite_id
  RETURNING * INTO v_invite;

  RETURN jsonb_build_object(
    'success', true,
    'already_revoked', false,
    'revoked_at', v_invite.revoked_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_invite_code(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_invite_code(UUID) TO authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 3. list_property_members — owner/admin only, safe profile projection
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.list_property_members(
  p_property_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_members JSONB;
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

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'user_id', pm.user_id,
        'full_name', COALESCE(pr.full_name, ''),
        'email', COALESCE(pr.email, ''),
        'room_number', COALESCE(pr.room_number, ''),
        'role', pm.role,
        'joined_at', pm.created_at,
        'is_self', pm.user_id = v_uid,
        'has_active_session', EXISTS (
          SELECT 1
          FROM public.wash_sessions ws
          WHERE ws.property_id = p_property_id
            AND ws.user_id = pm.user_id
            AND ws.status = 'active'
        )
      )
      ORDER BY
        CASE pm.role
          WHEN 'owner' THEN 0
          WHEN 'admin' THEN 1
          ELSE 2
        END,
        pm.created_at
    ),
    '[]'::jsonb
  )
  INTO v_members
  FROM public.property_members pm
  LEFT JOIN public.profiles pr ON pr.id = pm.user_id
  WHERE pm.property_id = p_property_id;

  RETURN jsonb_build_object('success', true, 'members', v_members);
END;
$$;

REVOKE ALL ON FUNCTION public.list_property_members(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_property_members(UUID) TO authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 4. update_property_member_role — owner only, resident <-> admin
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.update_property_member_role(
  p_property_id UUID,
  p_user_id UUID,
  p_role TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role TEXT := lower(trim(COALESCE(p_role, '')));
  v_member public.property_members%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  IF p_property_id IS NULL OR p_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Property and member are required.');
  END IF;

  IF NOT public.is_owner_of_property(p_property_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Property owner access required.');
  END IF;

  IF v_role NOT IN ('resident', 'admin') THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Role can only be changed between resident and admin.'
    );
  END IF;

  SELECT * INTO v_member
  FROM public.property_members
  WHERE property_id = p_property_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Member not found in this property.');
  END IF;

  IF v_member.role = 'owner' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'The property owner role cannot be changed.'
    );
  END IF;

  IF v_member.role = v_role THEN
    RETURN jsonb_build_object('success', true, 'role', v_role, 'unchanged', true);
  END IF;

  UPDATE public.property_members
  SET role = v_role
  WHERE id = v_member.id;

  RETURN jsonb_build_object('success', true, 'role', v_role, 'unchanged', false);
END;
$$;

REVOKE ALL ON FUNCTION public.update_property_member_role(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_property_member_role(UUID, UUID, TEXT) TO authenticated;

-- ──────────────────────────────────────────────────────────────────────────────
-- 5. remove_property_member — owner/admin, active-session guarded
-- ──────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.remove_property_member(
  p_property_id UUID,
  p_user_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_caller_role TEXT;
  v_member public.property_members%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Authentication required.');
  END IF;

  IF p_property_id IS NULL OR p_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Property and member are required.');
  END IF;

  SELECT role INTO v_caller_role
  FROM public.property_members
  WHERE property_id = p_property_id
    AND user_id = v_uid;

  IF v_caller_role IS NULL OR v_caller_role NOT IN ('owner', 'admin') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: Owner or admin access required.');
  END IF;

  SELECT * INTO v_member
  FROM public.property_members
  WHERE property_id = p_property_id
    AND user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Member not found in this property.');
  END IF;

  IF v_member.user_id = v_uid THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'You cannot remove your own membership from the owner tools.'
    );
  END IF;

  IF v_member.role = 'owner' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'The property owner cannot be removed.'
    );
  END IF;

  IF v_caller_role = 'admin' AND v_member.role <> 'resident' THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Admins can only remove residents from the property.'
    );
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.wash_sessions
    WHERE property_id = p_property_id
      AND user_id = p_user_id
      AND status = 'active'
  ) THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'Cannot remove a member while they have an active wash session in this property. Complete the wash first.'
    );
  END IF;

  DELETE FROM public.property_members
  WHERE id = v_member.id;

  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.remove_property_member(UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.remove_property_member(UUID, UUID) TO authenticated;
