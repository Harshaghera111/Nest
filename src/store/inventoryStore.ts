/**
 * src/store/inventoryStore.ts
 * Dynamic persistent machine inventory store for Nest.
 * Scoped by propertyId so one property's inventory never bleeds into another.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Machine,
  MachineStatus,
  WASH_CYCLES,
  INVENTORY_SCENARIOS,
  ActiveSession,
  getActiveSession,
  setActiveSession,
  makeMockActiveSession,
  registerCustomMachinesResolver,
  registerScenarioChangeCallback,
} from '@/data/mockData';
import { addSessionToHistory, CompletedSession } from '@/store/sessionHistoryStore';
import { getMockProfile } from '@/store/appState';

const STORAGE_PREFIX = '@nest/inventory/';
const SESSION_STORAGE_KEY = '@nest/active_session';

// ─── In-Memory Cache (for instantaneous synchronous renders) ─────────────────

const memoryCache: Record<string, Machine[]> = {};

// Listeners for reactive updates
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

// ─── Initialization & Persistence ───────────────────────────────────────────

const initializedProperties = new Set<string>();

/**
 * Initializes persistent active session from AsyncStorage.
 * Returns the computed (live-timed) session, or null.
 */
export async function initActiveSession(): Promise<ActiveSession | null> {
  try {
    // Auth is owned by Supabase; profile cache is hydrated from the restored session.
    const currentProfile = await getMockProfile();
    const currentEmail = currentProfile?.email?.trim().toLowerCase() || '';
    if (!currentEmail) {
      // User is logged out. Do not load or surface any active session in memory.
      // But we preserve the session persisted in AsyncStorage!
      setActiveSession(null);
      notifyListeners();
      return null;
    }

    const raw = await AsyncStorage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      const parsed: ActiveSession = JSON.parse(raw);
      // Validate required timing fields before trusting the persisted record
      if (
        parsed &&
        typeof parsed.machineId === 'string' &&
        typeof parsed.startedAt === 'string' &&
        typeof parsed.totalMinutes === 'number' &&
        !Number.isNaN(new Date(parsed.startedAt).getTime())
      ) {
        // Account isolation: only surface this session if it belongs to the logged-in resident
        // (or if legacy session without userEmail exists, adopt current resident)
        if (!parsed.userEmail || !currentEmail || parsed.userEmail === currentEmail) {
          setActiveSession(parsed);
          notifyListeners();
          return getActiveSession();
        } else {
          // Belongs to a different resident on this device! Keep it safe in AsyncStorage,
          // but do NOT surface it to the current resident.
          setActiveSession(null);
          notifyListeners();
          return null;
        }
      } else {
        console.warn('[InventoryStore] Persisted session missing required fields — discarding.');
        await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
      }
    }
  } catch (err) {
    console.warn('[InventoryStore] Failed loading active session from storage:', err);
  }
  setActiveSession(null);
  notifyListeners();
  return null;
}

/**
 * Initializes cache for a property from AsyncStorage or falls back to seed data.
 */
export async function initPropertyInventory(propertyId: string): Promise<Machine[]> {
  initializedProperties.add(propertyId);
  try {
    const raw = await AsyncStorage.getItem(`${STORAGE_PREFIX}${propertyId}`);
    if (raw) {
      const parsed: Machine[] = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memoryCache[propertyId] = parsed;
        notifyListeners();
        return parsed;
      }
    }
  } catch (err) {
    console.warn(`[InventoryStore] Failed loading inventory for ${propertyId}:`, err);
  }

  // Only fallback to seed if memoryCache was not already populated
  if (!memoryCache[propertyId]) {
    const seed = Object.values(INVENTORY_SCENARIOS).find((p) => p.propertyId === propertyId);
    memoryCache[propertyId] = seed ? [...seed.machines] : [];
  }
  return memoryCache[propertyId];
}

/**
 * Synchronous getter: returns current machines in memory cache for the property,
 * falling back to scenario seed data if cache not yet populated.
 */
