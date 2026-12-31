/**
 * src/app/(auth)/join-pg.tsx
 * Enter invitation code or scan QR to join a PG.
 *
 * Phase 1: captures and stores the invitation code locally. Server-side
 * invite verification and property membership linking are implemented in
 * the property-onboarding phase.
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
import { setPendingInviteCode } from '@/store/appState';

const C = {
  green:     '#174D3A',
  greenLight:'#EBF2ED',
  cream:     '#FAF6F0',
  white:     '#FFFFFF',
  text:      '#111E18',
  muted:     '#6B7F74',
  border:    '#D8E0D9',
} as const;

export default function JoinPGScreen() {
  const [code,    setCode]    = useState('');
  const [error,   setError]   = useState('');
  const [loading, setLoading] = useState(false);

  async function handleContinue() {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) { setError('Please enter an invitation code.'); return; }
    if (trimmed.length < 4) {
      setError('Enter the full invitation code from your PG admin.');
      return;
    }
    setError('');
    setLoading(true);
    await setPendingInviteCode(trimmed);
    setLoading(false);
    router.push('/(auth)/profile-setup' as any);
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
            Ask your PG admin for an invitation code, or scan the QR code on the notice board.
          </Text>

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
            label={loading ? 'Saving…' : 'Continue'}
            onPress={handleContinue}
            disabled={loading}
            style={s.continueBtn}
          />

          {/* QR Divider */}
          <View style={s.dividerRow}>
            <View style={s.dividerLine} />
            <Text style={s.dividerText}>or</Text>
            <View style={s.dividerLine} />
          </View>

          {/* QR Scan placeholder */}
          <Pressable
            style={s.qrBox}
            onPress={() => Alert.alert(
              'Scan QR',
              'QR scanning requires a development build with camera access. Enter the code manually for now.',
            )}
          >
            <SymbolView
              name={{ ios: 'qrcode.viewfinder', android: 'qr_code_scanner', web: 'qr_code_scanner' } as any}
              size={36}
              tintColor={C.green}
            />
            <Text style={s.qrTitle}>Scan QR Code</Text>
            <Text style={s.qrSub}>Camera access required (development build)</Text>
          </Pressable>

          <Text style={s.mockNote}>
            ⓘ  Your invitation code is saved on this device. Server-side
            verification and property linking will be enabled with property onboarding.
          </Text>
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
  continueBtn: { marginBottom: 24 },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: C.border },
  dividerText: { fontSize: 13, color: C.muted, fontWeight: '500' },
  qrBox: {
    backgroundColor: C.white,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: C.border,
    borderStyle: 'dashed',
    padding: 24,
    alignItems: 'center',
    gap: 8,
    marginBottom: 20,
  },
  qrTitle: { fontSize: 15, fontWeight: '700', color: C.text },
  qrSub: { fontSize: 12, color: C.muted, textAlign: 'center' },
  mockNote: {
    fontSize: 11,
    color: C.muted,
    textAlign: 'center',
    fontStyle: 'italic',
    lineHeight: 16,
  },
});
