/**
 * src/app/(auth)/signup.tsx
 * Mock sign-up screen. No real backend — accounts are not created.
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { FormField, PrimaryButton } from '@/components/ui/FormField';
import { setMockProfile } from '@/store/appState';

const C = {
  green:  '#174D3A',
  cream:  '#FAF6F0',
  text:   '#111E18',
  muted:  '#6B7F74',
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
  const [loading,  setLoading]  = useState(false);

  function clearErr(key: keyof Errors) {
    setErrors(e => ({ ...e, [key]: undefined }));
  }

  async function handleCreate() {
    const errs = validate(name, email, password, confirm);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});
    setLoading(true);
    // MOCK: Simulate creation delay. Save basic profile so subsequent steps preserve identity.
    await new Promise(r => setTimeout(r, 700));
    await setMockProfile({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      room: '',
    });
    setLoading(false);
    // Navigate to join PG step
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

          <View style={s.form}>
            <FormField
              label="Full Name"
              placeholder="Priya Sharma"
              value={name}
              onChangeText={t => { setName(t); clearErr('name'); }}
              error={errors.name}
              autoCapitalize="words"
            />
            <FormField
              label="Email"
              placeholder="you@example.com"
              value={email}
              onChangeText={t => { setEmail(t); clearErr('email'); }}
              error={errors.email}
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <FormField
              label="Password"
              placeholder="Min. 6 characters"
              value={password}
              onChangeText={t => { setPassword(t); clearErr('password'); }}
              error={errors.password}
              isPassword
            />
            <FormField
              label="Confirm Password"
              placeholder="Re-enter password"
              value={confirm}
              onChangeText={t => { setConfirm(t); clearErr('confirm'); }}
              error={errors.confirm}
              isPassword
            />
          </View>

          <PrimaryButton
            label={loading ? 'Creating account…' : 'Create Account'}
            onPress={handleCreate}
            disabled={loading}
          />

          <Text style={s.mockNote}>
            ⓘ  Mock sign-up — no account is created on a server.
          </Text>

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
  backBtn: { marginBottom: 28, alignSelf: 'flex-start' },
  backText: { fontSize: 15, fontWeight: '600', color: C.green },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: C.text,
    letterSpacing: -0.5,
    marginBottom: 6,
  },
  subtitle: { fontSize: 15, color: C.muted, marginBottom: 28 },
  form: { marginBottom: 8 },
  mockNote: {
    fontSize: 11,
    color: C.muted,
    textAlign: 'center',
    marginTop: 12,
    marginBottom: 24,
    fontStyle: 'italic',
    lineHeight: 16,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  switchText: { fontSize: 14, color: C.muted },
  switchLink: { fontSize: 14, fontWeight: '700', color: C.green },
});
