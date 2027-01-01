/**
 * mockData.ts
 * Shared app types, wash-cycle definitions, and developer-only seed scenarios.
 *
 * NOTE (Phase 3): Production screens read properties, machines, and wash
 * sessions from Supabase through src/store/inventoryStore.ts and
 * src/store/workspaceStore.ts. The INVENTORY_SCENARIOS below are retained only
 * as developer reference data and are no longer the source of truth.
 */

// === Types ===

export type MachineStatus = 'available' | 'occupied' | 'maintenance';

export type WashCycle = {
  name: string;
  duration: number;
  icon: string;
};

export type Machine = {
  id: string;
  code?: string; // Stable per-property machine code from Supabase (e.g. 'M1')
  label: string;
  location: string;
  status: MachineStatus;
  slotId?: string; // Optional illustration hotspot slot: 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6'
  occupiedBy?: string;
  endsAt?: string;
  remainingMinutes?: number;
  cycles: WashCycle[];
  lastServiced?: string;
};

export type DryingSpaceStatus = 'available' | 'occupied';

export type DryingSpace = {
  id: string;
  label: string;
  location: string;
  status: DryingSpaceStatus;
  occupiedBy?: string;
  freesAt?: string;
};

export type ActivityItem = {
  id: string;
  residentName: string;
  action: string;
  time: string;
  isYou: boolean;
  icon: string;
};

export type ActiveSession = {
  sessionId?: string; // Supabase wash_sessions.id (UUID)
  machineId: string;
  machineName: string;
  cycleLabel: string;
  startedAt: string;
  totalMinutes: number;
  elapsedMinutes: number;
  stage: 'Wash' | 'Rinse' | 'Spin' | 'Done';
  propertyId?: string;
  userEmail?: string;
};

// === Wash Cycles ===

export const WASH_CYCLES: WashCycle[] = [
  { name: 'Quick Wash', duration: 30, icon: 'flash' },
  { name: 'Delicate', duration: 40, icon: 'flower' },
  { name: 'Normal', duration: 55, icon: 'shirt' },
  { name: 'Heavy Duty', duration: 75, icon: 'basket' },
];

// === Property Inventory Types & Scenarios ===

export type PropertyInventory = {
  propertyId: string;
  propertyName: string;
  location: string;
  machines: Machine[];
};

export type InventoryScenarioKey =
  | 'default'   // 2 machines (Green Nest PG - Normal App Default)
  | 'single'    // 1 machine
  | 'pair'      // 2 machines
  | 'trio'      // 3 machines
  | 'standard'  // 6 machines
  | 'eight'     // 8 machines
  | 'ten'       // 10 machines
  | 'empty';    // 0 machines

// === Standard Default Machines (Green Nest PG: 2 machines, matching typical PG) ===

export const DEFAULT_MACHINES: Machine[] = [
  { id: 'M1', label: 'Machine 1', location: 'Ground Floor', status: 'available', slotId: 'M1', cycles: WASH_CYCLES, lastServiced: 'Oct 21' },
  { id: 'M2', label: 'Machine 2', location: 'Ground Floor', status: 'occupied', occupiedBy: 'Riya', endsAt: '5:23 PM', remainingMinutes: 18, slotId: 'M2', cycles: WASH_CYCLES, lastServiced: 'Oct 15' },
];

