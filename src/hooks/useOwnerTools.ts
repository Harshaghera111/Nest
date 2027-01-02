/**
 * src/hooks/useOwnerTools.ts
 * Shared server-backed snapshot for owner/admin management screens.
 *
 * Loads members, invites, and active wash sessions from Supabase, refreshes
 * automatically after realtime property events, and exposes manual refresh for
 * pull-to-refresh and mutation follow-ups.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { useRealtimeState } from '@/hooks/useActiveProperty';
import {
  fetchOwnerToolsSnapshot,
  type OwnerToolsSnapshot,
} from '@/store/propertyAdminStore';

export type OwnerToolsHookState = {
  snapshot: OwnerToolsSnapshot | null;
  error: string | null;
  loading: boolean;
  refreshing: boolean;
  refresh: () => Promise<void>;
  refreshSilent: () => Promise<void>;
};

export function useOwnerTools(
  propertyId: string | null | undefined,
  enabled: boolean,
): OwnerToolsHookState {
  const pid = propertyId ?? '';
  const realtime = useRealtimeState();

  const [snapshotState, setSnapshotState] = useState<{
    propertyId: string;
    data: OwnerToolsSnapshot;
  } | null>(null);
  const [errorState, setErrorState] = useState<{
    propertyId: string;
    message: string;
  } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const requestIdRef = useRef(0);

  const load = useCallback(
    async (silent: boolean) => {
      if (!pid || !enabled) return;
      const requestId = ++requestIdRef.current;
      if (!silent) setRefreshing(true);
      try {
        const result = await fetchOwnerToolsSnapshot(pid);
        if (requestId !== requestIdRef.current) return;
        if (result.success) {
          setSnapshotState({ propertyId: pid, data: result.snapshot });
          setErrorState(null);
        } else {
          setErrorState({ propertyId: pid, message: result.message });
        }
      } catch {
        if (requestId !== requestIdRef.current) return;
        setErrorState({
          propertyId: pid,
          message: 'Could not load property data. Please try again.',
        });
      } finally {
        if (requestId === requestIdRef.current && !silent) setRefreshing(false);
      }
    },
    [pid, enabled],
  );

  // Reload whenever the screen gains focus (including tab switches) and when
  // the active property changes.
  useFocusEffect(
    useCallback(() => {
      load(true).catch(() => {});
    }, [load]),
  );

  // Realtime events invalidate members / active sessions; refresh quietly.
  useEffect(() => {
    if (!realtime.lastEventAt || !pid || !enabled) return;
    const timer = setTimeout(() => {
      load(true).catch(() => {});
    }, 0);
    return () => clearTimeout(timer);
  }, [realtime.lastEventAt, pid, enabled, load]);

  const snapshot = snapshotState?.propertyId === pid ? snapshotState.data : null;
  const error = errorState?.propertyId === pid ? errorState.message : null;

  const refresh = useCallback(async () => {
    await load(false);
  }, [load]);

  const refreshSilent = useCallback(async () => {
    await load(true);
  }, [load]);

  return {
    snapshot,
    error,
    loading: enabled && !snapshot && !error,
    refreshing,
    refresh,
    refreshSilent,
  };
}
