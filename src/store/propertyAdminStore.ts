/**
 * src/store/propertyAdminStore.ts
 * Owner/admin tools backed by Supabase.
 *
 * Source of truth:
 * - public.invite_codes (RLS: owner/admin select/update)
 * - public.property_members + public.profiles via SECURITY DEFINER RPCs
 * - public.wash_sessions (RLS: property members can read active sessions)
 *
 * Phase 4 RPCs live in migration 20270101000006_phase4_realtime_and_admin_tools.sql.
 */

import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { PropertyRole } from '@/store/propertyStore';

export type PropertyInvite = {
  id: string;
  code: string;
  role: 'resident' | 'admin';
  maxUses: number | null;
  usesCount: number;
  expiresAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

export type PropertyMemberInfo = {
  userId: string;
  fullName: string;
  email: string;
  roomNumber: string;
  role: PropertyRole;
  joinedAt: string;
  isSelf: boolean;
  hasActiveSession: boolean;
};

export type ActivePropertySession = {
  sessionId: string;
  machineId: string;
  machineName: string;
  machineCode?: string;
  userId: string;
  residentName: string;
  cycleName: string;
  totalMinutes: number;
  startedAt: string;
  isOwn: boolean;
};

export type OwnerToolsSnapshot = {
  invites: PropertyInvite[];
  members: PropertyMemberInfo[];
  activeSessions: ActivePropertySession[];
};

export type OwnerToolsResult =
  | { success: true; snapshot: OwnerToolsSnapshot }
  | { success: false; message: string };

export type AdminActionResult =
  | { success: true }
  | { success: false; message: string };

const CONFIG_ERROR =
  'Backend is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY and rebuild the app.';

function friendlyAdminError(error: { code?: string; message?: string } | null): string {
  const code = error?.code || '';
  const raw = error?.message || '';
  const lower = raw.toLowerCase();

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    lower.includes('could not find the function') ||
    lower.includes('does not exist')
  ) {
    return 'Owner tools are not enabled on the server yet. Apply the Phase 4 database migration in Supabase, then try again.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Network error — check your connection and try again.';
  }
  if (lower.includes('authentication required') || lower.includes('jwt') || code === 'PGRST301') {
    return 'Your session has expired. Please sign in again.';
  }
  if (code === '42501' || lower.includes('row-level security')) {
    return 'You do not have permission to perform this action for this property.';
  }
  return raw || 'Something went wrong. Please try again.';
}

function isRole(value: unknown): value is PropertyRole {
  return value === 'owner' || value === 'admin' || value === 'resident';
}

function normalizeInvite(row: Record<string, unknown>): PropertyInvite {
  const role = row.role === 'admin' ? 'admin' : 'resident';
  const maxUses =
    row.max_uses === null || row.max_uses === undefined ? null : Number(row.max_uses);
  return {
    id: String(row.id),
    code: String(row.code || ''),
    role,
    maxUses: Number.isFinite(maxUses as number) ? (maxUses as number) : null,
    usesCount: Number(row.uses_count || 0),
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    revokedAt: row.revoked_at ? String(row.revoked_at) : null,
    createdAt: String(row.created_at || ''),
  };
}

function normalizeMember(raw: unknown): PropertyMemberInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  if (!row.user_id) return null;
  return {
    userId: String(row.user_id),
    fullName: String(row.full_name || ''),
    email: String(row.email || ''),
    roomNumber: String(row.room_number || ''),
    role: isRole(row.role) ? row.role : 'resident',
    joinedAt: String(row.joined_at || ''),
    isSelf: Boolean(row.is_self),
    hasActiveSession: Boolean(row.has_active_session),
  };
}

async function listPropertyMembers(
  propertyId: string,
): Promise<{ success: true; members: PropertyMemberInfo[] } | { success: false; message: string }> {
  try {
    const { data, error } = await supabase.rpc('list_property_members', {
      p_property_id: propertyId,
    });
    if (error) return { success: false, message: friendlyAdminError(error) };
    if (!data || data.success !== true) {
      return {
        success: false,
        message:
          (data && typeof data.error === 'string' && data.error) ||
          'Unable to load property members.',
      };
    }
    const rows: unknown[] = Array.isArray(data.members) ? data.members : [];
    const members = rows
      .map((row) => normalizeMember(row))
      .filter((member): member is PropertyMemberInfo => member !== null);
    return { success: true, members };
  } catch (err: any) {
    return { success: false, message: friendlyAdminError({ message: err?.message }) };
  }
}

async function listPropertyInvites(
  propertyId: string,
): Promise<{ success: true; invites: PropertyInvite[] } | { success: false; message: string }> {
  try {
    const { data, error } = await supabase
      .from('invite_codes')
      .select('id, code, role, max_uses, uses_count, expires_at, revoked_at, created_at')
      .eq('property_id', propertyId)
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) return { success: false, message: friendlyAdminError(error) };
    const invites = ((data || []) as Record<string, unknown>[]).map(normalizeInvite);
    return { success: true, invites };
  } catch (err: any) {
    return { success: false, message: friendlyAdminError({ message: err?.message }) };
  }
}

async function listActivePropertySessions(
  propertyId: string,
  members: PropertyMemberInfo[],
): Promise<
  { success: true; sessions: ActivePropertySession[] } | { success: false; message: string }
