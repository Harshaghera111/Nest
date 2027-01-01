/**
 * src/store/inventoryStore.ts
 * Server-backed machine inventory and active wash session store for Nest.
 *
 * Source of truth: Supabase (public.machines, public.wash_sessions + RPCs).
 * AsyncStorage is used only as an offline/fallback cache and for the
 * selected property preference (see workspaceStore.ts).
 *
 * Safety rules preserved:
 * - Machine IDs are stable database UUIDs scoped to one property.
 * - Only the property's owner/admin can add/edit/remove machines (enforced by
 *   Supabase RLS/RPCs; the client also hides management UI for residents).
 * - Active sessions never auto-release on timer expiry; completion is explicit.
 * - Machine removal/status changes are blocked while a wash session is active.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  Machine,
  MachineStatus,
  WashCycle,
  WASH_CYCLES,
  ActiveSession,
  getActiveSession,
  setActiveSession,
  registerCustomMachinesResolver,
} from '@/data/mockData';
import { getSessionHistory } from '@/store/sessionHistoryStore';
import { getMockProfile } from '@/store/appState';

const STORAGE_PREFIX = '@nest/inventory/';
const SESSION_STORAGE_KEY = '@nest/active_session';

// ─── In-Memory Cache ─────────────────────────────────────────────────────────

const memoryCache: Record<string, Machine[]> = {};
const initializedProperties = new Set<string>();

export type InventoryLoadStatus = 'idle' | 'loading' | 'ready' | 'error';
const statusCache: Record<string, InventoryLoadStatus> = {};
const errorCache: Record<string, string | undefined> = {};

type InventoryListener = () => void;
const listeners: Set<InventoryListener> = new Set();

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.warn('Error in inventory listener:', e);
    }
  });
}

export function subscribeInventory(listener: InventoryListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getInventoryLoadState(propertyId: string): InventoryLoadStatus {
  return statusCache[propertyId] ?? 'idle';
}

export function getInventoryError(propertyId: string): string | undefined {
  return errorCache[propertyId];
}

// ─── Slot Availability Helper ────────────────────────────────────────────────

export const VALID_SLOTS = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6'] as const;
export type ValidSlot = (typeof VALID_SLOTS)[number];

export const SLOT_DESCRIPTIONS: Record<ValidSlot, string> = {
  M1: 'Slot 1 · Washer 1 (Left)',
  M2: 'Slot 2 · Washer 2 (Center)',
  M3: 'Slot 3 · Washer 3 (Right)',
  M4: 'Slot 4 · Annex Bay 1',
  M5: 'Slot 5 · Annex Bay 2',
  M6: 'Slot 6 · Annex Bay 3',
};

// ─── Error / Mapping Helpers ─────────────────────────────────────────────────

const CONFIG_ERROR =
  'Backend is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY and rebuild the app.';

function friendlyDataError(
  error: { code?: string; message?: string } | null,
  fallback = 'Something went wrong. Please try again.',
): string {
  const code = error?.code || '';
  const raw = error?.message || '';
  const lower = raw.toLowerCase();

  if (
    code === 'PGRST202' ||
    code === '42883' ||
    lower.includes('could not find the function') ||
    lower.includes('does not exist')
  ) {
    return 'This server action is not enabled yet. Apply the latest Supabase migration, then try again.';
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
  return raw || fallback;
}

function friendlyMachineError(
  error: { code?: string; message?: string } | null,
  fallback: string,
): string {
  const friendly = friendlyDataError(error, fallback);
  if (friendly.includes('server action is not enabled')) {
    return 'Machine management is not enabled on the server yet. Apply the Phase 3 database migration in Supabase, then try again.';
  }
  return friendly;
}

function parseCycles(raw: unknown): WashCycle[] {
  if (!Array.isArray(raw)) return WASH_CYCLES;
  const parsed = raw
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const name = typeof obj.name === 'string' ? obj.name : '';
      const duration = Number(obj.duration);
      const icon = typeof obj.icon === 'string' ? obj.icon : 'bubble';
      if (!name || !Number.isFinite(duration) || duration <= 0) return null;
      return { name, duration, icon };
    })
    .filter((c): c is WashCycle => c !== null);
  return parsed.length > 0 ? parsed : WASH_CYCLES;
}

function normalizeStatus(raw: unknown): MachineStatus {
  if (raw === 'occupied' || raw === 'maintenance' || raw === 'available') return raw;
  return 'available';
}

type MachineRow = {
  id: string;
  property_id?: string;
  code?: string | null;
  name?: string | null;
  location?: string | null;
  status?: string | null;
  slot_id?: string | null;
  cycles?: unknown;
  last_serviced?: string | null;
};

type ActiveSessionRow = {
  id: string;
  machine_id: string;
  user_id: string;
  cycle_name: string;
  total_minutes: number;
  started_at: string;
};

function mapMachineRow(
  row: MachineRow,
  activeByMachine: Map<string, ActiveSessionRow>,
  currentUserId?: string,
): Machine {
  const active = activeByMachine.get(String(row.id));
  // Occupancy is derived from the active wash session so an active session is
  // never displayed as an available machine even if the stored row lags behind.
  const storedStatus = normalizeStatus(row.status);
  const status: MachineStatus = active ? 'occupied' : storedStatus;

  const machine: Machine = {
    id: String(row.id),
    code: row.code ? String(row.code) : undefined,
    label: row.name ? String(row.name) : String(row.code || 'Machine'),
    location: row.location ? String(row.location) : 'Ground Floor',
    status,
    slotId: row.slot_id ? String(row.slot_id) : undefined,
    cycles: parseCycles(row.cycles),
    lastServiced: row.last_serviced ? String(row.last_serviced) : undefined,
  };

  if (active) {
    const startedMs = new Date(active.started_at).getTime();
    const endsMs = startedMs + Number(active.total_minutes || 0) * 60_000;
    const remainingMinutes = Math.max(0, Math.ceil((endsMs - Date.now()) / 60_000));
    machine.occupiedBy = active.user_id === currentUserId ? 'You' : 'Resident';
    machine.remainingMinutes = remainingMinutes;
    if (!Number.isNaN(endsMs)) {
      machine.endsAt = new Date(endsMs).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      });
    }
  }

  return machine;
}

// ─── Active Session ──────────────────────────────────────────────────────────

function isValidCachedSession(parsed: any): parsed is ActiveSession {
  return Boolean(
    parsed &&
      typeof parsed.sessionId === 'string' &&
      parsed.sessionId.length > 0 &&
      typeof parsed.machineId === 'string' &&
      typeof parsed.startedAt === 'string' &&
      typeof parsed.totalMinutes === 'number' &&
      !Number.isNaN(new Date(parsed.startedAt).getTime()),
  );
}

/**
 * Loads the signed-in resident's active wash session from Supabase.
 * Falls back to a validated local cache only when the server request fails.
 */