export function getMachinesForProperty(propertyId: string): Machine[] {
  if (memoryCache[propertyId]) {
    return memoryCache[propertyId];
  }

  const seed = Object.values(INVENTORY_SCENARIOS).find((p) => p.propertyId === propertyId);
  const list = seed ? [...seed.machines] : [];
  memoryCache[propertyId] = list;

  if (!initializedProperties.has(propertyId)) {
    initPropertyInventory(propertyId).catch(() => {});
  }
  return list;
}

// Connect resolver with mockData module
registerCustomMachinesResolver(getMachinesForProperty);
registerScenarioChangeCallback(() => {
  notifyListeners();
});

/**
 * Saves machine list to both memory cache and persistent AsyncStorage.
 */
async function persistMachines(propertyId: string, machines: Machine[]): Promise<boolean> {
  initializedProperties.add(propertyId);
  memoryCache[propertyId] = machines;
  notifyListeners();
  try {
    await AsyncStorage.setItem(`${STORAGE_PREFIX}${propertyId}`, JSON.stringify(machines));
    return true;
  } catch (err) {
    console.error(`[InventoryStore] Failed persisting inventory for ${propertyId}:`, err);
    return false;
  }
}

// ─── CRUD Operations ──────────────────────────────────────────────────────────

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
 * Adds a new machine with a unique, stable internal ID.
 */
export async function addMachineToProperty(
  propertyId: string,
  input: MachineInput
): Promise<MutationResult> {
  const trimmedLabel = input.label.trim();
  const trimmedLocation = input.location.trim();

  // 1. Validation: required fields
  if (!trimmedLabel) {
    return { success: false, error: 'Machine display name is required.' };
  }
  if (!trimmedLocation) {
    return { success: false, error: 'Floor / Room location is required.' };
  }

  const existing = getMachinesForProperty(propertyId);

  // 2. Validation: prevent duplicate display labels within the same property
  const duplicateLabel = existing.some(
    (m) => m.label.trim().toLowerCase() === trimmedLabel.toLowerCase()
  );
  if (duplicateLabel) {
    return {
      success: false,
      error: `A machine named "${trimmedLabel}" already exists in this property. Please use a unique name.`,
    };
  }

  // 3. Validation: prevent duplicate slot assignment in the room illustration
  const cleanSlot = input.slotId?.trim();
  if (cleanSlot) {
    const slotTaken = existing.find((m) => m.slotId === cleanSlot);
    if (slotTaken) {
      return {
        success: false,
        error: `Slot ${cleanSlot} is already assigned to "${slotTaken.label}". Select a free slot or choose "Annex / List only".`,
      };
    }
  }

  // 4. Generate unique, stable internal machine ID (do not use index or label)
  const cleanPropKey = propertyId.replace(/^prop-/, '');
  const timestamp = Date.now().toString(36);
  const randomSuffix = Math.random().toString(36).substring(2, 6);
  const uniqueId = `${cleanPropKey}-wm-${timestamp}-${randomSuffix}`;

  const newMachine: Machine = {
    id: uniqueId,
    label: trimmedLabel,
    location: trimmedLocation,
    status: input.status,
    slotId: cleanSlot || undefined,
    cycles: WASH_CYCLES,
    lastServiced: input.lastServiced?.trim() || 'Just Added',
  };

  const updated = [...existing, newMachine];
  const saved = await persistMachines(propertyId, updated);

  if (!saved) {
    return { success: false, error: 'Could not save to local storage. Please try again.' };
  }

  return { success: true, machine: newMachine };
}

/**
 * Updates an existing machine's details.
 */
