/**
 * src/store/sessionHistoryStore.ts
 * Property-scoped completed wash session history.
 *
 * Source of truth: Supabase public.wash_sessions (completed rows for the
 * active property). AsyncStorage is used only as an offline/error cache.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type CompletedSession = {
  id: string;
  machineId: string;
  machineName: string;
  cycleLabel: string;
  startedAt: string;
  completedAt: string;
  totalMinutes: number;
  propertyId: string;
  userId?: string;
  isOwn?: boolean;
  machineCode?: string;
};

export type HistoryLoadStatus = 'idle' | 'loading' | 'ready' | 'error';

const HISTORY_PREFIX = '@nest/session_history/';
const MAX_HISTORY_PER_PROPERTY = 100;

// In-memory cache for instant renders and offline fallback
const historyCache: Record<string, CompletedSession[]> = {};
const statusCache: Record<string, HistoryLoadStatus> = {};
const errorCache: Record<string, string | undefined> = {};

type HistoryListener = () => void;
const listeners = new Set<HistoryListener>();

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (err) {
      console.warn('Error in history listener:', err);
    }
  });
}

export function subscribeSessionHistory(listener: HistoryListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getHistoryStatus(propertyId: string): HistoryLoadStatus {
  return statusCache[propertyId] ?? 'idle';
}

export function getHistoryError(propertyId: string): string | undefined {
  return errorCache[propertyId];
}

function friendlyHistoryError(error: { code?: string; message?: string } | null): string {
  const code = error?.code || '';
  const message = (error?.message || '').toLowerCase();

  if (code === '42P01' || code === 'PGRST205' || message.includes('does not exist')) {
    return 'Session history tables are not available on the server yet. Apply the database migrations in Supabase.';
  }
  if (message.includes('failed to fetch') || message.includes('network')) {
    return 'Could not reach the server. Showing saved history.';
  }
  if (message.includes('authentication') || message.includes('jwt')) {
    return 'Your session has expired. Please sign in again.';
  }
  return error?.message || 'Could not load session history.';
}

async function readCachedHistory(propertyId: string): Promise<CompletedSession[]> {
  if (historyCache[propertyId]) return historyCache[propertyId];
  try {
    const raw = await AsyncStorage.getItem(`${HISTORY_PREFIX}${propertyId}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        historyCache[propertyId] = parsed;
        return parsed;
      }
    }
  } catch (err) {
    console.warn(`[SessionHistoryStore] Failed reading cached history for ${propertyId}:`, err);
  }
  historyCache[propertyId] = [];
  return [];
}

async function persistHistoryCache(
  propertyId: string,
  items: CompletedSession[],
): Promise<void> {
  historyCache[propertyId] = items;
  try {
    await AsyncStorage.setItem(`${HISTORY_PREFIX}${propertyId}`, JSON.stringify(items));
  } catch (err) {
    console.warn(`[SessionHistoryStore] Failed saving history cache for ${propertyId}:`, err);
  }
}

/**
 * Loads completed wash sessions for a property from Supabase.
 * Falls back to local cache when the network/request fails.
 */
export async function getSessionHistory(propertyId: string): Promise<CompletedSession[]> {
  if (!propertyId) return [];

  if (!isSupabaseConfigured) {
    const cached = await readCachedHistory(propertyId);
    statusCache[propertyId] = 'error';
    errorCache[propertyId] = 'Backend is not configured. Showing saved history.';
    notify();
    return cached;
  }

  statusCache[propertyId] = historyCache[propertyId] ? 'ready' : 'loading';
  errorCache[propertyId] = undefined;
  notify();

  try {
    const { data: authData } = await supabase.auth.getSession();
    const currentUserId = authData.session?.user?.id;

    const { data: rows, error } = await supabase
      .from('wash_sessions')
      .select('id, machine_id, user_id, cycle_name, total_minutes, started_at, completed_at, property_id')
      .eq('property_id', propertyId)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false })
      .limit(MAX_HISTORY_PER_PROPERTY);

    if (error) throw error;

    const { data: machineRows } = await supabase
      .from('machines')
      .select('id, code, name')
      .eq('property_id', propertyId);

    const machineMap = new Map<string, { code?: string; name?: string }>();
    for (const machine of (machineRows || []) as any[]) {
      machineMap.set(String(machine.id), {
        code: machine.code ? String(machine.code) : undefined,
        name: machine.name ? String(machine.name) : undefined,
      });
    }

    const items: CompletedSession[] = ((rows || []) as any[]).map((row) => {
      const machine = machineMap.get(String(row.machine_id));
      return {
        id: String(row.id),
        machineId: String(row.machine_id),
        machineName: machine?.name || machine?.code || 'Machine',
        machineCode: machine?.code,
        cycleLabel: String(row.cycle_name || 'Wash'),
        startedAt: String(row.started_at),
        completedAt: String(row.completed_at || row.started_at),
        totalMinutes: Number(row.total_minutes || 0),
        propertyId: String(row.property_id),
        userId: row.user_id ? String(row.user_id) : undefined,
        isOwn: currentUserId ? String(row.user_id) === currentUserId : undefined,
      };
    });

    await persistHistoryCache(propertyId, items);
    statusCache[propertyId] = 'ready';
    errorCache[propertyId] = undefined;
    notify();
    return items;
  } catch (err: any) {
    const cached = await readCachedHistory(propertyId);
    statusCache[propertyId] = 'error';
    errorCache[propertyId] = friendlyHistoryError({ code: err?.code, message: err?.message });
    notify();
    return cached;
  }
}

/**
 * Returns cached session history synchronously.
 */
export function getCachedSessionHistory(propertyId: string): CompletedSession[] {
  return historyCache[propertyId] ?? [];
}

export type SessionHistorySnapshot = {
  history: CompletedSession[];
  status: HistoryLoadStatus;
  error?: string;
};

const EMPTY_HISTORY: CompletedSession[] = [];
const EMPTY_HISTORY_SNAPSHOT: SessionHistorySnapshot = {
  history: EMPTY_HISTORY,
  status: 'idle',
  error: undefined,
};
const snapshotCache: Record<string, SessionHistorySnapshot> = {};

/**
 * Stable snapshot for useSyncExternalStore consumers.
 */
export function getSessionHistorySnapshot(propertyId: string): SessionHistorySnapshot {
  if (!propertyId) return EMPTY_HISTORY_SNAPSHOT;

  const history = historyCache[propertyId] ?? EMPTY_HISTORY;
  const status = statusCache[propertyId] ?? 'idle';
  const error = errorCache[propertyId];
  const existing = snapshotCache[propertyId];

  if (
    existing &&
    existing.history === history &&
    existing.status === status &&
    existing.error === error
  ) {
    return existing;
  }

  const next: SessionHistorySnapshot = { history, status, error };
  snapshotCache[propertyId] = next;
  return next;
}

/**
 * Updates the local cache after a completed session is recorded server-side.
 * Retained for compatibility; DB writes happen through complete_wash_session.
 */
export async function addSessionToHistory(session: CompletedSession): Promise<void> {
  const propertyId = session.propertyId;
  const current = historyCache[propertyId] ?? (await readCachedHistory(propertyId));
  const deduped = current.filter((s) => s.id !== session.id);
  const updated = [session, ...deduped].slice(0, MAX_HISTORY_PER_PROPERTY);
  await persistHistoryCache(propertyId, updated);
  notify();
}
