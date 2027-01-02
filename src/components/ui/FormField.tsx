/**
 * src/components/ui/FormField.tsx
 * Reusable labeled text input for auth forms.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  TextInputProps,
  ViewStyle,
} from 'react-native';
import { SymbolView } from 'expo-symbols';

import { NestWorld as W } from '@/constants/theme';

const C = {
  green: W.forest,
  border: W.border,
  bg: W.surface,
  label: '#374840',
  input: W.ink,
  muted: W.faint,
  error: '#B5482F',
  errorBg: W.coralSoft,
  focus: W.forest,
} as const;

type Props = TextInputProps & {
  label: string;
  error?: string;
  isPassword?: boolean;
  containerStyle?: ViewStyle;
};

export function FormField({
  label,
  error,
  isPassword = false,
  containerStyle,
  ...rest
}: Props) {
  const [focused, setFocused] = useState(false);
  const [visible, setVisible] = useState(false);

  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          focused && styles.inputRowFocused,
          !!error && styles.inputRowError,
        ]}
      >
        <TextInput
          style={styles.input}
          placeholderTextColor={C.muted}
          secureTextEntry={isPassword && !visible}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCapitalize={isPassword ? 'none' : rest.autoCapitalize}
          autoCorrect={false}
          {...rest}
        />
        {isPassword && (
          <Pressable
            onPress={() => setVisible((v) => !v)}
            style={styles.eyeBtn}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          >
            <SymbolView
              name={
                visible
                  ? ({ ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' } as any)
                  : ({ ios: 'eye', android: 'visibility', web: 'visibility' } as any)
              }
              size={18}
              tintColor={C.muted}
            />
          </Pressable>
        )}
      </View>
      {!!error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        disabled && styles.btnDisabled,
        pressed && styles.btnPressed,
        style,
      ]}
      android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
    >
      <Text style={styles.btnText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 16 },
  label: {
    fontSize: 12.5,
    fontWeight: '800',
    color: C.label,
    marginBottom: 7,
    letterSpacing: 0.2,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.bg,
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 15,
    paddingHorizontal: 14,
    height: 52,
  },
  inputRowFocused: { borderColor: C.focus, backgroundColor: W.surfaceWarm },
  inputRowError: { borderColor: C.error, backgroundColor: C.errorBg },
  input: {
    flex: 1,
    fontSize: 15,
    color: C.input,
    paddingVertical: 0,
  },
  eyeBtn: { paddingLeft: 8, paddingVertical: 4 },
  errorText: {
    fontSize: 12,
    color: C.error,
    marginTop: 5,
    marginLeft: 2,
    fontWeight: '600',
  },
  btn: {
    backgroundColor: W.forest,
    borderRadius: 17,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: W.forest,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
  },
  btnDisabled: { backgroundColor: W.sage, elevation: 0, shadowOpacity: 0 },
  btnPressed: { opacity: 0.88, transform: [{ scale: 0.99 }] },
  btnText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
});
