/**
 * src/lib/supabase.ts
 * Supabase client configuration for React Native (Expo).
 *
 * Requirements:
 * - Uses AsyncStorage for persistent authentication sessions.
 * - Auto-refreshes auth tokens.
 * - Detects session in background / foreground.
 * - Reads project URL and publishable anon key from EXPO_PUBLIC_* env vars.
 * - Never uses secret or service-role keys in mobile app code.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn(
    '[Supabase] Warning: EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY is missing. ' +
      'Please check your .env configuration.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Auto-refresh token management on mobile app state changes (active vs background)
if (Platform.OS !== 'web') {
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
 * Safely probes the Supabase REST endpoint without relying on mock auth or local store.
 */
export async function checkSupabaseConnection(): Promise<SupabaseConnectionResult> {
  if (!supabaseUrl || !supabaseAnonKey) {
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
      // 404 or table not found still confirms network + API gateway reachability
      if (error.code === 'PGRST204' || error.code === '42P01') {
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

