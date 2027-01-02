/**
 * src/app/(tabs)/profile/index.tsx
 * Resident profile — level card, real stats, settings, property switching,
 * and logout.
 *
 * Stats and levels are derived from server-backed completed wash history for
 * the active property. Drying remains explicitly demo-only.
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
import { getActiveSession, type ActiveSession } from '@/data/mockData';
import { useWorkspace } from '@/hooks/useActiveProperty';
import { useSessionHistory } from '@/hooks/useSessionHistory';
import {
  getMockProfile,
  getCachedProfile,
  subscribeAppState,
  type MockProfile,
} from '@/store/appState';
import { signOutResident } from '@/store/authStore';
import { subscribeInventory } from '@/store/inventoryStore';
import { getSessionHistory } from '@/store/sessionHistoryStore';
import { selectProperty } from '@/store/workspaceStore';
import {
  countOwnWashes,
  countPropertyWashesThisMonth,
  getWashLevel,
} from '@/lib/gamification';
import {
  DecorativeBubbles,
  LevelCard,
  LiveDot,
  NestIcon,
  Icons,
  PressableScale,
  worldStyles,
} from '@/components/ui/NestWorld';

// ─── Settings row ─────────────────────────────────────────────────────────────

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

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function ProfileScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const properties = workspace.properties;
  const propertyId = property?.propertyId;

  const historySnapshot = useSessionHistory(propertyId);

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

  const handleSwitchProperty = async (nextPropertyId: string) => {
    if (nextPropertyId === propertyId) return;
    const switched = await selectProperty(nextPropertyId);
    if (!switched) {
      Alert.alert(
        'Unable to Switch Property',
        'That property is no longer available to your account.',
      );
      return;
    }
    setSession(getActiveSession());
    getSessionHistory(nextPropertyId).catch(() => {});
  };

  const activePropertyName = property?.propertyName || 'No property yet';
  const canManageProperty = property?.role === 'owner' || property?.role === 'admin';
  const displayName = profile?.name?.trim() || 'Resident';
  const displayRoom = profile?.room?.trim();
  const initials = displayName.slice(0, 1).toUpperCase();

  const history = historySnapshot.history;
  const ownWashes = countOwnWashes(history);
  const level = getWashLevel(ownWashes);
  const washesThisMonth = countPropertyWashesThisMonth(history);
  const totalPropertySessions = history.length;

  const handlePropertyPress = () => {
    if (!property) {
      router.push('/(auth)/join-pg' as any);
      return;
    }
    const lines = [
      property.propertyName,
      property.location ? property.location : null,
      `Role: ${property.role}`,
      profile?.room ? `Room: ${profile.room}` : null,
    ]
      .filter(Boolean)
      .join('\n');
    Alert.alert('Property', lines);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        {/* Hero */}
        <View style={styles.hero}>
          <DecorativeBubbles tone="dark" />
          <View style={styles.heroTopRow}>
            <Text style={styles.heroTitle}>Profile</Text>
            {property ? (
              <View style={styles.roleChip}>
                <Text style={styles.roleChipText}>{property.role.toUpperCase()}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.avatarContainer}>
            <View style={styles.avatarRing}>
              <View style={styles.avatar}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
            </View>
            <Text style={styles.residentName}>{displayName}</Text>
            <Text style={styles.residentProperty}>{activePropertyName}</Text>
            {displayRoom ? (
              <View style={styles.blockPill}>
                <Text style={styles.blockPillText}>Room {displayRoom}</Text>
              </View>
            ) : null}
          </View>

          <LevelCard
            variant="dark"
            level={level.level}
            title={level.title}
            ownWashes={level.ownWashes}
            progress={level.progress}
            toNext={level.toNext}
          />
        </View>

        <View style={styles.body}>
          {!property && (
            <View style={styles.workspaceStateCard}>
              <Text style={styles.workspaceStateTitle}>
                {workspace.status === 'error'
                  ? 'Could not load your property'
                  : workspace.status === 'no_property'
                    ? 'Join or create your PG'
                    : 'Loading your property…'}
              </Text>
              {workspace.status === 'error' && (
                <Text style={styles.workspaceStateBody}>
                  {workspace.error || 'Please check your connection and try again.'}
                </Text>
              )}
              {workspace.status === 'no_property' && (
                <PressableScale
                  style={[worldStyles.primaryBtn, { marginTop: 12, paddingVertical: 12 }]}
                  onPress={() => router.push('/(auth)/join-pg' as any)}
                >
                  <Text style={worldStyles.primaryBtnText}>Set Up Your PG →</Text>
                </PressableScale>
              )}
            </View>
          )}

          {/* Stats derived from server-backed history */}
          {propertyId && (
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={[styles.statValue, { color: W.forest }]}>{washesThisMonth}</Text>
                <Text style={styles.statLabel}>This month</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={[styles.statValue, { color: '#8A6312' }]}>{totalPropertySessions}</Text>
                <Text style={styles.statLabel}>Property sessions</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={[styles.statValue, { color: '#2A7090' }]}>{ownWashes}</Text>
                <Text style={styles.statLabel}>Your washes</Text>
              </View>
            </View>
          )}

          {/* Active Session Summary */}
          {session && (
            <PressableScale
              style={styles.sessionSummaryCard}
              onPress={() => router.push('/session' as any)}
              accessibilityLabel="Open active session"
            >
              <View style={styles.sessionSummaryLeft}>
                <LiveDot color={W.mint} size={7} />
                <Text style={styles.sessionSummaryTitle}>Active session</Text>
              </View>
              <Text style={styles.sessionSummaryMachine} numberOfLines={1}>
                {session.machineName} → View
              </Text>
            </PressableScale>
          )}

          {/* Laundry settings */}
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
                badge="DEMO"
                onPress={() => router.push({ pathname: '/drying' } as any)}
              />
            </View>
          </View>

          {canManageProperty && (
            <View style={styles.settingsGroup}>
              <Text style={styles.settingsGroupLabel}>MANAGEMENT</Text>
              <View style={styles.settingsCard}>
                <SettingsRow
                  icon="🛠️"
                  label="Owner Tools"
                  value={property?.role === 'owner' ? 'Owner' : 'Admin'}
                  onPress={() => router.push('/profile/owner-tools' as any)}
                />
              </View>
            </View>
          )}

          <View style={styles.settingsGroup}>
            <Text style={styles.settingsGroupLabel}>ACCOUNT</Text>
            <View style={styles.settingsCard}>
              <SettingsRow
                icon="🏠"
                label="Property"
                value={activePropertyName}
                onPress={handlePropertyPress}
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
                    'Wash completion push notifications are not set up yet. Your active session screen shows live server-backed progress.',
                  )
                }
              />
              <View style={styles.settingsDivider} />
              <SettingsRow
                icon="🌗"
                label="Appearance"
                value="Light"
                onPress={() =>
                  Alert.alert('Appearance', 'Nest currently ships with the light Nest Laundry World theme.')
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
                icon="📋"
                label="Community Rules"
                onPress={() =>
                  Alert.alert(
                    'Community Rules',
                    '• Collect clothes promptly after your cycle ends.\n• Limit sessions to 2 washes per day.\n• Report machine issues to the floor admin.\n• Do not overload the machines.',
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
            <View style={styles.footerBadge}>
              <Text style={styles.footerLogo}>🌿 Nest</Text>
            </View>
            <Text style={styles.footerVersion}>Version 1.0.0 · Shared Laundry</Text>
            <Text style={styles.footerDisclaimer}>
              Shared laundry, memberships, and live updates use Supabase. Drying spaces remain demo
              data until backend support is added.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: W.forest },
  scroll: { flex: 1, backgroundColor: W.bg },

  // Hero
  hero: {
    backgroundColor: W.forest,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 24,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3 },
  roleChip: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  roleChipText: { fontSize: 9, fontWeight: '900', color: W.mint, letterSpacing: 1 },
  avatarContainer: { alignItems: 'center', paddingVertical: 14, gap: 6 },
  avatarRing: {
    padding: 3,
    borderRadius: 42,
    borderWidth: 2,
    borderColor: 'rgba(242,193,78,0.65)',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: W.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: { fontSize: 28, fontWeight: '900', color: '#5B3E07' },
  residentName: { fontSize: 21, fontWeight: '800', color: '#FFFFFF' },
  residentProperty: { fontSize: 12.5, color: 'rgba(255,255,255,0.7)', fontWeight: '500' },
  blockPill: {
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginTop: 2,
  },
  blockPillText: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },

  // Body
  body: {
    backgroundColor: W.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -18,
    paddingTop: 18,
    paddingBottom: 36,
  },

  // Stats
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    marginBottom: 18,
  },
  statCard: {
    flex: 1,
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  statValue: { fontSize: 24, fontWeight: '900', marginBottom: 3, letterSpacing: -0.5 },
  statLabel: {
    fontSize: 9.5,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 13,
    fontWeight: '700',
  },

  // Session summary
  sessionSummaryCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: W.forest,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginHorizontal: 16,
    marginBottom: 18,
    gap: 10,
    elevation: 3,
    shadowColor: W.forest,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 8,
  },
  sessionSummaryLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sessionSummaryTitle: { fontSize: 13.5, fontWeight: '800', color: '#FFFFFF' },
  sessionSummaryMachine: {
    fontSize: 12.5,
    color: W.mint,
    fontWeight: '700',
    flexShrink: 1,
  },

  // Settings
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
  settingsValue: {
    fontSize: 12,
    color: W.faint,
    fontWeight: '600',
    maxWidth: 140,
  },
  settingsDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: W.border,
    marginLeft: 58,
  },

  // Workspace state / property switcher
  workspaceStateCard: {
    marginHorizontal: 16,
    marginBottom: 18,
    backgroundColor: W.surface,
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: W.border,
  },
  workspaceStateTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: W.ink,
    textAlign: 'center',
  },
  workspaceStateBody: {
    fontSize: 12,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 18,
    marginTop: 4,
  },
  propertySwitchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  propertySwitchChip: {
    backgroundColor: W.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: W.border,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  propertySwitchChipActive: {
    backgroundColor: W.forest,
    borderColor: W.forest,
  },
  propertySwitchChipText: {
    fontSize: 13,
    fontWeight: '800',
    color: W.ink,
  },
  propertySwitchChipRole: {
    fontSize: 10,
    color: W.muted,
    marginTop: 1,
    textTransform: 'capitalize',
    fontWeight: '600',
  },
  propertySwitchChipTextActive: { color: '#FFFFFF' },

  // Footer
  footer: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 12,
    gap: 4,
  },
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
