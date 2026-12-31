-- ==============================================================================
-- Migration: 20261109000002_rls_and_policies.sql
-- Description: Row Level Security (RLS), access policies, and atomic procedures.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. ENABLE ROW LEVEL SECURITY
-- ------------------------------------------------------------------------------
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;  
ALTER TABLE public.property_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.machines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wash_sessions ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------------------------
-- 2. HELPER FUNCTIONS FOR SECURITY CONTEXT
-- ------------------------------------------------------------------------------

-- Check if authenticated user belongs to a property
CREATE OR REPLACE FUNCTION public.is_member_of_property(target_property_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.property_members
    WHERE property_id = target_property_id
      AND user_id = auth.uid()
  );
$$;

-- Check if authenticated user is owner/admin of a property
CREATE OR REPLACE FUNCTION public.is_owner_or_admin(target_property_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.property_members
    WHERE property_id = target_property_id
      AND user_id = auth.uid()
      AND role IN ('owner', 'admin')
  );
$$;

-- ------------------------------------------------------------------------------
-- 3. PROFILES POLICIES
-- Residents can only view and edit their own private profile.
-- ------------------------------------------------------------------------------
CREATE POLICY "Users can view own profile"
  ON public.profiles
  FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles
  FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

CREATE POLICY "Users can insert own profile"
  ON public.profiles
  FOR INSERT
  WITH CHECK (auth.uid() = id);

-- ------------------------------------------------------------------------------
-- 4. PROPERTIES POLICIES
-- Users can view properties where they are registered members.
-- Owners can create and update property details.
-- ------------------------------------------------------------------------------
CREATE POLICY "Members can view their property"
  ON public.properties
  FOR SELECT
  USING (public.is_member_of_property(id));

CREATE POLICY "Owners can update their property"
  ON public.properties
  FOR UPDATE
  USING (public.is_owner_or_admin(id))
  WITH CHECK (public.is_owner_or_admin(id));

-- ------------------------------------------------------------------------------
-- 5. PROPERTY_MEMBERS POLICIES
-- Members can view their own membership rows or other members in their property.
-- ------------------------------------------------------------------------------
CREATE POLICY "Members can view membership in their properties"
  ON public.property_members
  FOR SELECT
  USING (
    user_id = auth.uid()
    OR public.is_member_of_property(property_id)
  );

CREATE POLICY "Owners can manage property memberships"
  ON public.property_members
  FOR ALL
  USING (public.is_owner_or_admin(property_id))
  WITH CHECK (public.is_owner_or_admin(property_id));

-- ------------------------------------------------------------------------------
-- 6. MACHINES POLICIES
-- Residents can view machines in their assigned property.
-- Residents cannot add, edit, or delete machine inventory (Owner/Admin only).
-- ------------------------------------------------------------------------------
CREATE POLICY "Members can view machines in their property"
  ON public.machines
  FOR SELECT
  USING (public.is_member_of_property(property_id));

CREATE POLICY "Owners can insert machines"
  ON public.machines
  FOR INSERT
  WITH CHECK (public.is_owner_or_admin(property_id));

CREATE POLICY "Owners can update machines"
  ON public.machines
  FOR UPDATE
  USING (public.is_owner_or_admin(property_id))
  WITH CHECK (public.is_owner_or_admin(property_id));

CREATE POLICY "Owners can delete machines"
  ON public.machines
  FOR DELETE
  USING (public.is_owner_or_admin(property_id));

-- ------------------------------------------------------------------------------
-- 7. WASH_SESSIONS POLICIES
-- Residents can view all active and historical sessions within their property.
-- Residents can only create and update their OWN sessions.
-- Residents cannot complete or cancel another resident's session.
-- ------------------------------------------------------------------------------
CREATE POLICY "Members can view wash sessions in their property"
  ON public.wash_sessions
  FOR SELECT
  USING (public.is_member_of_property(property_id));

CREATE POLICY "Residents can create their own wash sessions"
  ON public.wash_sessions
  FOR INSERT
  WITH CHECK (
    auth.uid() = user_id
    AND public.is_member_of_property(property_id)
  );

CREATE POLICY "Residents can update their own active wash sessions"
  ON public.wash_sessions
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- ------------------------------------------------------------------------------
-- 8. ATOMIC DATABASE RPCs (Race Condition Protection)
-- Prevents two residents from reserving the same machine simultaneously.
-- ------------------------------------------------------------------------------

-- Start a wash session atomically with row-level locks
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
  v_machine RECORD;
  v_active_user_session RECORD;
  v_session_id UUID;
  v_started_at TIMESTAMPTZ := timezone('utc'::text, now());
BEGIN
  -- Verify caller membership
  IF NOT public.is_member_of_property(p_property_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'You are not a registered member of this property.');
  END IF;

  -- Lock and verify machine status
  SELECT * INTO v_machine
  FROM public.machines
  WHERE id = p_machine_id AND property_id = p_property_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine not found.');
  END IF;

  IF v_machine.status != 'available' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Machine is not available.');
  END IF;

  -- Verify user has no unresolved active wash session
  SELECT * INTO v_active_user_session
  FROM public.wash_sessions
  WHERE user_id = auth.uid() AND status = 'active'
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'success', false,
      'error', 'You already have an active wash session running. Please complete it before starting another machine.'
    );
  END IF;

  -- Create the session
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
    p_stable_id,
    p_property_id,
    p_machine_id,
    auth.uid(),
    p_cycle_name,
    p_duration_minutes,
    v_started_at,
    'active'
  )
  RETURNING id INTO v_session_id;

  -- Update machine status to occupied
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

-- Complete an active wash session atomically
CREATE OR REPLACE FUNCTION public.complete_wash_session(
  p_session_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session RECORD;
  v_completed_at TIMESTAMPTZ := timezone('utc'::text, now());
BEGIN
  -- Lock the session row
  SELECT * INTO v_session
  FROM public.wash_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session not found.');
  END IF;

  -- Ensure only session owner can complete it
  IF v_session.user_id != auth.uid() THEN
    RETURN jsonb_build_object('success', false, 'error', 'Unauthorized: You cannot complete another resident''s wash.');
  END IF;

  IF v_session.status != 'active' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Session is already finished.');
  END IF;

  -- Mark session completed
  UPDATE public.wash_sessions
  SET status = 'completed',
      completed_at = v_completed_at,
      updated_at = v_completed_at
  WHERE id = p_session_id;

  -- Release the machine back to available
  UPDATE public.machines
  SET status = 'available',
      updated_at = v_completed_at
  WHERE id = v_session.machine_id;

  RETURN jsonb_build_object(
    'success', true,
    'completed_at', v_completed_at
  );
END;
$$;

