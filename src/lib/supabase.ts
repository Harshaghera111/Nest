/**
 * src/lib/supabase.ts
 * Supabase client configuration for React Native (Expo).
 *
 * Requirements:
 * - Uses AsyncStorage for persistent authentication sessions.
 * - Auto-refreshes auth tokens when configured.
 * - Reads the base project URL and publishable anon key from EXPO_PUBLIC_*.
 * - Never crashes the app when environment variables are missing.
 * - Never uses secret or service-role keys in mobile app code.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

/**
 * Supabase JS expects the base project URL (https://<ref>.supabase.co).
 * Strip trailing slashes and an accidental `/rest/v1` suffix so a common
 * copy-paste mistake from the dashboard does not break auth or REST calls.
 */
function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  return trimmed.replace(/\/rest\/v1$/i, '').replace(/\/+$/, '');
}

const rawSupabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '').trim();
const supabaseUrl = normalizeSupabaseUrl(rawSupabaseUrl);

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
  console.warn(
    '[Supabase] EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY is missing. ' +
      'Authentication and cloud sync are disabled.'
  );
} else if (rawSupabaseUrl.trim() !== supabaseUrl) {
  console.warn(
    '[Supabase] EXPO_PUBLIC_SUPABASE_URL contained a path suffix and was normalized to the base project URL.'
  );
}

// supabase-js throws if URL/key are empty. Fall back to a syntactically valid
// placeholder so the app can render a configuration error instead of crashing
// at startup. All auth and data calls are gated by isSupabaseConfigured.
const PLACEHOLDER_URL = 'https://placeholder.supabase.co';
const PLACEHOLDER_ANON_KEY = 'placeholder-anon-key';

export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured ? supabaseUrl : PLACEHOLDER_URL,
  isSupabaseConfigured ? supabaseAnonKey : PLACEHOLDER_ANON_KEY,
  {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: isSupabaseConfigured,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);

// Auto-refresh token management on mobile app state changes (active vs background)
if (Platform.OS !== 'web' && isSupabaseConfigured) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}

/**
 * Result of connectivity health check.
 */
export type SupabaseConnectionResult = {
  connected: boolean;
  status: 'ok' | 'unconfigured' | 'error';
  message: string;
  latencyMs?: number;
};

/**
 * Reusable connectivity verification check.
 * Safely probes the Supabase REST endpoint without relying on local store.
 */
export async function checkSupabaseConnection(): Promise<SupabaseConnectionResult> {
  if (!isSupabaseConfigured) {
    return {
      connected: false,
      status: 'unconfigured',
      message: 'Supabase URL or Publishable key is not configured in .env',
    };
  }

  const start = Date.now();
  try {
    // Light probe to test connectivity to the PostgREST gateway
    const { error } = await supabase
      .from('properties')
      .select('count', { count: 'exact', head: true });

    const latencyMs = Date.now() - start;

    if (error) {
      // Missing table still confirms network + API gateway reachability
      if (error.code === 'PGRST204' || error.code === 'PGRST205' || error.code === '42P01') {
        return {
          connected: true,
          status: 'ok',
          message: 'Connected to Supabase endpoint (tables pending migration).',
          latencyMs,
        };
      }
      return {
        connected: false,
        status: 'error',
        message: `Supabase returned error: ${error.message} (code: ${error.code})`,
        latencyMs,
      };
    }

    return {
      connected: true,
      status: 'ok',
      message: 'Successfully reached Supabase database.',
      latencyMs,
    };
  } catch (err: any) {
    return {
      connected: false,
      status: 'error',
      message: `Network error connecting to Supabase: ${err?.message || String(err)}`,
      latencyMs: Date.now() - start,
    };
  }
}