export const SIX_MACHINES: Machine[] = [
  { id: 'M1', label: 'Machine 1', location: 'Ground Floor', status: 'available', slotId: 'M1', cycles: WASH_CYCLES, lastServiced: 'Oct 21' },
  { id: 'M2', label: 'Machine 2', location: 'Ground Floor', status: 'available', slotId: 'M2', cycles: WASH_CYCLES, lastServiced: 'Oct 18' },
  { id: 'M3', label: 'Machine 3', location: 'Ground Floor', status: 'available', slotId: 'M3', cycles: WASH_CYCLES, lastServiced: 'Oct 22' },
  { id: 'M4', label: 'Machine 4', location: 'Ground Floor', status: 'occupied', occupiedBy: 'Riya', endsAt: '5:23 PM', remainingMinutes: 18, cycles: WASH_CYCLES, lastServiced: 'Oct 15' },
  { id: 'M5', label: 'Machine 5', location: 'Ground Floor', status: 'occupied', occupiedBy: 'Arjun', endsAt: '5:45 PM', remainingMinutes: 40, cycles: WASH_CYCLES, lastServiced: 'Oct 10' },
  { id: 'M6', label: 'Machine 6', location: 'Ground Floor', status: 'maintenance', cycles: WASH_CYCLES, lastServiced: 'Oct 12' },
];

// Backwards-compatible export
export const MACHINES: Machine[] = DEFAULT_MACHINES;

// === Property-Scoped Scenarios (1, 2, 3, 6, 8, 10, and 0 machines) ===

