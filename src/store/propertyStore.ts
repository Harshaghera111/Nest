/**
 * src/store/propertyStore.ts
 * Supabase RPC wrappers for property onboarding, membership and invite codes.
 *
 * All membership mutations are enforced server-side by RLS + SECURITY DEFINER
 * RPCs in migration 20270101000004_phase2_security_and_membership.sql.
 */

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type PropertyRole = 'owner' | 'admin' | 'resident';

export type JoinPropertyResult =
  | {
      success: true;
      propertyId: string;
      propertyName: string;
      role: PropertyRole;
      alreadyMember: boolean;
    }
  | { success: false; message: string };

export type CreatePropertyResult =
  | {
      success: true;
      propertyId: string;
      slug: string;
      role: PropertyRole;
    }
  | { success: false; message: string };

export type CreateInviteResult =
  | {
      success: true;
      inviteId: string;
      code: string;
      role: PropertyRole;
    }
  | { success: false; message: string };

export type MyProperty = {
  propertyId: string;
  propertyName: string;
  location: string;
  role: PropertyRole;
};

const CONFIG_ERROR =
  'Backend is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY and rebuild the app.';

function friendlyRpcError(error: { code?: string; message?: string } | null): string {
  const code = error?.code || '';
  const message = (error?.message || '').toLowerCase();

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    message.includes('could not find the function') ||
    message.includes('does not exist')
  ) {
    return 'Property onboarding is not enabled on the server yet. Apply the Phase 2 database migration in Supabase, then try again.';
  }
  if (message.includes('failed to fetch') || message.includes('network')) {
    return 'Network error — check your connection and try again.';
  }
  if (message.includes('authentication required') || message.includes('jwt')) {
    return 'Your session has expired. Please sign in again.';
  }
  return error?.message || 'Something went wrong. Please try again.';
}

function isRole(value: unknown): value is PropertyRole {
  return value === 'owner' || value === 'admin' || value === 'resident';
}

/**
 * Joins a property using an invitation code. Idempotent if already a member.
 */
export async function joinPropertyByCode(code: string): Promise<JoinPropertyResult> {
  if (!isSupabaseConfigured) return { success: false, message: CONFIG_ERROR };

  const trimmed = code.trim().toUpperCase();
  if (!trimmed) return { success: false, message: 'Please enter an invitation code.' };

  try {
    const { data, error } = await supabase.rpc('join_property_by_code', {
      p_code: trimmed,
    });
    if (error) return { success: false, message: friendlyRpcError(error) };

    if (!data || data.success !== true) {
      return {
        success: false,
        message: (data && typeof data.error === 'string' && data.error) ||
          'Invalid or expired invitation code.',
      };
    }

    return {
      success: true,
      propertyId: String(data.property_id),
      propertyName: String(data.property_name || 'Property'),
      role: isRole(data.role) ? data.role : 'resident',
      alreadyMember: Boolean(data.already_member),
    };
  } catch (err: any) {
    return { success: false, message: friendlyRpcError({ message: err?.message }) };
  }
}

/**
 * Creates a property owned by the current authenticated resident and seeds
 * two default washing machines.
 */
export async function createPropertyWithOwner(
  name: string,
  location?: string,
): Promise<CreatePropertyResult> {
  if (!isSupabaseConfigured) return { success: false, message: CONFIG_ERROR };

  const trimmedName = name.trim();
  if (!trimmedName) return { success: false, message: 'Please enter a property name.' };

  try {
    const { data, error } = await supabase.rpc('create_property_with_owner', {
      p_name: trimmedName,
      p_location: location?.trim() || 'Ground Floor',
    });
    if (error) return { success: false, message: friendlyRpcError(error) };

    if (!data || data.success !== true) {
      return {
        success: false,
        message: (data && typeof data.error === 'string' && data.error) ||
          'Unable to create property.',
      };
    }

    return {
      success: true,
      propertyId: String(data.property_id),
      slug: String(data.slug || ''),
      role: isRole(data.role) ? data.role : 'owner',
    };
  } catch (err: any) {
    return { success: false, message: friendlyRpcError({ message: err?.message }) };
  }
}

/**
 * Owner/admin-only: creates an invite code for a property.
 */
export async function createInviteCode(
  propertyId: string,
  role: 'resident' | 'admin' = 'resident',
  options?: { maxUses?: number; expiresAt?: string },
): Promise<CreateInviteResult> {
  if (!isSupabaseConfigured) return { success: false, message: CONFIG_ERROR };

  try {
    const { data, error } = await supabase.rpc('create_invite_code', {
      p_property_id: propertyId,
      p_role: role,
      p_max_uses: options?.maxUses ?? null,
      p_expires_at: options?.expiresAt ?? null,
    });
    if (error) return { success: false, message: friendlyRpcError(error) };

    if (!data || data.success !== true) {
      return {
        success: false,
        message: (data && typeof data.error === 'string' && data.error) ||
          'Unable to create invite code.',
      };
    }

    return {
      success: true,
      inviteId: String(data.invite_id),
      code: String(data.code),
      role: isRole(data.role) ? data.role : role,
    };
  } catch (err: any) {
    return { success: false, message: friendlyRpcError({ message: err?.message }) };
  }
}

/**
 * Returns properties the current authenticated resident belongs to.
 */
export async function getMyProperties(): Promise<MyProperty[]> {
  if (!isSupabaseConfigured) return [];

  try {
    const { data, error } = await supabase
      .from('property_members')
      .select('role, properties(id, name, location)')
      .order('created_at', { ascending: true });
    if (error || !Array.isArray(data)) return [];

    const results: MyProperty[] = [];
    for (const row of data as any[]) {
      const prop = Array.isArray(row.properties) ? row.properties[0] : row.properties;
      if (!prop?.id) continue;
      results.push({
        propertyId: String(prop.id),
        propertyName: String(prop.name || 'Property'),
        location: String(prop.location || ''),
        role: isRole(row.role) ? row.role : 'resident',
      });
    }
    return results;
  } catch {
    return [];
  }
}
