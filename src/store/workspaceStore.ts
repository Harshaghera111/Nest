/**
 * src/store/workspaceStore.ts
 * Active property (workspace) state for the signed-in resident.
 *
 * Properties and roles come from Supabase (public.property_members +
 * public.properties). The selected property id is cached locally only as a
 * preference; membership is always re-validated against the server.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { fetchMyProperties, type MyProperty } from '@/store/propertyStore';

const ACTIVE_PROPERTY_KEY = '@nest/active_property_id';

export type WorkspaceStatus = 'idle' | 'loading' | 'ready' | 'no_property' | 'error';

export type WorkspaceState = {
  status: WorkspaceStatus;
  property: MyProperty | null;
  properties: MyProperty[];
  error?: string;
};

let state: WorkspaceState = {
  status: 'idle',
  property: null,
  properties: [],
};

type WorkspaceListener = () => void;
const listeners = new Set<WorkspaceListener>();

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (err) {
      console.warn('Error in workspace listener:', err);
    }
  });
}

function setState(next: WorkspaceState) {
  state = next;
  notify();
}

export function subscribeWorkspace(listener: WorkspaceListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getWorkspaceState(): WorkspaceState {
  return state;
}

export function getActiveProperty(): MyProperty | null {
  return state.property;
}

export async function setPreferredPropertyId(propertyId: string): Promise<void> {
  try {
    await AsyncStorage.setItem(ACTIVE_PROPERTY_KEY, propertyId);
  } catch {
    // Preference caching is best-effort only.
  }
}

export async function clearWorkspace(): Promise<void> {
  // Invalidate any in-flight load so a late response cannot repopulate the
  // previous account's workspace after sign-out.
  generation += 1;
  inflight = null;
  setState({
    status: 'idle',
    property: null,
    properties: [],
  });
}

let inflight: Promise<WorkspaceState> | null = null;
let generation = 0;

export type InitializeWorkspaceOptions = {
  force?: boolean;
  preferredPropertyId?: string;
};

/**
 * Loads the signed-in resident's property memberships and selects the active
 * property. Selection priority: explicit preference > stored preference >
 * first membership (oldest join first).
 */
export function initializeWorkspace(
  options: InitializeWorkspaceOptions = {},
): Promise<WorkspaceState> {
  const { force = false, preferredPropertyId } = options;

  if (inflight && !force) return inflight;

  const runGeneration = ++generation;
  const isCurrent = () => runGeneration === generation;

  const run = (async (): Promise<WorkspaceState> => {
    if (!isSupabaseConfigured) {
      if (isCurrent()) {
        setState({
          status: 'error',
          property: null,
          properties: [],
          error: 'Backend is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY and rebuild the app.',
        });
      }
      return state;
    }

    try {
      const { data: authData } = await supabase.auth.getSession();
      if (!isCurrent()) return state;
      if (!authData.session?.user) {
        setState({ status: 'idle', property: null, properties: [] });
        return state;
      }
    } catch {
      if (isCurrent()) {
        setState({
          status: 'error',
          property: null,
          properties: [],
          error: 'Could not verify your session. Please check your connection and try again.',
        });
      }
      return state;
    }

    // Keep any previously loaded property visible while refreshing so screens
    // don't flash a loading state on every focus.
    setState({
      ...state,
      status: state.property ? 'ready' : 'loading',
      error: undefined,
    });

    const result = await fetchMyProperties();
    if (!isCurrent()) return state;
    if (!result.success) {
      setState({
        status: 'error',
        property: state.property,
        properties: state.properties,
        error: result.message,
      });
      return state;
    }

    const properties = result.properties;
    if (properties.length === 0) {
      try {
        await AsyncStorage.removeItem(ACTIVE_PROPERTY_KEY);
      } catch {
        // non-fatal
      }
      if (!isCurrent()) return state;
      setState({
        status: 'no_property',
        property: null,
        properties: [],
      });
      return state;
    }

    let storedId: string | null = null;
    try {
      storedId = await AsyncStorage.getItem(ACTIVE_PROPERTY_KEY);
    } catch {
      storedId = null;
    }
    if (!isCurrent()) return state;

    const selected =
      (preferredPropertyId
        ? properties.find((p) => p.propertyId === preferredPropertyId)
        : undefined) ||
      (storedId ? properties.find((p) => p.propertyId === storedId) : undefined) ||
      properties[0];

    try {
      await AsyncStorage.setItem(ACTIVE_PROPERTY_KEY, selected.propertyId);
    } catch {
      // non-fatal
    }
    if (!isCurrent()) return state;

    setState({
      status: 'ready',
      property: selected,
      properties,
    });
    return state;
  })();

  inflight = run;
  run.then(
    () => {
      if (inflight === run) inflight = null;
    },
    () => {
      if (inflight === run) inflight = null;
    },
  );

  return run;
}

export async function refreshWorkspace(
  preferredPropertyId?: string,
): Promise<WorkspaceState> {
  return initializeWorkspace({ force: true, preferredPropertyId });
}

/**
 * Switches active property locally (caller must already have loaded the
 * property list from the server).
 */
export async function selectProperty(propertyId: string): Promise<boolean> {
  const next = state.properties.find((p) => p.propertyId === propertyId);
  if (!next) return false;
  await setPreferredPropertyId(next.propertyId);
  setState({
    status: 'ready',
    property: next,
    properties: state.properties,
  });
  return true;
}
