/**
 * src/hooks/useActiveProperty.ts
 * Shared hooks for reading the signed-in resident's active property and its
 * server-backed machine inventory.
 */

import { useEffect, useSyncExternalStore } from 'react';

import type { Machine } from '@/data/mockData';
import {
  getInventorySnapshot,
  initPropertyInventory,
  subscribeInventory,
  type InventoryLoadStatus,
} from '@/store/inventoryStore';
import {
  getRealtimeState,
  subscribeRealtime,
  type RealtimeState,
} from '@/store/realtimeStore';
import {
  getWorkspaceState,
  initializeWorkspace,
  subscribeWorkspace,
  type WorkspaceState,
} from '@/store/workspaceStore';

export function useWorkspace(): WorkspaceState {
  const workspace = useSyncExternalStore(
    subscribeWorkspace,
    getWorkspaceState,
    getWorkspaceState,
  );

  useEffect(() => {
    if (getWorkspaceState().status === 'idle') {
      initializeWorkspace().catch(() => {});
    }
  }, []);

  return workspace;
}

export type PropertyInventoryState = {
  machines: Machine[];
  status: InventoryLoadStatus;
  error?: string;
};

export function usePropertyInventory(
  propertyId: string | null | undefined,
): PropertyInventoryState {
  const pid = propertyId ?? '';

  const snapshot = useSyncExternalStore(
    subscribeInventory,
    () => getInventorySnapshot(pid),
    () => getInventorySnapshot(pid),
  );

  useEffect(() => {
    if (pid) {
      initPropertyInventory(pid).catch(() => {});
    }
  }, [pid]);

  return snapshot;
}

export function useRealtimeState(): RealtimeState {
  return useSyncExternalStore(subscribeRealtime, getRealtimeState, getRealtimeState);
}