> {
  try {
    const [sessionsRes, machinesRes, authRes] = await Promise.all([
      supabase
        .from('wash_sessions')
        .select('id, machine_id, user_id, cycle_name, total_minutes, started_at')
        .eq('property_id', propertyId)
        .eq('status', 'active')
        .order('started_at', { ascending: true }),
      supabase.from('machines').select('id, code, name').eq('property_id', propertyId),
      supabase.auth.getSession(),
    ]);

    if (sessionsRes.error) return { success: false, message: friendlyAdminError(sessionsRes.error) };
    if (machinesRes.error) return { success: false, message: friendlyAdminError(machinesRes.error) };

    const currentUserId = authRes.data.session?.user?.id;
    const machineMap = new Map<string, { code?: string; name?: string }>();
    for (const row of (machinesRes.data || []) as any[]) {
      machineMap.set(String(row.id), {
        code: row.code ? String(row.code) : undefined,
        name: row.name ? String(row.name) : undefined,
      });
    }

    const memberMap = new Map<string, PropertyMemberInfo>();
    for (const member of members) {
      memberMap.set(member.userId, member);
    }

    const sessions: ActivePropertySession[] = ((sessionsRes.data || []) as any[]).map((row) => {
      const machine = machineMap.get(String(row.machine_id));
      const member = memberMap.get(String(row.user_id));
      const isOwn = Boolean(currentUserId && String(row.user_id) === currentUserId);
      const residentName =
        member?.fullName.trim() ||
        member?.email.trim() ||
        (isOwn ? 'You' : 'Resident');
      return {
        sessionId: String(row.id),
        machineId: String(row.machine_id),
        machineName: machine?.name || machine?.code || 'Machine',
        machineCode: machine?.code,
        userId: String(row.user_id),
        residentName,
        cycleName: String(row.cycle_name || 'Wash'),
        totalMinutes: Number(row.total_minutes || 0),
        startedAt: String(row.started_at),
        isOwn,
      };
    });

    return { success: true, sessions };
  } catch (err: any) {
    return { success: false, message: friendlyAdminError({ message: err?.message }) };
  }
}

/**
 * Loads invites, members, and active sessions for the owner tools screen.
 */
export async function fetchOwnerToolsSnapshot(propertyId: string): Promise<OwnerToolsResult> {
  if (!isSupabaseConfigured) return { success: false, message: CONFIG_ERROR };
  if (!propertyId) return { success: false, message: 'Property is required.' };

  const [membersResult, invitesResult] = await Promise.all([
    listPropertyMembers(propertyId),
    listPropertyInvites(propertyId),
  ]);
  if (!membersResult.success) return { success: false, message: membersResult.message };
  if (!invitesResult.success) return { success: false, message: invitesResult.message };

  const sessionsResult = await listActivePropertySessions(propertyId, membersResult.members);
  if (!sessionsResult.success) return { success: false, message: sessionsResult.message };

  return {
    success: true,
    snapshot: {
      invites: invitesResult.invites,
      members: membersResult.members,
      activeSessions: sessionsResult.sessions,
    },
  };
}

/**
 * Owner/admin-only: revokes an invite code so it can no longer be used.
 */
export async function revokeInviteCode(inviteId: string): Promise<AdminActionResult> {
  if (!isSupabaseConfigured) return { success: false, message: CONFIG_ERROR };
  try {
    const { data, error } = await supabase.rpc('revoke_invite_code', {
      p_invite_id: inviteId,
    });
    if (error) return { success: false, message: friendlyAdminError(error) };
    if (!data || data.success !== true) {
      return {
        success: false,
        message:
          (data && typeof data.error === 'string' && data.error) || 'Unable to revoke invite code.',
      };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, message: friendlyAdminError({ message: err?.message }) };
  }
}

/**
 * Owner-only: changes a member role between resident and admin.
 */
export async function updatePropertyMemberRole(
  propertyId: string,
  userId: string,
  role: 'resident' | 'admin',
): Promise<AdminActionResult> {
  if (!isSupabaseConfigured) return { success: false, message: CONFIG_ERROR };
  try {
    const { data, error } = await supabase.rpc('update_property_member_role', {
      p_property_id: propertyId,
      p_user_id: userId,
      p_role: role,
    });
    if (error) return { success: false, message: friendlyAdminError(error) };
    if (!data || data.success !== true) {
      return {
        success: false,
        message:
          (data && typeof data.error === 'string' && data.error) || 'Unable to update member role.',
      };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, message: friendlyAdminError({ message: err?.message }) };
  }
}

/**
 * Owner/admin: removes a resident/admin from the property. The server blocks
 * removing the owner, admins removing admins, and removing anyone with an
 * active wash session.
 */
export async function removePropertyMember(
  propertyId: string,
  userId: string,
): Promise<AdminActionResult> {
  if (!isSupabaseConfigured) return { success: false, message: CONFIG_ERROR };
  try {
    const { data, error } = await supabase.rpc('remove_property_member', {
      p_property_id: propertyId,
      p_user_id: userId,
    });
    if (error) return { success: false, message: friendlyAdminError(error) };
    if (!data || data.success !== true) {
      return {
        success: false,
        message:
          (data && typeof data.error === 'string' && data.error) || 'Unable to remove member.',
      };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, message: friendlyAdminError({ message: err?.message }) };
  }
}

/**
 * Owner/admin override for stuck or abandoned sessions. Marks the session
 * completed and releases the machine if it is currently occupied.
 */
export async function forceCompleteSession(sessionId: string): Promise<AdminActionResult> {
  if (!isSupabaseConfigured) return { success: false, message: CONFIG_ERROR };
  try {
    const { data, error } = await supabase.rpc('owner_complete_wash_session', {
      p_session_id: sessionId,
    });
    if (error) return { success: false, message: friendlyAdminError(error) };
    if (!data || data.success !== true) {
      return {
        success: false,
        message:
          (data && typeof data.error === 'string' && data.error) || 'Unable to complete session.',
      };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, message: friendlyAdminError({ message: err?.message }) };
  }
}