export const INVENTORY_SCENARIOS: Record<InventoryScenarioKey, PropertyInventory> = {
  // Normal app inventory (Default: 2 machines)
  default: {
    propertyId: 'prop-green-nest',
    propertyName: 'Green Nest PG',
    location: 'Ground Floor',
    machines: DEFAULT_MACHINES,
  },

  // Scenario 1: 1 machine
  single: {
    propertyId: 'prop-sunrise-studio',
    propertyName: 'Sunrise Studio PG',
    location: 'Floor 1',
    machines: [
      {
        id: 'SUN-1',
        label: 'Washer 1',
        location: 'Floor 1',
        status: 'available',
        slotId: 'M1',
        cycles: WASH_CYCLES,
        lastServiced: 'Oct 24',
      },
    ],
  },

  // Scenario 2: 2 machines
  pair: {
    propertyId: 'prop-maple-nest',
    propertyName: 'Maple Nest PG',
    location: 'Ground Floor',
    machines: [
      {
        id: 'MAPLE-W1',
        label: 'Washer 1',
        location: 'Ground Floor',
        status: 'available',
        slotId: 'M1',
        cycles: WASH_CYCLES,
        lastServiced: 'Oct 25',
      },
      {
        id: 'MAPLE-W2',
        label: 'Washer 2',
        location: 'Ground Floor',
        status: 'occupied',
        occupiedBy: 'Riya',
        endsAt: '5:23 PM',
        remainingMinutes: 18,
        slotId: 'M2',
        cycles: WASH_CYCLES,
        lastServiced: 'Oct 23',
      },
    ],
  },

  // Scenario 3: 3 machines
  trio: {
    propertyId: 'prop-oak-residence',
    propertyName: 'Oak Residence',
    location: 'Ground Floor',
    machines: [
      {
        id: 'OAK-W1',
        label: 'Washer 1',
        location: 'Ground Floor',
        status: 'available',
        slotId: 'M1',
        cycles: WASH_CYCLES,
        lastServiced: 'Oct 20',
      },
      {
        id: 'OAK-W2',
        label: 'Washer 2',
        location: 'Ground Floor',
        status: 'occupied',
        occupiedBy: 'Maya',
        endsAt: '4:15 PM',
        remainingMinutes: 25,
        slotId: 'M2',
        cycles: WASH_CYCLES,
        lastServiced: 'Oct 19',
      },
      {
        id: 'OAK-W3',
        label: 'Washer 3',
        location: 'Ground Floor',
        status: 'maintenance',
        slotId: 'M3',
        cycles: WASH_CYCLES,
        lastServiced: 'Oct 14',
      },
    ],
  },

  // Scenario 4: 6 machines (3 in room, 3 in annex)
  standard: {
    propertyId: 'prop-metro-annex',
    propertyName: 'Metro Annex PG',
    location: 'Ground Floor',
    machines: SIX_MACHINES,
  },

  // Scenario 4: 8 machines (6 in illustrated room, 2 in separate annex/list)
  eight: {
    propertyId: 'prop-metro-coliving',
    propertyName: 'Metro Co-Living',
    location: 'Laundry Bay',
    machines: [
      { id: 'MET-1', label: 'Washer 1', location: 'Laundry Bay', status: 'available', slotId: 'M1', cycles: WASH_CYCLES, lastServiced: 'Oct 22' },
      { id: 'MET-2', label: 'Washer 2', location: 'Laundry Bay', status: 'available', slotId: 'M2', cycles: WASH_CYCLES, lastServiced: 'Oct 21' },
      { id: 'MET-3', label: 'Washer 3', location: 'Laundry Bay', status: 'occupied', occupiedBy: 'Dev', endsAt: '6:10 PM', remainingMinutes: 12, slotId: 'M3', cycles: WASH_CYCLES, lastServiced: 'Oct 18' },
      { id: 'MET-4', label: 'Washer 4', location: 'Laundry Bay', status: 'occupied', occupiedBy: 'Ananya', endsAt: '6:33 PM', remainingMinutes: 35, slotId: 'M4', cycles: WASH_CYCLES, lastServiced: 'Oct 15' },
      { id: 'MET-5', label: 'Washer 5', location: 'Laundry Bay', status: 'available', slotId: 'M5', cycles: WASH_CYCLES, lastServiced: 'Oct 23' },
      { id: 'MET-6', label: 'Washer 6', location: 'Laundry Bay', status: 'maintenance', slotId: 'M6', cycles: WASH_CYCLES, lastServiced: 'Oct 11' },
      // Annex / additional machines without mapped room slots:
      { id: 'MET-7', label: 'Washer 7 (Annex)', location: 'Laundry Bay North', status: 'available', cycles: WASH_CYCLES, lastServiced: 'Oct 20' },
      { id: 'MET-8', label: 'Washer 8 (Heavy Load)', location: 'Laundry Bay South', status: 'occupied', occupiedBy: 'Karan', endsAt: '6:48 PM', remainingMinutes: 50, cycles: WASH_CYCLES, lastServiced: 'Oct 16' },
    ],
  },

  // Scenario 5: 10 machines (6 in illustrated room, 4 in wing annexes/list)
  ten: {
    propertyId: 'prop-grand-towers',
    propertyName: 'Grand Nest Towers',
    location: 'Central Laundry',
    machines: [
      { id: 'GRD-01', label: 'Washer 1', location: 'Central Laundry', status: 'available', slotId: 'M1', cycles: WASH_CYCLES, lastServiced: 'Oct 25' },
      { id: 'GRD-02', label: 'Washer 2', location: 'Central Laundry', status: 'occupied', occupiedBy: 'Neha', endsAt: '5:45 PM', remainingMinutes: 15, slotId: 'M2', cycles: WASH_CYCLES, lastServiced: 'Oct 20' },
      { id: 'GRD-03', label: 'Washer 3', location: 'Central Laundry', status: 'available', slotId: 'M3', cycles: WASH_CYCLES, lastServiced: 'Oct 22' },
      { id: 'GRD-04', label: 'Washer 4', location: 'Central Laundry', status: 'available', slotId: 'M4', cycles: WASH_CYCLES, lastServiced: 'Oct 24' },
      { id: 'GRD-05', label: 'Washer 5', location: 'Central Laundry', status: 'maintenance', slotId: 'M5', cycles: WASH_CYCLES, lastServiced: 'Oct 13' },
      { id: 'GRD-06', label: 'Washer 6', location: 'Central Laundry', status: 'occupied', occupiedBy: 'Sameer', endsAt: '6:12 PM', remainingMinutes: 42, slotId: 'M6', cycles: WASH_CYCLES, lastServiced: 'Oct 17' },
      // Additional wing machines:
      { id: 'GRD-07', label: 'Washer 7 (Delicates)', location: 'East Wing', status: 'available', cycles: WASH_CYCLES, lastServiced: 'Oct 23' },
      { id: 'GRD-08', label: 'Washer 8 (Express)', location: 'East Wing', status: 'available', cycles: WASH_CYCLES, lastServiced: 'Oct 24' },
      { id: 'GRD-09', label: 'Washer 9 (Heavy Duty)', location: 'West Wing', status: 'occupied', occupiedBy: 'Tanvi', endsAt: '5:58 PM', remainingMinutes: 28, cycles: WASH_CYCLES, lastServiced: 'Oct 19' },
      { id: 'GRD-10', label: 'Washer 10 (Service Bay)', location: 'West Wing', status: 'maintenance', cycles: WASH_CYCLES, lastServiced: 'Oct 10' },
    ],
  },

  // Scenario 6: Empty inventory (0 machines)
  empty: {
    propertyId: 'prop-nest-annex',
    propertyName: 'Nest Annex',
    location: 'Basement Bay',
    machines: [],
  },
};