export async function updateMachineInProperty(
  propertyId: string,
  machineId: string,
  input: Partial<MachineInput>
): Promise<MutationResult> {
  const existing = getMachinesForProperty(propertyId);
  const targetIndex = existing.findIndex((m) => m.id === machineId);

  if (targetIndex === -1) {
    return { success: false, error: 'Machine not found in this property.' };
  }

  const target = existing[targetIndex];

  // Validate label uniqueness if label is being updated
  if (input.label !== undefined) {
    const trimmedLabel = input.label.trim();
    if (!trimmedLabel) {
      return { success: false, error: 'Machine display name cannot be empty.' };
    }
    const duplicate = existing.some(
      (m) => m.id !== machineId && m.label.trim().toLowerCase() === trimmedLabel.toLowerCase()
    );
    if (duplicate) {
      return {
        success: false,
        error: `Another machine named "${trimmedLabel}" already exists in this property.`,
      };
    }
  }

  // Validate slot uniqueness if slot is being updated
  if (input.slotId !== undefined) {
    const cleanSlot = input.slotId?.trim();
    if (cleanSlot) {
      const slotTaken = existing.find((m) => m.id !== machineId && m.slotId === cleanSlot);
      if (slotTaken) {
        return {
          success: false,
          error: `Slot ${cleanSlot} is already assigned to "${slotTaken.label}".`,
        };
      }
    }
  }

  const updatedMachine: Machine = {
    ...target,
    label: input.label !== undefined ? input.label.trim() : target.label,
    location: input.location !== undefined ? input.location.trim() : target.location,
    status: input.status !== undefined ? input.status : target.status,
    slotId: input.slotId !== undefined ? (input.slotId.trim() || undefined) : target.slotId,
    lastServiced: input.lastServiced !== undefined ? input.lastServiced.trim() : target.lastServiced,
  };

  const updated = [...existing];
  updated[targetIndex] = updatedMachine;
  const saved = await persistMachines(propertyId, updated);

  if (!saved) {
    return { success: false, error: 'Failed updating machine in local storage.' };
  }

  return { success: true, machine: updatedMachine };
}

/**
 * Removes a machine from the property after checking for active sessions.
 */
export async function removeMachineFromProperty(
  propertyId: string,
  machineId: string
): Promise<{ success: boolean; error?: string }> {
  const existing = getMachinesForProperty(propertyId);
  const target = existing.find((m) => m.id === machineId);

  if (!target) {
    return { success: false, error: 'Machine not found.' };
  }

  // Active session protection
  const activeSession = getActiveSession();
  if (activeSession && activeSession.machineId === machineId) {
    return {
      success: false,
      error: `Cannot remove "${target.label}": it has an active wash session (${activeSession.cycleLabel}) in progress. Wait for the session to finish or resolve it before removing.`,
    };
  }

  const filtered = existing.filter((m) => m.id !== machineId);
  const saved = await persistMachines(propertyId, filtered);

  if (!saved) {
    return { success: false, error: 'Failed removing machine from storage.' };
  }

  return { success: true };
}

/**
 * Starts a wash session on a machine: updates machine status to occupied in inventory,
 * creates the active session, persists to AsyncStorage, and notifies subscribers.
 */
export async function startMachineSession(
  propertyId: string,
  machineId: string,
  cycleName: string,
  durationMinutes: number
): Promise<MutationResult> {
  const machines = getMachinesForProperty(propertyId);
  const target = machines.find((m) => m.id === machineId);

  if (!target) {
    return { success: false, error: 'Machine not found.' };
  }

  // Guard: Only available machines can be started
  if (target.status !== 'available') {
    return {
      success: false,
      error: `Machine "${target.label}" is currently ${target.status === 'occupied' ? 'in use' : 'out of service'}.`,
    };
  }

  // Guard: Prevent duplicate active sessions if one is already running in memory
  // or persisted for this resident
  const existingSession = getActiveSession();
  if (existingSession) {
    if (existingSession.machineId === machineId) {
      return {
        success: false,
        error: `A wash session is already running on "${target.label}".`,
      };
    }
    return {
      success: false,
      error: `You already have an active wash session running on "${existingSession.machineName}". Complete it before starting another machine.`,
    };
  }

  // Also check persisted storage in case an unresolved session exists
  try {
    const rawStored = await AsyncStorage.getItem(SESSION_STORAGE_KEY);
    if (rawStored) {
      const storedSession: ActiveSession = JSON.parse(rawStored);
      const profile = await getMockProfile();
      const currentEmail = profile?.email?.trim().toLowerCase() || '';
      if (!storedSession.userEmail || !currentEmail || storedSession.userEmail === currentEmail) {
        return {
          success: false,
          error: `You have an unresolved active wash session on "${storedSession.machineName}". Please resume and complete it before starting a new wash.`,
        };
      }
    }
  } catch (err) {
    console.warn('[InventoryStore] Error verifying persisted session:', err);
  }

  const endsAtDate = new Date(Date.now() + durationMinutes * 60 * 1000);
  const endsAtStr = endsAtDate.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });

  const updatedMachines = machines.map((m) => {
    if (m.id === machineId) {
      return {
        ...m,
        status: 'occupied' as MachineStatus,
        occupiedBy: 'You',
        endsAt: endsAtStr,
        remainingMinutes: durationMinutes,
      };
    }
    return m;
  });

  const saved = await persistMachines(propertyId, updatedMachines);
  if (!saved) {
    return { success: false, error: 'Failed updating machine status in storage.' };
  }

  // Capture logged-in resident email to enforce account-bound session isolation
  const profile = await getMockProfile();
  const userEmail = profile?.email?.trim().toLowerCase() || '';

  const newSession: ActiveSession = {
    machineId: target.id,
    machineName: target.label,
    cycleLabel: cycleName,
    startedAt: new Date().toISOString(),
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
    console.warn('[InventoryStore] Failed persisting active session:', err);
  }

  notifyListeners();
  return { success: true, machine: updatedMachines.find((m) => m.id === machineId) };
}

