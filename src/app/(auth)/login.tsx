/**
 * src/app/(auth)/login.tsx
 * Sign-in screen backed by Supabase Auth.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { FormField, PrimaryButton } from '@/components/ui/FormField';
import { isSupabaseConfigured } from '@/lib/supabase';
import { sendPasswordResetEmail, signInWithEmail } from '@/store/authStore';

const C = {
  green:  '#174D3A',
  cream:  '#FAF6F0',
  white:  '#FFFFFF',
  text:   '#111E18',
  muted:  '#6B7F74',
  sage:   '#A8C5AE',
  border: '#D8E0D9',
  error:  '#C0544A',
} as const;

function validate(email: string, password: string) {
  const errors: { email?: string; password?: string } = {};
  if (!email.trim()) errors.email = 'Email is required.';
  else if (!/\S+@\S+\.\S+/.test(email)) errors.email = 'Enter a valid email address.';
  if (!password) errors.password = 'Password is required.';
  else if (password.length < 6) errors.password = 'Password must be at least 6 characters.';
  return errors;
}

export default function LoginScreen() {
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors]     = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState('');
  const [loading, setLoading]   = useState(false);
  const [resetting, setResetting] = useState(false);

  async function handleSignIn() {
    const errs = validate(email, password);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});
    setFormError('');
    setLoading(true);
    const result = await signInWithEmail(email, password);
    setLoading(false);
    if (!result.success) {
      setFormError(result.message);
      return;
    }
    router.replace('/(tabs)' as any);
  }

  async function handleForgotPassword() {
    const trimmed = email.trim();
    if (!trimmed || !/\S+@\S+\.\S+/.test(trimmed)) {
      setErrors(e => ({ ...e, email: 'Enter your email above first, then tap Forgot password.' }));
      return;
    }
    if (resetting) return;
    setResetting(true);
    setFormError('');
    const result = await sendPasswordResetEmail(trimmed);
    setResetting(false);
    if (result.success) {
      Alert.alert(
        'Check your email',
        'If an account exists for this address, we sent a password reset link.',
      );
    } else {
      setFormError(result.message);
    }
  }

  return (
    <SafeAreaView style={s.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Logo */}
          <View style={s.logoArea}>
            <View style={s.logoCircle}>
              <Text style={s.logoLeaf}>🌿</Text>
            </View>
            <Text style={s.appName}>Nest</Text>
          </View>

          {/* Heading */}
          <Text style={s.title}>Welcome back</Text>
          <Text style={s.subtitle}>Sign in to manage your laundry.</Text>

          {!isSupabaseConfigured && (
            <View style={s.configBanner}>
              <Text style={s.configBannerText}>
                Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and
                EXPO_PUBLIC_SUPABASE_ANON_KEY to your environment and rebuild.
              </Text>
            </View>
          )}

          {/* Form */}
          <View style={s.form}>
            <FormField
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChangeText={t => { setEmail(t); setErrors(e => ({ ...e, email: undefined })); setFormError(''); }}
              error={errors.email}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
            />
            <FormField
              label="Password"
              placeholder="••••••••"
              value={password}
              onChangeText={t => { setPassword(t); setErrors(e => ({ ...e, password: undefined })); setFormError(''); }}
              error={errors.password}
              autoComplete="password"
              textContentType="password"
              isPassword
            />

            {formError ? <Text style={s.formError}>{formError}</Text> : null}

            {/* Forgot password */}
            <Pressable
              onPress={handleForgotPassword}
              style={s.forgotBtn}
              accessibilityRole="button"
              accessibilityLabel="Forgot password"
            >
              <Text style={s.forgotText}>
                {resetting ? 'Sending reset link…' : 'Forgot password?'}
              </Text>
            </Pressable>
          </View>

          {/* Sign in */}
          <PrimaryButton
            label={loading ? 'Signing in…' : 'Sign In'}
            onPress={handleSignIn}
            disabled={loading}
          />

          {/* Sign up link */}
          <View style={s.switchRow}>
            <Text style={s.switchText}>Don&apos;t have an account? </Text>
            <Pressable onPress={() => router.push('/(auth)/signup' as any)}>
              <Text style={s.switchLink}>Sign up</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: C.cream },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 40,
    justifyContent: 'center',
  },
  logoArea: { alignItems: 'center', marginBottom: 32 },
  logoCircle: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    elevation: 4,
    shadowColor: C.green,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  logoLeaf: { fontSize: 28 },
  appName: { fontSize: 20, fontWeight: '800', color: C.green, letterSpacing: -0.3 },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: C.text,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  subtitle: { fontSize: 15, color: C.muted, marginBottom: 28 },
  configBanner: {
    backgroundColor: '#FAE8E6',
    borderRadius: 12,
    padding: 12,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: C.error + '40',
  },
  configBannerText: {
    fontSize: 12,
    color: C.error,
    lineHeight: 18,
  },
  form: { marginBottom: 8 },
  formError: {
    fontSize: 13,
    color: C.error,
    marginTop: 4,
    marginBottom: 8,
    lineHeight: 18,
  },
  forgotBtn: { alignSelf: 'flex-end', marginTop: 4, marginBottom: 20 },
  forgotText: { fontSize: 13, fontWeight: '600', color: C.green },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  switchText: { fontSize: 14, color: C.muted },
  switchLink: { fontSize: 14, fontWeight: '700', color: C.green },
});