// === Active Inventory State (Default is 'default') ===

let currentScenarioKey: InventoryScenarioKey = 'default';
let scenarioChangeCallback: (() => void) | null = null;

export function registerScenarioChangeCallback(cb: () => void): void {
  scenarioChangeCallback = cb;
}

export function getActiveScenarioKey(): InventoryScenarioKey {
  return currentScenarioKey;
}

export function setActiveScenarioKey(key: InventoryScenarioKey): void {
  currentScenarioKey = key;
  scenarioChangeCallback?.();
}

let customMachinesResolver: ((propertyId: string) => Machine[]) | null = null;

export function registerCustomMachinesResolver(fn: (propertyId: string) => Machine[]): void {
  customMachinesResolver = fn;
}

export function getInventoryForScenario(key: InventoryScenarioKey): PropertyInventory {
  const base = INVENTORY_SCENARIOS[key] ?? INVENTORY_SCENARIOS.default;
  if (customMachinesResolver) {
    return {
      ...base,
      machines: customMachinesResolver(base.propertyId),
    };
  }
  return base;
}

export function getActiveInventory(): PropertyInventory {
  return getInventoryForScenario(currentScenarioKey);
}

export function getActiveMachines(): Machine[] {
  return getActiveInventory().machines;
}

// === Drying Spaces ===

export const DRYING_SPACES: DryingSpace[] = [
  { id: 'D1', label: 'R1', location: 'Terrace Row A', status: 'available' },
  { id: 'D2', label: 'R2', location: 'Terrace Row A', status: 'available' },
  { id: 'D3', label: 'R3', location: 'Terrace Row A', status: 'available' },
  { id: 'D4', label: 'R4', location: 'Terrace Row A', status: 'available' },
  { id: 'D5', label: 'R5', location: 'Terrace Row A', status: 'available' },
  { id: 'D6', label: 'R6', location: 'Terrace Row B', status: 'occupied', occupiedBy: 'Priya', freesAt: '7:00 PM' },
  { id: 'D7', label: 'R7', location: 'Terrace Row B', status: 'occupied', occupiedBy: 'Kabir', freesAt: '8:30 PM' },
  { id: 'D8', label: 'R8', location: 'Terrace Row B', status: 'occupied', occupiedBy: 'Meera', freesAt: '6:30 PM' },
];

// === Activity Feed ===

export const ACTIVITIES: ActivityItem[] = [
  { id: 'A1', residentName: 'Riya', action: 'Wash ends at Machine 4', time: '5:23 PM today', isYou: false, icon: 'bubble' },
  { id: 'A2', residentName: 'You', action: 'Machine 2 — Reserved', time: '6:00 PM today', isYou: true, icon: 'clock' },
  { id: 'A3', residentName: 'Arjun', action: 'Wash ends at Machine 5', time: '5:45 PM today', isYou: false, icon: 'calendar' },
];

// === Resident Info ===