export async function initActiveSession(): Promise<ActiveSession | null> {
  if (!isSupabaseConfigured) {
    setActiveSession(null);
    notifyListeners();
    return null;
  }

  try {
    const { data: authData, error: authError } = await supabase.auth.getSession();
    if (authError || !authData.session?.user) {
      // User is logged out — never surface another account's session.
      setActiveSession(null);
      notifyListeners();
      return null;
    }

    const user = authData.session.user;
    const currentEmail = (user.email || '').trim().toLowerCase();

    const { data: row, error } = await supabase
      .from('wash_sessions')
      .select('id, property_id, machine_id, cycle_name, total_minutes, started_at')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();

    if (error) throw error;

    if (!row) {
      setActiveSession(null);
      try {
        await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        // non-fatal
      }
      notifyListeners();
      return null;
    }

    let machineName = 'Machine';
    try {
      const { data: machine } = await supabase
        .from('machines')
        .select('name, code')
        .eq('id', row.machine_id)
        .maybeSingle();
      if (machine) {
        machineName = String(machine.name || machine.code || machineName);
      }
    } catch {
      // Machine label is cosmetic; session remains valid.
    }

    const active: ActiveSession = {
      sessionId: String(row.id),
      machineId: String(row.machine_id),
      machineName,
      cycleLabel: String(row.cycle_name || 'Wash'),
      startedAt: String(row.started_at),
      totalMinutes: Number(row.total_minutes || 1),
      elapsedMinutes: 0,
      stage: 'Wash',
      propertyId: row.property_id ? String(row.property_id) : undefined,
      userEmail: currentEmail,
    };

    setActiveSession(active);
    try {
      await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(active));
    } catch {
      // non-fatal cache failure
    }
    notifyListeners();
    return getActiveSession();
  } catch (err) {
    console.warn('[InventoryStore] Failed loading active session from server — trying cache:', err);
    try {
      const profile = await getMockProfile();
      const currentEmail = profile?.email?.trim().toLowerCase() || '';
      const raw = await AsyncStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          isValidCachedSession(parsed) &&
          (!parsed.userEmail || !currentEmail || parsed.userEmail === currentEmail)
        ) {
          setActiveSession(parsed);
          notifyListeners();
          return getActiveSession();
        }
      }
    } catch (cacheErr) {
      console.warn('[InventoryStore] Failed reading cached active session:', cacheErr);
    }
    setActiveSession(null);
    notifyListeners();
    return null;
  }
}

