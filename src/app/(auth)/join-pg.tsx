/**
 * src/app/(auth)/join-pg.tsx
 * Join a PG using a real invitation code, or create a new property as its owner.
 * Both flows are backed by Supabase RPCs.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { FormField, PrimaryButton } from '@/components/ui/FormField';
import { NestWorld as W } from '@/constants/theme';
import { isSupabaseConfigured } from '@/lib/supabase';
import {
  createInviteCode,
  createPropertyWithOwner,
  joinPropertyByCode,
} from '@/store/propertyStore';
import { initializeWorkspace } from '@/store/workspaceStore';

const C = {
  green: W.forest,
  greenLight: W.mintSoft,
  cream: W.bg,
  white: W.surface,
  text: W.ink,
  muted: W.muted,
  border: W.border,
  error: '#B5482F',
} as const;

export default function JoinPGScreen() {
  const [code,    setCode]    = useState('');
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);

  // Create-property (owner) flow
  const [showCreate, setShowCreate] = useState(false);
  const [propertyName, setPropertyName] = useState('');
  const [propertyLocation, setPropertyLocation] = useState('');
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  async function handleContinue() {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) { setError('Please enter an invitation code.'); return; }
    if (trimmed.length < 4) {
      setError('Enter the full invitation code from your PG admin.');
      return;
    }
    setError('');
    setLoading(true);
    const result = await joinPropertyByCode(trimmed);
    setLoading(false);
    if (!result.success) {
      setError(result.message);
      return;
    }
    await initializeWorkspace({ force: true, preferredPropertyId: result.propertyId });
    router.push('/(auth)/profile-setup' as any);
  }

  async function handleCreateProperty() {
    if (!propertyName.trim()) {
      setCreateError('Please enter your PG or property name.');
      return;
    }
    setCreateError('');
    setCreating(true);
    const created = await createPropertyWithOwner(propertyName, propertyLocation);
    if (!created.success) {
      setCreating(false);
      setCreateError(created.message);
      return;
    }

    // Make the newly created property active before loading invite tools/screens.
    await initializeWorkspace({ force: true, preferredPropertyId: created.propertyId });

    // Best-effort: create an initial resident invite code to share.
    const invite = await createInviteCode(created.propertyId, 'resident');
    setCreating(false);

    if (invite.success) {
      Alert.alert(
        'Property created',
        `You are the owner of ${propertyName.trim()}.\n\nResident invite code:\n${invite.code}\n\nShare this code with your residents.`,
        [{ text: 'Continue', onPress: () => router.push('/(auth)/profile-setup' as any) }],
      );
    } else {
      Alert.alert(
        'Property created',
        `You are the owner of ${propertyName.trim()}. You can create invite codes from your owner tools.`,
        [{ text: 'Continue', onPress: () => router.push('/(auth)/profile-setup' as any) }],
      );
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
          <Pressable style={s.backBtn} onPress={() => router.back()}>
            <Text style={s.backText}>‹  Back</Text>
          </Pressable>

          {/* Icon */}
          <View style={s.iconBox}>
            <SymbolView
              name={{ ios: 'house.circle.fill', android: 'home', web: 'home' } as any}
              size={40}
              tintColor={C.green}
            />
          </View>

          <Text style={s.title}>Join your PG</Text>
          <Text style={s.subtitle}>
            Ask your PG admin for an invitation code to join your property&apos;s laundry room.
          </Text>

          {!isSupabaseConfigured && (
            <View style={s.configBanner}>
              <Text style={s.configBannerText}>
                Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and
                EXPO_PUBLIC_SUPABASE_ANON_KEY to your environment and rebuild.
              </Text>
            </View>
          )}

          <FormField
            label="Invitation Code"
            placeholder="e.g. NEST-2024-XYZ"
            value={code}
            onChangeText={t => { setCode(t.toUpperCase()); setError(''); }}
            error={error}
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <PrimaryButton
            label={loading ? 'Verifying…' : 'Continue'}
            onPress={handleContinue}
            disabled={loading || creating}
            style={s.continueBtn}
          />

          {/* Create new property (owner) */}
          {!showCreate ? (
            <Pressable
              style={s.ownerLink}
              onPress={() => { setShowCreate(true); setCreateError(''); }}
              accessibilityRole="button"
              accessibilityLabel="Create a new PG as owner"
            >
              <Text style={s.ownerLinkText}>Managing a new PG? Create your property →</Text>
            </Pressable>
          ) : (
            <View style={s.createCard}>
              <Text style={s.createTitle}>Create your property</Text>
              <Text style={s.createSubtitle}>
                You will become the owner and start with two washing machines.
              </Text>
              <FormField
                label="Property Name"
                placeholder="e.g. Green Nest PG"
                value={propertyName}
                onChangeText={t => { setPropertyName(t); setCreateError(''); }}
                autoCapitalize="words"
              />
              <FormField
                label="Location (optional)"
                placeholder="e.g. Ground Floor"
                value={propertyLocation}
                onChangeText={t => { setPropertyLocation(t); setCreateError(''); }}
              />
              {createError ? <Text style={s.formError}>{createError}</Text> : null}
              <PrimaryButton
                label={creating ? 'Creating property…' : 'Create Property'}
                onPress={handleCreateProperty}
                disabled={creating || loading}
              />
              <Pressable
                style={s.cancelCreateBtn}
                onPress={() => { setShowCreate(false); setCreateError(''); }}
              >
                <Text style={s.cancelCreateText}>Cancel</Text>
              </Pressable>
            </View>
          )}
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
  backBtn: { marginBottom: 24, alignSelf: 'flex-start' },
  backText: { fontSize: 15, fontWeight: '600', color: C.green },
  iconBox: {
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: C.greenLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: C.text,
    letterSpacing: -0.4,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: C.muted,
    lineHeight: 21,
    marginBottom: 28,
  },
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
  continueBtn: { marginBottom: 20 },
  ownerLink: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  ownerLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: C.green,
  },
  createCard: {
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: C.border,
    padding: 18,
    marginTop: 4,
  },
  createTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: C.text,
    marginBottom: 4,
  },
  createSubtitle: {
    fontSize: 12,
    color: C.muted,
    lineHeight: 18,
    marginBottom: 14,
  },
  formError: {
    fontSize: 13,
    color: C.error,
    marginBottom: 10,
    lineHeight: 18,
  },
  cancelCreateBtn: {
    alignItems: 'center',
    paddingVertical: 10,
    marginTop: 6,
  },
  cancelCreateText: {
    fontSize: 13,
    color: C.muted,
    fontWeight: '600',
  },
});
