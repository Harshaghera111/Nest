/**
 * src/hooks/useSessionHistory.ts
 * Subscribe to property-scoped wash session history from Supabase with an
 * offline cache fallback.
 */

import { useEffect, useSyncExternalStore } from 'react';

import {
  getSessionHistory,
  getSessionHistorySnapshot,
  subscribeSessionHistory,
  type SessionHistorySnapshot,
} from '@/store/sessionHistoryStore';

export function useSessionHistory(
  propertyId: string | null | undefined,
): SessionHistorySnapshot {
  const pid = propertyId ?? '';

  const snapshot = useSyncExternalStore(
    subscribeSessionHistory,
    () => getSessionHistorySnapshot(pid),
    () => getSessionHistorySnapshot(pid),
  );

  useEffect(() => {
    if (pid) {
      getSessionHistory(pid).catch(() => {});
    }
  }, [pid]);

  return snapshot;
}