export const refreshActiveSession = initActiveSession;

// ─── Property Inventory ──────────────────────────────────────────────────────

async function readCachedInventory(propertyId: string): Promise<Machine[]> {
  try {
    const raw = await AsyncStorage.getItem(`${STORAGE_PREFIX}${propertyId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as Machine[];
      }
    }
  } catch (err) {
    console.warn(`[InventoryStore] Failed reading cached inventory for ${propertyId}:`, err);
  }
  return [];
}

async function persistInventoryCache(propertyId: string, machines: Machine[]): Promise<void> {
  try {
    await AsyncStorage.setItem(`${STORAGE_PREFIX}${propertyId}`, JSON.stringify(machines));
  } catch (err) {
    console.warn(`[InventoryStore] Failed persisting inventory cache for ${propertyId}:`, err);
  }
}

/**
 * Fetches machines and active sessions for a property from Supabase.
 * Uses the local cache only when the server request fails.
 */
export async function initPropertyInventory(propertyId: string): Promise<Machine[]> {
  if (!propertyId) return [];
  initializedProperties.add(propertyId);

  if (!memoryCache[propertyId]) {
    statusCache[propertyId] = 'loading';
    errorCache[propertyId] = undefined;
    notifyListeners();
  }

  if (!isSupabaseConfigured) {
    const cached = memoryCache[propertyId] ?? (await readCachedInventory(propertyId));
    memoryCache[propertyId] = cached;
    statusCache[propertyId] = 'error';
    errorCache[propertyId] = CONFIG_ERROR;
    notifyListeners();
    return cached;
  }

  try {
    const [machinesRes, sessionsRes, authRes] = await Promise.all([
      supabase
        .from('machines')
        .select('id, property_id, code, name, location, status, slot_id, cycles')
        .eq('property_id', propertyId)
        .order('created_at', { ascending: true }),
      supabase
        .from('wash_sessions')
        .select('id, machine_id, user_id, cycle_name, total_minutes, started_at')
        .eq('property_id', propertyId)
        .eq('status', 'active'),
      supabase.auth.getSession(),
    ]);

    if (machinesRes.error) throw machinesRes.error;
    if (sessionsRes.error) throw sessionsRes.error;

    const currentUserId = authRes.data.session?.user?.id;
    const activeByMachine = new Map<string, ActiveSessionRow>();
    for (const row of (sessionsRes.data || []) as ActiveSessionRow[]) {
      activeByMachine.set(String(row.machine_id), row);
    }

    const machines = ((machinesRes.data || []) as MachineRow[]).map((row) =>
      mapMachineRow(row, activeByMachine, currentUserId),
    );

    memoryCache[propertyId] = machines;
    statusCache[propertyId] = 'ready';
    errorCache[propertyId] = undefined;
    await persistInventoryCache(propertyId, machines);
    notifyListeners();
    return machines;
  } catch (err: any) {
    console.warn(`[InventoryStore] Failed loading inventory for ${propertyId}:`, err);
    const cached = memoryCache[propertyId] ?? (await readCachedInventory(propertyId));
    memoryCache[propertyId] = cached;
    statusCache[propertyId] = 'error';
    errorCache[propertyId] = friendlyDataError(
      { code: err?.code, message: err?.message },
      'Could not load machines for this property.',
    );
    notifyListeners();
    return cached;
  }
}

export const refreshPropertyInventory = initPropertyInventory;

/** Returns already-cached machines without starting a fetch. */
export function getCachedMachinesForProperty(propertyId: string): Machine[] {
  return propertyId ? memoryCache[propertyId] ?? [] : [];
}

export type InventorySnapshot = {
  machines: Machine[];
  status: InventoryLoadStatus;
  error?: string;
};

const EMPTY_MACHINES: Machine[] = [];
const EMPTY_SNAPSHOT: InventorySnapshot = {
  machines: EMPTY_MACHINES,
  status: 'idle',
  error: undefined,
};
const snapshotCache: Record<string, InventorySnapshot> = {};

/**
 * Returns a stable snapshot object for useSyncExternalStore consumers.
 * A new object is only created when the underlying cache/status/error changes.
 */
export function getInventorySnapshot(propertyId: string): InventorySnapshot {
  if (!propertyId) return EMPTY_SNAPSHOT;

  const machines = memoryCache[propertyId] ?? EMPTY_MACHINES;
  const status = statusCache[propertyId] ?? 'idle';
  const error = errorCache[propertyId];
  const existing = snapshotCache[propertyId];

  if (
    existing &&
    existing.machines === machines &&
    existing.status === status &&
    existing.error === error
  ) {
    return existing;
  }

  const next: InventorySnapshot = { machines, status, error };
  snapshotCache[propertyId] = next;
  return next;
}

/**
 * Synchronous getter for cached machines. Triggers a load on first access.
 * Returns [] while loading — never falls back to mock property inventories.
 */
export function getMachinesForProperty(propertyId: string): Machine[] {
  if (!propertyId) return [];
  if (memoryCache[propertyId]) return memoryCache[propertyId];

  if (!initializedProperties.has(propertyId)) {
    initPropertyInventory(propertyId).catch(() => {});
  }
  return [];
}

// Connect resolver with mockData helpers (used only for type/helper compatibility)
registerCustomMachinesResolver(getMachinesForProperty);

// ─── CRUD Operations (Supabase RPCs) ─────────────────────────────────────────

export type MachineInput = {
  label: string;
  location: string;
  status: MachineStatus;
  slotId?: string;
  lastServiced?: string;
};

export type MutationResult = {
  success: boolean;
  machine?: Machine;
  error?: string;
};

/**
 * Adds a new machine for the property via the owner/admin-only create_machine RPC.
 */
export async function addMachineToProperty(
  propertyId: string,
  input: MachineInput,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { success: false, error: CONFIG_ERROR };

  const trimmedLabel = input.label.trim();
  const trimmedLocation = input.location.trim();
  const cleanSlot = input.slotId?.trim() || undefined;

  if (!trimmedLabel) {
    return { success: false, error: 'Machine display name is required.' };
  }
  if (!trimmedLocation) {
    return { success: false, error: 'Floor / Room location is required.' };
  }
  if (input.status === 'occupied') {
    return {
      success: false,
      error: 'In use status is set automatically when a wash session starts. Choose Available or Out of Service.',
    };
  }

  const existing = getMachinesForProperty(propertyId);
  if (existing.some((m) => m.label.trim().toLowerCase() === trimmedLabel.toLowerCase())) {
    return {
      success: false,
      error: `A machine named "${trimmedLabel}" already exists in this property. Please use a unique name.`,
    };
  }
  if (cleanSlot) {
    const slotTaken = existing.find((m) => m.slotId === cleanSlot);
    if (slotTaken) {
      return {
        success: false,
        error: `Slot ${cleanSlot} is already assigned to "${slotTaken.label}". Select a free slot or choose "Annex / List only".`,
      };
    }
  }

  try {
    const { data, error } = await supabase.rpc('create_machine', {
      p_property_id: propertyId,
      p_name: trimmedLabel,
      p_location: trimmedLocation,
      p_slot_id: cleanSlot ?? null,
      p_status: input.status,
    });
    if (error) return { success: false, error: friendlyMachineError(error, 'Failed to add machine.') };
    if (!data || data.success !== true) {
      return {
        success: false,
        error: (data && typeof data.error === 'string' && data.error) || 'Failed to add machine.',
      };
    }

    const createdId = data.machine?.id ? String(data.machine.id) : undefined;
    const refreshed = await initPropertyInventory(propertyId);
    const machine =
      (createdId ? refreshed.find((m) => m.id === createdId) : undefined) ||
      (data.machine ? mapMachineRow(data.machine as MachineRow, new Map(), undefined) : undefined);

    return { success: true, machine };
  } catch (err: any) {
    return { success: false, error: friendlyMachineError({ message: err?.message }, 'Failed to add machine.') };
  }
}

/**
 * Updates machine details via the owner/admin-only update_machine RPC.
 */
export async function updateMachineInProperty(
  propertyId: string,
  machineId: string,
  input: Partial<MachineInput>,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { success: false, error: CONFIG_ERROR };

  const existing = getMachinesForProperty(propertyId);
  const target = existing.find((m) => m.id === machineId);
  if (!target) {
    return { success: false, error: 'Machine not found in this property.' };
  }

  const nextLabel = input.label !== undefined ? input.label.trim() : target.label;
  const nextLocation = input.location !== undefined ? input.location.trim() : target.location;
  const nextStatus = input.status !== undefined ? input.status : target.status;
  const nextSlot =
    input.slotId !== undefined ? (input.slotId.trim() || undefined) : target.slotId;

  if (!nextLabel) {
    return { success: false, error: 'Machine display name cannot be empty.' };
  }
  if (!nextLocation) {
    return { success: false, error: 'Location cannot be empty.' };
  }
  if (input.label !== undefined) {
    const duplicate = existing.some(
      (m) => m.id !== machineId && m.label.trim().toLowerCase() === nextLabel.toLowerCase(),
    );
    if (duplicate) {
      return {
        success: false,
        error: `Another machine named "${nextLabel}" already exists in this property.`,
      };
    }
  }
  if (nextSlot) {
    const slotTaken = existing.find((m) => m.id !== machineId && m.slotId === nextSlot);
    if (slotTaken) {
      return {
        success: false,
        error: `Slot ${nextSlot} is already assigned to "${slotTaken.label}".`,
      };
    }
  }

  try {
    const { data, error } = await supabase.rpc('update_machine', {
      p_machine_id: machineId,
      p_name: nextLabel,
      p_location: nextLocation,
      p_slot_id: nextSlot ?? null,
      p_status: nextStatus,
    });
    if (error) return { success: false, error: friendlyMachineError(error, 'Failed to update machine.') };
    if (!data || data.success !== true) {
      return {
        success: false,
        error: (data && typeof data.error === 'string' && data.error) || 'Failed to update machine.',
      };
    }

    const refreshed = await initPropertyInventory(propertyId);
    const machine =
      refreshed.find((m) => m.id === machineId) ||
      (data.machine ? mapMachineRow(data.machine as MachineRow, new Map(), undefined) : undefined);

    return { success: true, machine };
  } catch (err: any) {
    return {
      success: false,
      error: friendlyMachineError({ message: err?.message }, 'Failed to update machine.'),
    };
  }
}

/**
 * Removes a machine via the owner/admin-only remove_machine RPC.
 * The server blocks removal while an active wash session exists.
 */
export async function removeMachineFromProperty(
  propertyId: string,
  machineId: string,
): Promise<{ success: boolean; error?: string }> {
  if (!isSupabaseConfigured) return { success: false, error: CONFIG_ERROR };

  try {
    const { data, error } = await supabase.rpc('remove_machine', {
      p_machine_id: machineId,
    });
    if (error) return { success: false, error: friendlyMachineError(error, 'Failed to remove machine.') };
    if (!data || data.success !== true) {
      return {
        success: false,
        error: (data && typeof data.error === 'string' && data.error) || 'Failed to remove machine.',
      };
    }

    await initPropertyInventory(propertyId);
    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: friendlyMachineError({ message: err?.message }, 'Failed to remove machine.'),
    };
  }
}

// ─── Wash Session Actions (Supabase RPCs) ────────────────────────────────────

/**
 * Starts a wash session atomically via start_wash_session and refreshes the
 * property inventory so the machine shows as occupied everywhere.
 */
export async function startMachineSession(
  propertyId: string,
  machineId: string,
  cycleName: string,
  durationMinutes: number,
): Promise<MutationResult> {
  if (!isSupabaseConfigured) return { success: false, error: CONFIG_ERROR };

  const machines = getMachinesForProperty(propertyId);
  const target = machines.find((m) => m.id === machineId);

  if (target && target.status !== 'available') {
    return {
      success: false,
      error: `Machine "${target.label}" is currently ${target.status === 'occupied' ? 'in use' : 'out of service'}.`,
    };
  }

  const existingSession = getActiveSession();
  if (existingSession) {
    if (existingSession.machineId === machineId) {
      return {
        success: false,
        error: `A wash session is already running on "${existingSession.machineName}".`,
      };
    }
    return {
      success: false,
      error: `You already have an active wash session running on "${existingSession.machineName}". Complete it before starting another machine.`,
    };
  }

  try {
    const { data: authData } = await supabase.auth.getSession();
    if (!authData.session?.user) {
      return { success: false, error: 'Your session has expired. Please sign in again.' };
    }
    const userEmail = (authData.session.user.email || '').trim().toLowerCase();

    const stableId = `wash-${machineId}-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;

    const { data, error } = await supabase.rpc('start_wash_session', {
      p_property_id: propertyId,
      p_machine_id: machineId,
      p_cycle_name: cycleName,
      p_duration_minutes: durationMinutes,
      p_stable_id: stableId,
    });
    if (error) return { success: false, error: friendlyDataError(error, 'Failed to start session.') };
    if (!data || data.success !== true) {
      return {
        success: false,
        error: (data && typeof data.error === 'string' && data.error) || 'Failed to start session.',
      };
    }

    const startedAt = String(data.started_at || new Date().toISOString());
    const newSession: ActiveSession = {
      sessionId: data.session_id ? String(data.session_id) : undefined,
      machineId,
      machineName: target?.label || 'Machine',
      cycleLabel: cycleName,
      startedAt,
      totalMinutes: durationMinutes,
      elapsedMinutes: 0,
      stage: 'Wash',
      propertyId,
      userEmail,
    };

    setActiveSession(newSession);
    try {
      await AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(newSession));
    } catch (err) {
      console.warn('[InventoryStore] Failed caching active session:', err);
    }

    // Optimistically mark occupied locally, then reconcile with the server.
    if (machines.length > 0) {
      const endsMs = new Date(startedAt).getTime() + durationMinutes * 60_000;
      const endsAt = new Date(endsMs).toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
      });
      memoryCache[propertyId] = machines.map((m) =>
        m.id === machineId
          ? {
              ...m,
              status: 'occupied' as MachineStatus,
              occupiedBy: 'You',
              endsAt,
              remainingMinutes: durationMinutes,
            }
          : m,
      );
      statusCache[propertyId] = 'ready';
    }

    notifyListeners();
    const refreshed = await initPropertyInventory(propertyId);
    return {
      success: true,
      machine: refreshed.find((m) => m.id === machineId),
    };
  } catch (err: any) {
    return {
      success: false,
      error: friendlyDataError({ message: err?.message }, 'Failed to start session.'),
    };
  }
}