export const RESIDENT = {
  name: 'Harsh',
  property: 'Green Nest PG',
  block: 'Block A · Room 204',
};

// === Active Session State & Timing Calculation ===

/**
 * Returns a fresh mock session for dev/reset purposes.
 * Called as a function so startedAt is always relative to NOW,
 * never a stale timestamp from module-load time.
 */
export function makeMockActiveSession(): ActiveSession {
  return {
    machineId: 'M2',
    machineName: 'Machine 2',
    cycleLabel: 'Normal Wash',
    startedAt: new Date(Date.now() - 22 * 60 * 1000).toISOString(),
    totalMinutes: 55,
    elapsedMinutes: 0,  // will be recomputed by computeSessionTiming on read
    stage: 'Wash',      // will be recomputed by computeSessionTiming on read
    propertyId: 'prop-green-nest',
  };
}

/**
 * @deprecated Use makeMockActiveSession() for fresh timestamps.
 * Kept for backward compatibility with resetPropertyToSeed imports.
 */
export const MOCK_ACTIVE_SESSION: ActiveSession | null = null;

let currentActiveSession: ActiveSession | null = null;

/**
 * Computes elapsed minutes and cycle stage based on wall-clock time (`startedAt`).
 * Never automatically marks machine as available or terminates the session.
 */
export function computeSessionTiming(session: ActiveSession): ActiveSession {
  if (!session.startedAt) return session;

  const startTime = new Date(session.startedAt).getTime();
  const now = Date.now();
  const elapsedRealMs = Math.max(0, now - startTime);
  const elapsedMinutes = Math.floor(elapsedRealMs / 60000);
  const totalMinutes = session.totalMinutes || 1;

  // Determine stage based on percentage completed
  const progressRatio = Math.min(elapsedMinutes / totalMinutes, 1);
  let stage: ActiveSession['stage'] = 'Wash';
  if (progressRatio >= 1) {
    stage = 'Done';
  } else if (progressRatio >= 0.75) {
    stage = 'Spin';
  } else if (progressRatio >= 0.45) {
    stage = 'Rinse';
  } else {
    stage = 'Wash';
  }

  return {
    ...session,
    elapsedMinutes,
    stage,
  };
}

export function getActiveSession(propertyId?: string): ActiveSession | null {
  if (!currentActiveSession) return null;
  if (propertyId && currentActiveSession.propertyId && currentActiveSession.propertyId !== propertyId) {
    return null;
  }
  return computeSessionTiming(currentActiveSession);
}

export function setActiveSession(session: ActiveSession | null): void {
  // Store only the raw session data (startedAt, totalMinutes are the source of truth).
  // Do NOT run computeSessionTiming here — elapsedMinutes and stage are derived on read
  // by getActiveSession(), ensuring they always reflect the current wall-clock time.
  currentActiveSession = session;
}

// === Helpers ===

/**
 * Resolves a machine by its stable unique ID within the active property inventory
 * (or within a specified property ID). Never combines inventories across properties.
 */
export function getMachineById(id: string, propertyId?: string): Machine | undefined {
  if (propertyId) {
    if (customMachinesResolver) {
      const live = customMachinesResolver(propertyId);
      const found = live.find((m) => m.id === id);
      if (found) return found;
    }
    const prop = Object.values(INVENTORY_SCENARIOS).find((p) => p.propertyId === propertyId);
    return prop?.machines.find((m) => m.id === id);
  }
  return getActiveMachines().find((m) => m.id === id);
}

export function getDryingSpaceById(id: string): DryingSpace | undefined {
  return DRYING_SPACES.find(d => d.id === id);
}

export function getAvailableMachineCount(machinesList?: Machine[]): number {
  const list = machinesList ?? getActiveMachines();
  return list.filter(m => m.status === 'available').length;
}

export function getAvailableDryingCount(): number {
  return DRYING_SPACES.filter(d => d.status === 'available').length;
}