/**
 * Ends the active session: marks the associated machine in inventory as available,
 * clears the active session from storage and memory, and notifies subscribers.
 */
export async function endActiveSession(propertyId?: string): Promise<boolean> {
  const session = getActiveSession();
  if (!session) return true;

  const resolvedPropId = propertyId || session.propertyId || 'prop-green-nest';
  const machines = getMachinesForProperty(resolvedPropId);
  const target = machines.find((m) => m.id === session.machineId);

  if (target) {
    const updatedMachines = machines.map((m) => {
      if (m.id === session.machineId) {
        const { occupiedBy, endsAt, remainingMinutes, ...rest } = m;
        return {
          ...rest,
          status: 'available' as MachineStatus,
        };
      }
      return m;
    });
    await persistMachines(resolvedPropId, updatedMachines);
  }

  // Record session in property history
  try {
    const historyEntry: CompletedSession = {
      // Stable ID: derived from session identity so repeated calls produce the same key,
      // allowing addSessionToHistory to deduplicate if endActiveSession is called twice.
      id: `hist-${session.machineId}-${session.startedAt}`,
      machineId: session.machineId,
      machineName: session.machineName,
      cycleLabel: session.cycleLabel,
      startedAt: session.startedAt,
      completedAt: new Date().toISOString(),
      totalMinutes: session.totalMinutes,
      propertyId: resolvedPropId,
    };
    await addSessionToHistory(historyEntry);
  } catch (err) {
    console.warn('[InventoryStore] Error logging session to history:', err);
  }

  setActiveSession(null);
  try {
    await AsyncStorage.removeItem(SESSION_STORAGE_KEY);
  } catch (err) {
    console.warn('[InventoryStore] Failed removing active session from storage:', err);
  }

  notifyListeners();
  return true;
}

/**
 * Resets a property's inventory back to its scenario seed default.
 */
export async function resetPropertyToSeed(propertyId: string): Promise<Machine[]> {
  try {
    await AsyncStorage.removeItem(`${STORAGE_PREFIX}${propertyId}`);
  } catch (err) {
    console.warn(`[InventoryStore] Failed removing storage for ${propertyId}:`, err);
  }

  const seed = Object.values(INVENTORY_SCENARIOS).find((p) => p.propertyId === propertyId);
  const defaultList = seed ? [...seed.machines] : [];
  memoryCache[propertyId] = defaultList;

  const activeSession = getActiveSession();
  if (activeSession && activeSession.propertyId === propertyId) {
    if (propertyId === 'prop-green-nest') {
      // Generate a fresh mock session with current timestamps (not module-load-time stale ones)
      const freshMock = makeMockActiveSession();
      setActiveSession(freshMock);
      AsyncStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(freshMock)).catch(() => {});
    } else {
      setActiveSession(null);
      AsyncStorage.removeItem(SESSION_STORAGE_KEY).catch(() => {});
    }
  }

  notifyListeners();
  return defaultList;
}
