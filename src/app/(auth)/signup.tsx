/**
 * src/app/(auth)/signup.tsx
 * Account registration backed by Supabase Auth.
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
import { NestWorld as W } from '@/constants/theme';
import { isSupabaseConfigured } from '@/lib/supabase';
import { signUpWithEmail } from '@/store/authStore';

const C = {
  green: W.forest,
  cream: W.bg,
  text: W.ink,
  muted: W.muted,
  error: '#B5482F',
} as const;

type Errors = Partial<Record<'name' | 'email' | 'password' | 'confirm', string>>;

function validate(
  name: string,
  email: string,
  password: string,
  confirm: string,
): Errors {
  const e: Errors = {};
  if (!name.trim()) e.name = 'Full name is required.';
  if (!email.trim()) e.email = 'Email is required.';
  else if (!/\S+@\S+\.\S+/.test(email)) e.email = 'Enter a valid email address.';
  if (!password) e.password = 'Password is required.';
  else if (password.length < 6) e.password = 'Minimum 6 characters.';
  if (!confirm) e.confirm = 'Please confirm your password.';
  else if (confirm !== password) e.confirm = 'Passwords do not match.';
  return e;
}

export default function SignupScreen() {
  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [confirm,  setConfirm]  = useState('');
  const [errors,   setErrors]   = useState<Errors>({});
  const [formError, setFormError] = useState('');
  const [loading,  setLoading]  = useState(false);

  function clearErr(key: keyof Errors) {
    setErrors(e => ({ ...e, [key]: undefined }));
    setFormError('');
  }

  async function handleCreate() {
    const errs = validate(name, email, password, confirm);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});
    setFormError('');
    setLoading(true);
    const result = await signUpWithEmail(email, password, name);
    setLoading(false);

    if (!result.success) {
      setFormError(result.message);
      return;
    }

    if (result.needsEmailConfirmation) {
      Alert.alert(
        'Confirm your email',
        'We sent a confirmation link to your email address. Open it, then return here and sign in.',
        [{ text: 'OK', onPress: () => router.replace('/(auth)/login' as any) }],
      );
      return;
    }

    // Authenticated: continue with PG onboarding.
    router.push('/(auth)/join-pg' as any);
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
          {/* Back */}
          <Pressable style={s.backBtn} onPress={() => router.back()}>
            <Text style={s.backText}>‹  Login</Text>
          </Pressable>

          <Text style={s.title}>Create account</Text>
          <Text style={s.subtitle}>Join your PG community on Nest.</Text>

          {!isSupabaseConfigured && (
            <View style={s.configBanner}>
              <Text style={s.configBannerText}>
                Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and
                EXPO_PUBLIC_SUPABASE_ANON_KEY to your environment and rebuild.
              </Text>
            </View>
          )}

          <View style={s.form}>
            <FormField
              label="Full Name"
              placeholder="Priya Sharma"
              value={name}
              onChangeText={t => { setName(t); clearErr('name'); }}
              error={errors.name}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
            />
            <FormField
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChangeText={t => { setEmail(t); clearErr('email'); }}
              error={errors.email}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
            />
            <FormField
              label="Password"
              placeholder="Min. 6 characters"
              value={password}
              onChangeText={t => { setPassword(t); clearErr('password'); }}
              error={errors.password}
              autoComplete="new-password"
              textContentType="newPassword"
              isPassword
            />
            <FormField
              label="Confirm Password"
              placeholder="Re-enter password"
              value={confirm}
              onChangeText={t => { setConfirm(t); clearErr('confirm'); }}
              error={errors.confirm}
              autoComplete="new-password"
              textContentType="newPassword"
              isPassword
            />
          </View>

          {formError ? <Text style={s.formError}>{formError}</Text> : null}

          <PrimaryButton
            label={loading ? 'Creating account…' : 'Create Account'}
            onPress={handleCreate}
            disabled={loading}
          />

          <View style={s.switchRow}>
            <Text style={s.switchText}>Already have an account? </Text>
            <Pressable onPress={() => router.replace('/(auth)/login' as any)}>
              <Text style={s.switchLink}>Sign in</Text>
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
    paddingTop: 16,
    paddingBottom: 40,
  },
  backBtn: { marginBottom: 24, alignSelf: 'flex-start', paddingVertical: 4 },
  backText: { fontSize: 15, fontWeight: '700', color: C.green },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: C.text,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  subtitle: { fontSize: 15, color: C.muted, marginBottom: 24, lineHeight: 22 },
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
    marginBottom: 12,
    lineHeight: 18,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 24,
  },
  switchText: { fontSize: 14, color: C.muted },
  switchLink: { fontSize: 14, fontWeight: '700', color: C.green },
});