export type EndSessionResult = {
  success: boolean;
  error?: string;
};

/**
 * Completes the signed-in resident's active session via complete_wash_session.
 * Never releases a machine automatically; only this explicit action does.
 */
export async function endActiveSession(propertyId?: string): Promise<EndSessionResult> {
  const session = getActiveSession();
  if (!session) return { success: true };

  if (!isSupabaseConfigured) return { success: false, error: CONFIG_ERROR };

  if (!session.sessionId) {
    return {
      success: false,
      error: 'This session is not linked to the server yet. Refresh the app and try again.',
    };
  }

  try {
    const { data, error } = await supabase.rpc('complete_wash_session', {
      p_session_id: session.sessionId,
    });
    if (error) {
      return { success: false, error: friendlyDataError(error, 'Failed to complete session.') };
    }
    if (!data || data.success !== true) {
      return {
        success: false,
        error:
          (data && typeof data.error === 'string' && data.error) ||
          'Failed to complete session.',
      };
    }

    const resolvedPropId = propertyId || session.propertyId;

    setActiveSession(null);
    try {
      await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
    } catch (err) {
      console.warn('[InventoryStore] Failed removing cached active session:', err);
    }
    notifyListeners();

    if (resolvedPropId) {
      await initPropertyInventory(resolvedPropId);
      await getSessionHistory(resolvedPropId);
    }

    return { success: true };
  } catch (err: any) {
    return {
      success: false,
      error: friendlyDataError({ message: err?.message }, 'Failed to complete session.'),
    };
  }
}
