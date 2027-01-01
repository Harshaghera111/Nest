/**
 * src/store/realtimeStore.ts
 * Supabase Realtime subscription manager for the active property.
 *
 * Subscribes to Postgres changes on:
 * - public.machines
 * - public.wash_sessions
 * - public.property_members
 *
 * Incoming changes are debounced and mapped to the existing server-backed
 * stores (inventory, active session, history, workspace). Realtime is a live
 * update transport only — it never changes machine state by itself.
 *
 * Requires migration 20270101000006_phase4_realtime_and_admin_tools.sql
 * (adds these tables to the supabase_realtime publication + replica identity).
 * If realtime is unavailable, the app still refreshes on foreground and screen
 * load, and shows a manual-refresh status instead of pretending to be live.
 */

import { AppState, type AppStateStatus } from 'react-native';
import type { RealtimeChannel } from '@supabase/supabase-js';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { initActiveSession, initPropertyInventory } from '@/store/inventoryStore';
import { getSessionHistory } from '@/store/sessionHistoryStore';
import { refreshWorkspace } from '@/store/workspaceStore';

export type RealtimeStatus = 'offline' | 'connecting' | 'connected' | 'error';

export type RealtimeState = {
  status: RealtimeStatus;
  propertyId: string | null;
  lastEventAt?: number;
  error?: string;
};

let state: RealtimeState = {
  status: 'offline',
  propertyId: null,
};

type RealtimeListener = () => void;
const listeners = new Set<RealtimeListener>();

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (err) {
      console.warn('[RealtimeStore] Listener error:', err);
    }
  });
}

function setState(next: RealtimeState) {
  state = next;
  notify();
}

export function subscribeRealtime(listener: RealtimeListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRealtimeState(): RealtimeState {
  return state;
}

function markEvent() {
  if (state.status !== 'connected') return;
  state = { ...state, lastEventAt: Date.now() };
  notify();
}

// ─── Debounced Refresh Queue ─────────────────────────────────────────────────

type RefreshFlags = {
  inventory?: boolean;
  activeSession?: boolean;
  history?: boolean;
  workspace?: boolean;
};

type PendingRefresh = {
  propertyId: string;
  inventory: boolean;
  activeSession: boolean;
  history: boolean;
  workspace: boolean;
};

let pending: PendingRefresh | null = null;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let activePropertyId: string | null = null;

function enqueueRefresh(propertyId: string, flags: RefreshFlags) {
  if (!propertyId || activePropertyId !== propertyId) return;

  if (!pending || pending.propertyId !== propertyId) {
    pending = {
      propertyId,
      inventory: false,
      activeSession: false,
      history: false,
      workspace: false,
    };
  }
  pending.inventory = pending.inventory || Boolean(flags.inventory);
  pending.activeSession = pending.activeSession || Boolean(flags.activeSession);
  pending.history = pending.history || Boolean(flags.history);
  pending.workspace = pending.workspace || Boolean(flags.workspace);

  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void flushRefresh();
  }, 250);
}

async function flushRefresh(): Promise<void> {
  const item = pending;
  pending = null;
  if (!item || !activePropertyId || item.propertyId !== activePropertyId) return;

  const tasks: Promise<unknown>[] = [];
  if (item.workspace) tasks.push(refreshWorkspace(item.propertyId));
  if (item.inventory) tasks.push(initPropertyInventory(item.propertyId));
  if (item.activeSession) tasks.push(initActiveSession());
  if (item.history) tasks.push(getSessionHistory(item.propertyId));

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }
}

async function refreshActiveScope(propertyId: string): Promise<void> {
  if (!propertyId || activePropertyId !== propertyId) return;
  await Promise.allSettled([
    refreshWorkspace(propertyId),
    initPropertyInventory(propertyId),
    initActiveSession(),
    getSessionHistory(propertyId),
  ]);
}

// ─── Channel Lifecycle ───────────────────────────────────────────────────────

let channel: RealtimeChannel | null = null;
let generation = 0;
let appStateSub: { remove: () => void } | null = null;

function handleAppStateChange(nextState: AppStateStatus) {
  if (nextState === 'active' && activePropertyId) {
    refreshActiveScope(activePropertyId).catch(() => {});
  }
}

/**
 * Starts (or switches) the active-property realtime channel.
 * Passing null/unconfigured stops any existing subscription.
 */
export function startRealtimeSync(propertyId: string | null): void {
  if (!isSupabaseConfigured || !propertyId) {
    stopRealtimeSync();
    return;
  }

  if (activePropertyId === propertyId && channel) return;

  stopRealtimeSync();

  activePropertyId = propertyId;
  generation += 1;
  const runGeneration = generation;

  setState({ status: 'connecting', propertyId });

  if (!appStateSub) {
    appStateSub = AppState.addEventListener('change', handleAppStateChange);
  }

  const topic = `nest-property-${propertyId}-${runGeneration}-${Date.now().toString(36)}`;
  const nextChannel = supabase.channel(topic);

  nextChannel
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'machines',
        filter: `property_id=eq.${propertyId}`,
      },
      () => {
        if (runGeneration !== generation) return;
        markEvent();
        enqueueRefresh(propertyId, { inventory: true });
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'wash_sessions',
        filter: `property_id=eq.${propertyId}`,
      },
      () => {
        if (runGeneration !== generation) return;
        markEvent();
        enqueueRefresh(propertyId, {
          inventory: true,
          activeSession: true,
          history: true,
        });
      },
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'property_members',
        filter: `property_id=eq.${propertyId}`,
      },
      () => {
        if (runGeneration !== generation) return;
        markEvent();
        enqueueRefresh(propertyId, {
          workspace: true,
          inventory: true,
          activeSession: true,
          history: true,
        });
      },
    );

  channel = nextChannel;

  nextChannel.subscribe((status) => {
    if (channel !== nextChannel || activePropertyId !== propertyId || runGeneration !== generation) {
      return;
    }
    if (status === 'SUBSCRIBED') {
      setState({
        status: 'connected',
        propertyId,
        lastEventAt: state.lastEventAt,
      });
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      setState({
        status: 'error',
        propertyId,
        lastEventAt: state.lastEventAt,
        error:
          status === 'TIMED_OUT'
            ? 'Live updates timed out. Reopen the app or pull to refresh.'
            : 'Live updates were interrupted. Reopen the app or pull to refresh.',
      });
    } else if (status === 'CLOSED') {
      setState({
        status: 'offline',
        propertyId,
        lastEventAt: state.lastEventAt,
      });
    }
  });
}

/**
 * Stops the active realtime channel, timers, and foreground refresh listener.
 */
export function stopRealtimeSync(): void {
  generation += 1;
  activePropertyId = null;

  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  pending = null;

  if (appStateSub) {
    appStateSub.remove();
    appStateSub = null;
  }

  const oldChannel = channel;
  channel = null;
  if (oldChannel) {
    void Promise.resolve(supabase.removeChannel(oldChannel)).catch(() => {});
  }

  if (state.status !== 'offline' || state.propertyId !== null) {
    setState({ status: 'offline', propertyId: null });
  }
}
