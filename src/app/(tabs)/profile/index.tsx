/**
 * src/app/(tabs)/profile/index.tsx
 * Resident profile screen — active session link, settings, and logout.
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

import { NestColors } from '@/constants/theme';
import { getActiveSession, getActiveInventory, type ActiveSession } from '@/data/mockData';
import {
  getMockProfile,
  getCachedProfile,
  subscribeAppState,
  type MockProfile,
} from '@/store/appState';
import { signOutResident } from '@/store/authStore';
import { subscribeInventory } from '@/store/inventoryStore';
import { getCachedSessionHistory, getSessionHistory } from '@/store/sessionHistoryStore';

// ─── Profile Section ──────────────────────────────────────────────────────────

function ProfileAvatar({ profile }: { profile: MockProfile | null }) {
  const displayName = profile?.name?.trim() || 'Resident';
  const displayRoom = profile?.room?.trim();
  const displayProperty = getActiveInventory().propertyName;
  const initials = displayName.slice(0, 1).toUpperCase();

  return (
    <View style={styles.avatarContainer}>
      <View style={styles.avatar}>
        <Text style={styles.avatarInitials}>{initials}</Text>
      </View>
      <Text style={styles.residentName}>{displayName}</Text>
      <Text style={styles.residentProperty}>{displayProperty}</Text>
      {displayRoom ? (
        <View style={styles.blockPill}>
          <Text style={styles.blockPillText}>{displayRoom}</Text>
        </View>
      ) : null}
    </View>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────

type ProfileStat = { label: string; value: string; accent: string };

function ProfileStats() {
  // Real counts derived from completed session history
  const [stats, setStats] = useState<ProfileStat[]>(() => buildStats());

  useEffect(() => {
    // Refresh stats when history is loaded or inventory changes
    const unsub = subscribeInventory(() => {
      setStats(buildStats());
    });
    // Also trigger a fresh async read so the first render reflects persisted data
    const propId = getActiveInventory().propertyId;
    getSessionHistory(propId).then(() => setStats(buildStats())).catch(() => {});
    return unsub;
  }, []);

  return (
    <View style={styles.statsRow}>
      {stats.map(stat => (
        <View key={stat.label} style={styles.statCard}>
          <Text style={[styles.statValue, { color: stat.accent }]}>{stat.value}</Text>
          <Text style={styles.statLabel}>{stat.label}</Text>
        </View>
      ))}
    </View>
  );
}

function buildStats(): ProfileStat[] {
  const propId = getActiveInventory().propertyId;
  const history = getCachedSessionHistory(propId);

  // Count washes completed this calendar month
  const now = new Date();
  const thisMonth = history.filter(s => {
    try {
      const d = new Date(s.completedAt);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    } catch {
      return false;
    }
  }).length;

  const total = history.length;

  return [
    { label: 'Washes This Month', value: String(thisMonth), accent: NestColors.forestGreen },
    { label: 'Total Sessions', value: String(total), accent: NestColors.sageGreen },
    { label: 'On This Device', value: total > 0 ? `${total} logged` : '—', accent: NestColors.accent },
  ];
}

// ─── Settings Row ─────────────────────────────────────────────────────────────

type SettingsRowProps = {
  icon: string;
  label: string;
  value?: string;
  onPress: () => void;
  destructive?: boolean;
};

function SettingsRow({ icon, label, value, onPress, destructive }: SettingsRowProps) {
  return (
    <Pressable
      style={styles.settingsRow}
      onPress={onPress}
      android_ripple={{ color: 'rgba(0,0,0,0.05)' }}
    >
      <View style={styles.settingsLeft}>
        <Text style={styles.settingsIcon}>{icon}</Text>
        <Text style={[styles.settingsLabel, destructive && styles.settingsLabelDestructive]}>
          {label}
        </Text>
      </View>
      <View style={styles.settingsRight}>
        {value && <Text style={styles.settingsValue}>{value}</Text>}
        <Text style={styles.settingsChevron}>›</Text>
      </View>
    </Pressable>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const [session, setSession] = useState<ActiveSession | null>(() => getActiveSession());
  const [profile, setProfile] = useState<MockProfile | null>(() => getCachedProfile());

  useEffect(() => {
    getMockProfile().then((p) => {
      if (p) setProfile(p);
    });

    const unsubApp = subscribeAppState(() => {
      getMockProfile().then((p) => setProfile(p));
    });

    const unsub = subscribeInventory(() => {
      setSession(getActiveSession());
    });
    return () => {
      unsub();
      unsubApp();
    };
  }, []);

  const activeProperty = getActiveInventory();

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Profile</Text>
        </View>

        <ProfileAvatar profile={profile} />
        <ProfileStats />

        {/* Active Session Summary */}
        {session && (
          <Pressable
            style={styles.sessionSummaryCard}
            onPress={() => router.push('/session' as any)}
          >
            <View style={styles.sessionSummaryLeft}>
              <View style={styles.sessionLiveDot} />
              <Text style={styles.sessionSummaryTitle}>Active Session</Text>
            </View>
            <Text style={styles.sessionSummaryMachine}>
              {session.machineName} → View
            </Text>
          </Pressable>
        )}

        {/* Settings Groups */}
        <View style={styles.settingsGroup}>
          <Text style={styles.settingsGroupLabel}>LAUNDRY</Text>
          <View style={styles.settingsCard}>
            <SettingsRow
              icon="🫧"
              label="My Sessions"
              onPress={() => router.push({ pathname: '/session' } as any)}
            />
            <View style={styles.settingsDivider} />
            <SettingsRow
              icon="📊"
              label="Usage History"
              onPress={() => router.push('/profile/history' as any)}
            />
            <View style={styles.settingsDivider} />
            <SettingsRow
              icon="💨"
              label="Drying Reservations"
              onPress={() => router.push({ pathname: '/drying' } as any)}
            />
          </View>
        </View>

        <View style={styles.settingsGroup}>
          <Text style={styles.settingsGroupLabel}>ACCOUNT</Text>
          <View style={styles.settingsCard}>
            <SettingsRow
              icon="🏠"
              label="Property"
              value={activeProperty.propertyName}
              onPress={() =>
                Alert.alert(
                  'Property',
                  `${activeProperty.propertyName}\n${profile?.room || 'Room 204'}`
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
              value="Enabled"
              onPress={() =>
                Alert.alert(
                  'Notifications',
                  'Notification settings will be available in a future update.'
                )
              }
            />
            <View style={styles.settingsDivider} />
            <SettingsRow
              icon="🌗"
              label="Appearance"
              value="System"
              onPress={() => Alert.alert('Appearance', 'Theme settings coming soon.')}
            />
          </View>
        </View>

        <View style={styles.settingsGroup}>
          <Text style={styles.settingsGroupLabel}>ABOUT</Text>
          <View style={styles.settingsCard}>
            <SettingsRow
              icon="ℹ️"
              label="App Version"
              value="1.0.0 (Phase 1)"
              onPress={() => { }}
            />
            <View style={styles.settingsDivider} />
            <SettingsRow
              icon="📋"
              label="Community Rules"
              onPress={() => Alert.alert('Community Rules', '• Collect clothes promptly after your cycle ends.\n• Limit sessions to 2 washes per day.\n• Report machine issues to the floor admin.\n• Do not overload the machines.')}
            />
          </View>
        </View>

        <View style={styles.settingsGroup}>
          <View style={styles.settingsCard}>
            <SettingsRow
              icon="🚪"
              label="Log Out"
              onPress={() =>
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
                )
              }
              destructive
            />
          </View>
        </View>

        {/* App info footer */}
        <View style={styles.footer}>
          <Text style={styles.footerLogo}>🌿 Nest</Text>
          <Text style={styles.footerVersion}>Version 1.0.0 · Shared Laundry</Text>
          <Text style={styles.footerDisclaimer}>
            Shared laundry and drying space management for PG residents.
          </Text>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: NestColors.warmOffWhite },

  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: NestColors.darkText,
    letterSpacing: -0.3,
  },

  // Avatar
  avatarContainer: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: NestColors.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: NestColors.forestGreen,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  avatarInitials: { fontSize: 32, fontWeight: '800', color: '#FFFFFF' },
  residentName: { fontSize: 22, fontWeight: '800', color: NestColors.darkText },
  residentProperty: { fontSize: 13, color: NestColors.secondaryText },
  blockPill: {
    backgroundColor: NestColors.forestGreen + '15',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 5,
    marginTop: 2,
  },
  blockPillText: { fontSize: 12, fontWeight: '700', color: NestColors.forestGreen },

  // Stats
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  statValue: { fontSize: 22, fontWeight: '800', marginBottom: 4 },
  statLabel: { fontSize: 10, color: NestColors.secondaryText, textAlign: 'center', lineHeight: 14 },

  // Session summary
  sessionSummaryCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: NestColors.forestGreen,
    borderRadius: 16,
    padding: 14,
    marginHorizontal: 16,
    marginBottom: 20,
    elevation: 3,
    shadowColor: NestColors.forestGreen,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  sessionSummaryLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sessionLiveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#6EE7B7' },
  sessionSummaryTitle: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  sessionSummaryMachine: { fontSize: 13, color: 'rgba(255,255,255,0.8)', fontWeight: '600' },

  // Settings
  settingsGroup: { marginBottom: 20, paddingHorizontal: 16 },
  settingsGroupLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: NestColors.secondaryText,
    letterSpacing: 1.3,
    marginBottom: 8,
    paddingLeft: 4,
  },
  settingsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  settingsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  settingsLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  settingsIcon: { fontSize: 18, width: 26, textAlign: 'center' },
  settingsLabel: { fontSize: 15, color: NestColors.darkText, fontWeight: '500' },
  settingsLabelDestructive: { color: NestColors.occupied },
  settingsRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  settingsValue: { fontSize: 13, color: NestColors.secondaryText },
  settingsChevron: { fontSize: 20, color: NestColors.border, fontWeight: '300' },
  settingsDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: NestColors.border,
    marginLeft: 54,
  },

  // Footer
  footer: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
    gap: 4,
  },
  footerLogo: { fontSize: 20 },
  footerVersion: { fontSize: 12, color: NestColors.secondaryText, fontWeight: '500' },
  footerDisclaimer: {
    fontSize: 11,
    color: NestColors.secondaryText,
    textAlign: 'center',
    lineHeight: 16,
    marginTop: 4,
    fontStyle: 'italic',
    opacity: 0.8,
  },
});

