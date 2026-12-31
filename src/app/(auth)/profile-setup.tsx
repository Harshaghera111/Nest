/**
 * src/app/(auth)/profile-setup.tsx
 * Optional profile setup: name and room number.
 * On completion, saves mock profile and navigates to main app.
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { FormField, PrimaryButton } from '@/components/ui/FormField';
import { setMockSignedIn, setMockProfile, getMockProfile } from '@/store/appState';

const C = {
  green:      '#174D3A',
  greenLight: '#EBF2ED',
  cream:      '#FAF6F0',
  white:      '#FFFFFF',
  text:       '#111E18',
  muted:      '#6B7F74',
  border:     '#D8E0D9',
  sage:       '#A8C5AE',
} as const;

export default function ProfileSetupScreen() {
  const [name,    setName]    = useState('');
  const [room,    setRoom]    = useState('');
  const [errors,  setErrors]  = useState<{ name?: string }>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Prepopulate name if provided during signup
    getMockProfile().then((p) => {
      if (p?.name) {
        setName((prev) => (prev ? prev : p.name));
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
    const existing = await getMockProfile();
    const resolvedEmail = existing?.email || '';
    await setMockProfile({ name: name.trim(), room: room.trim(), email: resolvedEmail });
    await setMockSignedIn(true, resolvedEmail);
    setLoading(false);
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
          <Pressable style={s.avatarWrap}>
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
            onPress={async () => {
              await setMockSignedIn(true);
              router.replace('/(tabs)' as any);
            }}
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
