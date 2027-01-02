/**
 * src/app/(auth)/profile-setup.tsx
 * Post-signup profile setup: name and room number.
 * Persists to the authenticated resident's Supabase profile (best effort)
 * and local profile cache, then enters the main app.
 */

import React, { useState, useEffect } from 'react';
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
import { getCachedProfile, getMockProfile } from '@/store/appState';
import { completeProfileSetup } from '@/store/authStore';

const C = {
  green: W.forest,
  greenLight: W.mintSoft,
  cream: W.bg,
  white: W.surface,
  text: W.ink,
  muted: W.muted,
  border: W.border,
  sage: W.sage,
} as const;

export default function ProfileSetupScreen() {
  const [name,    setName]    = useState(() => getCachedProfile()?.name || '');
  const [room,    setRoom]    = useState(() => getCachedProfile()?.room || '');
  const [errors,  setErrors]  = useState<{ name?: string }>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Prepopulate from cached/auth profile if it loads after first render.
    getMockProfile().then((p) => {
      if (p?.name) {
        setName((prev) => (prev ? prev : p.name));
      }
      if (p?.room) {
        setRoom((prev) => (prev ? prev : p.room));
      }
    });
  }, []);

  async function handleFinish() {
    if (!name.trim()) {
      setErrors({ name: 'Please enter your name.' });
      return;
    }
    setErrors({});
    setLoading(true);
    const result = await completeProfileSetup(name, room);
    setLoading(false);
    if (!result.success) {
      Alert.alert('Unable to save profile', result.message);
      return;
    }
    router.replace('/(tabs)' as any);
  }

  const initials = name.trim() ? name.trim()[0].toUpperCase() : '?';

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
          {/* Step indicator */}
          <View style={s.stepRow}>
            {[1, 2, 3].map(n => (
              <View key={n} style={[s.stepDot, n <= 3 && s.stepDotActive]} />
            ))}
          </View>

          {/* Avatar placeholder */}
          <Pressable
            style={s.avatarWrap}
            onPress={() => Alert.alert('Profile photo', 'Profile photo upload is coming soon.')}
          >
            <View style={s.avatar}>
              <Text style={s.avatarInitial}>{initials}</Text>
            </View>
            <View style={s.avatarBadge}>
              <Text style={s.avatarBadgeText}>＋</Text>
            </View>
            <Text style={s.avatarHint}>Profile photo (optional)</Text>
          </Pressable>

          <Text style={s.title}>Set up your profile</Text>
          <Text style={s.subtitle}>
            Tell your housemates who you are. You can update this later.
          </Text>

          <View style={s.form}>
            <FormField
              label="Your Name"
              placeholder="Priya Sharma"
              value={name}
              onChangeText={t => { setName(t); setErrors({}); }}
              error={errors.name}
              autoCapitalize="words"
              autoComplete="name"
              textContentType="name"
            />
            <FormField
              label="Room Number (optional)"
              placeholder="e.g. 204"
              value={room}
              onChangeText={setRoom}
              keyboardType="default"
            />
          </View>

          <PrimaryButton
            label={loading ? 'Setting up…' : 'Finish Setup →'}
            onPress={handleFinish}
            disabled={loading}
          />

          {/* Skip */}
          <Pressable
            style={s.skipBtn}
            onPress={() => router.replace('/(tabs)' as any)}
            accessibilityRole="button"
            accessibilityLabel="Skip profile setup"
          >
            <Text style={s.skipText}>Skip for now</Text>
          </Pressable>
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
    paddingTop: 20,
    paddingBottom: 40,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 28,
  },
  stepDot: {
    width: 28,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.border,
  },
  stepDotActive: { backgroundColor: C.green },
  avatarWrap: {
    alignItems: 'center',
    marginBottom: 28,
    gap: 6,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: C.greenLight,
    borderWidth: 2,
    borderColor: C.sage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { fontSize: 32, fontWeight: '800', color: C.green },
  avatarBadge: {
    position: 'absolute',
    top: 56,
    right: '33%',
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: C.green,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: C.cream,
  },
  avatarBadgeText: { color: C.white, fontSize: 14, lineHeight: 16 },
  avatarHint: { fontSize: 12, color: C.muted },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: C.text,
    letterSpacing: -0.4,
    marginBottom: 6,
  },
  subtitle: { fontSize: 14, color: C.muted, lineHeight: 21, marginBottom: 24 },
  form: { marginBottom: 8 },
  skipBtn: {
    alignItems: 'center',
    marginTop: 16,
    paddingVertical: 8,
  },
  skipText: { fontSize: 14, color: C.muted, fontWeight: '500' },
});
