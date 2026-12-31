/**
 * src/store/sessionHistoryStore.ts
 * Manages persistent completed wash session history scoped by propertyId.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export type CompletedSession = {
  id: string;
  machineId: string;
  machineName: string;
  cycleLabel: string;
  startedAt: string;
  completedAt: string;
  totalMinutes: number;
  propertyId: string;
};

const HISTORY_PREFIX = '@nest/session_history/';
const MAX_HISTORY_PER_PROPERTY = 20;

// In-memory cache for synchronous component renders
const historyCache: Record<string, CompletedSession[]> = {};

/**
 * Initializes and retrieves completed session history from storage for a given property.
 */
export async function getSessionHistory(propertyId: string): Promise<CompletedSession[]> {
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
    console.warn(`[SessionHistoryStore] Failed loading history for ${propertyId}:`, err);
  }
  if (!historyCache[propertyId]) {
    historyCache[propertyId] = [];
  }
  return historyCache[propertyId];
}

/**
 * Returns cached session history synchronously.
 */
export function getCachedSessionHistory(propertyId: string): CompletedSession[] {
  return historyCache[propertyId] ?? [];
}

/**
 * Persists a newly completed session to history.
 */
export async function addSessionToHistory(session: CompletedSession): Promise<void> {
  const propertyId = session.propertyId;
  const current = await getSessionHistory(propertyId);
  const deduped = current.filter((s) => s.id !== session.id);
  const updated = [session, ...deduped].slice(0, MAX_HISTORY_PER_PROPERTY);
  historyCache[propertyId] = updated;

  try {
    await AsyncStorage.setItem(`${HISTORY_PREFIX}${propertyId}`, JSON.stringify(updated));
  } catch (err) {
    console.warn(`[SessionHistoryStore] Failed saving history for ${propertyId}:`, err);
  }
}

