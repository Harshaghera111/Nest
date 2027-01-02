/**
 * src/app/owner/profile.tsx
 * Owner / admin account & property management profile.
 *
 * Handles account info, property switching, server-backed scope notice, and
 * sign out. This is the owner-side account hub — resident laundry settings
 * (active session, drying demo, level card) intentionally do not appear here.
 */

import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NestWorld as W } from '@/constants/theme';
import { useOwnerTools } from '@/hooks/useOwnerTools';
import { useWorkspace } from '@/hooks/useActiveProperty';
import {
  getCachedProfile,
  getMockProfile,
  subscribeAppState,
  type MockProfile,
} from '@/store/appState';
import { signOutResident } from '@/store/authStore';
import { selectProperty } from '@/store/workspaceStore';
import {
  DecorativeBubbles,
  FloatingBubbles,
  Icons,
  NestIcon,
  WorldHeader,
} from '@/components/ui/NestWorld';

type SettingsRowProps = {
  icon: string;
  label: string;
  value?: string;
  onPress: () => void;
  destructive?: boolean;
  badge?: string;
};

function SettingsRow({ icon, label, value, onPress, destructive, badge }: SettingsRowProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.settingsRow, pressed && { backgroundColor: W.bg }]}
      onPress={onPress}
      android_ripple={{ color: 'rgba(0,0,0,0.04)' }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={styles.settingsLeft}>
        <View
          style={[
            styles.settingsIconWrap,
            destructive && { backgroundColor: W.coralSoft },
          ]}
        >
          <Text style={styles.settingsIcon}>{icon}</Text>
        </View>
        <Text style={[styles.settingsLabel, destructive && styles.settingsLabelDestructive]}>
          {label}
        </Text>
        {badge ? (
          <View style={styles.rowBadge}>
            <Text style={styles.rowBadgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <View style={styles.settingsRight}>
        {value ? (
          <Text style={styles.settingsValue} numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        <NestIcon name={Icons.chevronRight} size={14} color={W.faint} />
      </View>
    </Pressable>
  );
}

export default function OwnerProfileScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const properties = workspace.properties;
  const propertyId = property?.propertyId ?? '';
  const role = property?.role;
  const canManage = role === 'owner' || role === 'admin';
  const { snapshot } = useOwnerTools(propertyId, canManage);

  const [profile, setProfile] = useState<MockProfile | null>(() => getCachedProfile());
  const [nowMs, setNowMs] = useState(0);

  useEffect(() => {
    getMockProfile().then((p) => {
      if (p) setProfile(p);
    });
    const unsub = subscribeAppState(() => {
      getMockProfile().then((p) => setProfile(p));
    });
    const first = setTimeout(() => setNowMs(Date.now()), 0);
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => {
      unsub();
      clearTimeout(first);
      clearInterval(timer);
    };
  }, []);

  const displayName =
    profile?.name?.trim() || (role === 'owner' ? 'Property Owner' : 'Property Admin');
  const displayRoom = profile?.room?.trim();
  const initials = displayName.slice(0, 1).toUpperCase();
  const roleLabel = role === 'owner' ? 'Owner' : 'Admin';
  const members = snapshot?.members ?? [];
  const activeInvites = (snapshot?.invites ?? []).filter(
    (invite) =>
      !invite.revokedAt &&
      !(invite.expiresAt && new Date(invite.expiresAt).getTime() <= nowMs) &&
      (invite.maxUses === null || invite.usesCount < invite.maxUses),
  ).length;

  const handleSwitchProperty = async (nextPropertyId: string) => {
    if (!nextPropertyId || nextPropertyId === propertyId) return;
    const switched = await selectProperty(nextPropertyId);
    if (!switched) {
      Alert.alert(
        'Unable to Switch Property',
        'That property is no longer available to your account.',
      );
    }
  };

  const handleSignOut = () => {
    Alert.alert(
      'Log Out',
      'Are you sure you want to log out? You will return to the sign-in screen.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            await signOutResident();
            router.replace('/(auth)/login' as any);
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      <WorldHeader
        title="Profile"
        subtitle={`${roleLabel} account`}
        leading={
          <View style={styles.leadingIcon}>
            <NestIcon name={Icons.person} size={19} color="#FFFFFF" />
          </View>
        }
      >
        <View style={styles.heroCard}>
          <DecorativeBubbles tone="dark" style={{ opacity: 0.55 }} />
          <FloatingBubbles count={4} tone="dark" />
          <View style={styles.avatarRing}>
            <View style={styles.avatar}>
              <Text style={styles.avatarInitials}>{initials}</Text>
            </View>
          </View>
          <Text style={styles.ownerName} numberOfLines={1}>
            {displayName}
          </Text>
          <Text style={styles.ownerProperty} numberOfLines={1}>
            {property?.propertyName || 'No property selected'}
            {property?.location ? ` · ${property.location}` : ''}
          </Text>
          <View style={styles.rolePill}>
            <NestIcon name={Icons.shield} size={11} color={W.mint} />
            <Text style={styles.rolePillText}>{roleLabel.toUpperCase()}</Text>
            {displayRoom ? <Text style={styles.rolePillText}> · ROOM {displayRoom}</Text> : null}
          </View>
        </View>
      </WorldHeader>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {property ? (
          <View style={styles.scopeCard}>
            <Text style={styles.scopeKicker}>PROPERTY SCOPE</Text>
            <View style={styles.scopeStats}>
              <View style={styles.scopeStat}>
                <Text style={styles.scopeStatValue}>{members.length}</Text>
                <Text style={styles.scopeStatLabel}>Members</Text>
              </View>
              <View style={styles.scopeDivider} />
              <View style={styles.scopeStat}>
                <Text style={styles.scopeStatValue}>{activeInvites}</Text>
                <Text style={styles.scopeStatLabel}>Active invites</Text>
              </View>
              <View style={styles.scopeDivider} />
              <View style={styles.scopeStat}>
                <Text style={styles.scopeStatValue}>
                  {members.filter((m) => m.hasActiveSession).length}
                </Text>
                <Text style={styles.scopeStatLabel}>Washing now</Text>
              </View>
            </View>
          </View>
        ) : null}

        <View style={styles.settingsGroup}>
          <Text style={styles.settingsGroupLabel}>ACCOUNT</Text>
          <View style={styles.settingsCard}>
            <SettingsRow
              icon="🏠"
              label="Property"
              value={property?.propertyName || 'Not set'}
              onPress={() =>
                Alert.alert(
                  'Property',
                  [
                    property?.propertyName || 'No property',
                    property?.location || null,
                    property ? `Role: ${property.role}` : null,
                    profile?.room ? `Room: ${profile.room}` : null,
                  ]
                    .filter(Boolean)
                    .join('\n'),
                )
              }
            />
            <View style={styles.settingsDivider} />
            <SettingsRow
              icon="📧"
              label="Email"
              value={profile?.email || 'Not provided'}
              onPress={() =>
                Alert.alert('Account Email', profile?.email || 'No email registered.')
              }
            />
            <View style={styles.settingsDivider} />
            <SettingsRow
              icon="🔔"
              label="Notifications"
              value="Coming soon"
              onPress={() =>
                Alert.alert(
                  'Notifications',
                  'Wash completion push notifications are not set up yet. The owner console shows live sessions backed by Supabase.',
                )
              }
            />
          </View>
        </View>

        {properties.length > 1 && (
          <View style={styles.settingsGroup}>
            <Text style={styles.settingsGroupLabel}>SWITCH PROPERTY</Text>
            <View style={styles.propertySwitchRow}>
              {properties.map((item) => {
                const isActive = item.propertyId === propertyId;
                return (
                  <Pressable
                    key={item.propertyId}
                    style={[
                      styles.propertySwitchChip,
                      isActive && styles.propertySwitchChipActive,
                    ]}
                    onPress={() => handleSwitchProperty(item.propertyId)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                  >
                    <Text
                      style={[
                        styles.propertySwitchChipText,
                        isActive && styles.propertySwitchChipTextActive,
                      ]}
                    >
                      {item.propertyName}
                    </Text>
                    <Text
                      style={[
                        styles.propertySwitchChipRole,
                        isActive && styles.propertySwitchChipTextActive,
                      ]}
                    >
                      {item.role}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <View style={styles.settingsGroup}>
          <Text style={styles.settingsGroupLabel}>ABOUT</Text>
          <View style={styles.settingsCard}>
            <SettingsRow
              icon="ℹ️"
              label="App Version"
              value="1.0.0"
              onPress={() => {}}
            />
            <View style={styles.settingsDivider} />
            <SettingsRow
              icon="🛡️"
              label="Owner Console"
              value="Management only"
              onPress={() =>
                Alert.alert(
                  'Owner Console',
                  'Owners and admins manage residents, invites, machines, active wash sessions, and property activity. Resident wash controls live in the resident app and are intentionally hidden here.',
                )
              }
            />
          </View>
        </View>

        <View style={styles.settingsGroup}>
          <View style={styles.settingsCard}>
            <SettingsRow
              icon="🚪"
              label="Log Out"
              onPress={handleSignOut}
              destructive
            />
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.footerBadge}>
            <Text style={styles.footerLogo}>🌿 Nest</Text>
          </View>
          <Text style={styles.footerVersion}>Version 1.0.0 · Owner Console</Text>
          <Text style={styles.footerDisclaimer}>
            Properties, members, invites, machines, and wash history are synced with Supabase. Drying
            spaces are demo-only and are not part of the owner console.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: W.forest },
  leadingIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: 16,
    alignItems: 'center',
    overflow: 'hidden',
  },
  avatarRing: {
    padding: 3,
    borderRadius: 42,
    borderWidth: 2,
    borderColor: 'rgba(242,193,78,0.65)',
    backgroundColor: 'rgba(255,255,255,0.12)',
    marginBottom: 8,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: W.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { fontSize: 25, fontWeight: '900', color: '#5B3E07' },
  ownerName: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  ownerProperty: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
    fontWeight: '500',
    marginTop: 2,
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.18)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 9,
  },
  rolePillText: { fontSize: 9, fontWeight: '900', color: W.mint, letterSpacing: 1 },

  scroll: { flex: 1, backgroundColor: W.bg },
  scrollContent: { paddingTop: 16, paddingBottom: 40 },

  scopeCard: {
    marginHorizontal: 16,
    marginBottom: 18,
    backgroundColor: W.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: W.border,
    padding: 14,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  scopeKicker: {
    fontSize: 9,
    fontWeight: '900',
    color: W.faint,
    letterSpacing: 1.3,
    marginBottom: 10,
  },
  scopeStats: { flexDirection: 'row', alignItems: 'center' },
  scopeStat: { flex: 1, alignItems: 'center' },
  scopeStatValue: { fontSize: 21, fontWeight: '900', color: W.forest },
  scopeStatLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: W.muted,
    marginTop: 1,
    textAlign: 'center',
  },
  scopeDivider: { width: 1, height: 28, backgroundColor: W.border },

  settingsGroup: { marginBottom: 18, paddingHorizontal: 16 },
  settingsGroupLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: W.faint,
    letterSpacing: 1.4,
    marginBottom: 8,
    paddingLeft: 4,
  },
  settingsCard: {
    backgroundColor: W.surface,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: W.border,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  settingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  settingsLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  settingsIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: W.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingsIcon: { fontSize: 16 },
  settingsLabel: { fontSize: 14, color: W.ink, fontWeight: '700' },
  settingsLabelDestructive: { color: '#B5482F' },
  rowBadge: {
    backgroundColor: W.goldSoft,
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#F0DEAE',
  },
  rowBadgeText: { fontSize: 8, fontWeight: '900', color: '#7A560B', letterSpacing: 0.6 },
  settingsRight: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  settingsValue: { fontSize: 12, color: W.faint, fontWeight: '600', maxWidth: 150 },
  settingsDivider: { height: StyleSheet.hairlineWidth, backgroundColor: W.border, marginLeft: 58 },

  propertySwitchRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  propertySwitchChip: {
    backgroundColor: W.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: W.border,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  propertySwitchChipActive: { backgroundColor: W.forest, borderColor: W.forest },
  propertySwitchChipText: { fontSize: 13, fontWeight: '800', color: W.ink },
  propertySwitchChipRole: {
    fontSize: 10,
    color: W.muted,
    marginTop: 1,
    textTransform: 'capitalize',
    fontWeight: '600',
  },
  propertySwitchChipTextActive: { color: '#FFFFFF' },

  footer: { alignItems: 'center', paddingHorizontal: 24, paddingVertical: 12, gap: 4 },
  footerBadge: {
    backgroundColor: W.mintSoft,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginBottom: 4,
  },
  footerLogo: { fontSize: 15, fontWeight: '800', color: W.forest },
  footerVersion: { fontSize: 11.5, color: W.muted, fontWeight: '600' },
  footerDisclaimer: {
    fontSize: 10.5,
    color: W.faint,
    textAlign: 'center',
    lineHeight: 16,
    marginTop: 4,
    fontStyle: 'italic',
  },
});
