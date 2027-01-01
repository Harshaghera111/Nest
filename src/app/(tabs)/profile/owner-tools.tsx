/**
 * src/app/(tabs)/profile/owner-tools.tsx
 * Owner/admin tools for a property:
 * - Create, share, and revoke invite codes
 * - View property members, change resident/admin roles (owner only), remove members
 * - View active wash sessions and force-complete stuck washes
 *
 * All data and mutations are enforced server-side by Supabase RLS + RPCs.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { NestColors } from '@/constants/theme';
import { useWorkspace } from '@/hooks/useActiveProperty';
import { createInviteCode } from '@/store/propertyStore';
import {
  fetchOwnerToolsSnapshot,
  forceCompleteSession,
  removePropertyMember,
  revokeInviteCode,
  updatePropertyMemberRole,
  type ActivePropertySession,
  type OwnerToolsSnapshot,
  type PropertyInvite,
  type PropertyMemberInfo,
} from '@/store/propertyAdminStore';
import { initActiveSession, initPropertyInventory } from '@/store/inventoryStore';
import { getSessionHistory } from '@/store/sessionHistoryStore';

// ─── Helpers ──────────────────────────────────────────────────────────────────

type InviteRole = 'resident' | 'admin';
type InviteExpiry = '24h' | '7d' | 'never';

const EXPIRY_OPTIONS: { key: InviteExpiry; label: string }[] = [
  { key: '24h', label: '24 hours' },
  { key: '7d', label: '7 days' },
  { key: 'never', label: 'No expiry' },
];

function formatDateTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getInviteStatus(invite: PropertyInvite): {
  label: string;
  color: string;
  bg: string;
  isActive: boolean;
} {
  if (invite.revokedAt) {
    return { label: 'Revoked', color: '#6B7280', bg: '#F3F4F6', isActive: false };
  }
  if (invite.expiresAt && new Date(invite.expiresAt).getTime() <= Date.now()) {
    return { label: 'Expired', color: '#92400E', bg: '#FEF3C7', isActive: false };
  }
  if (invite.maxUses !== null && invite.usesCount >= invite.maxUses) {
    return { label: 'Used up', color: '#6B7280', bg: '#F3F4F6', isActive: false };
  }
  return { label: 'Active', color: '#1B4332', bg: NestColors.available + '20', isActive: true };
}

function memberDisplayName(member: PropertyMemberInfo): string {
  return member.fullName.trim() || member.email.trim() || 'Resident';
}

function getSessionTiming(session: ActivePropertySession) {
  const startedMs = new Date(session.startedAt).getTime();
  const endsMs = startedMs + session.totalMinutes * 60_000;
  if (Number.isNaN(startedMs)) {
    return { startedLabel: '', remainingLabel: '' };
  }
  const remainingMinutes = Math.max(0, Math.ceil((endsMs - Date.now()) / 60_000));
  return {
    startedLabel: `Started ${formatDateTime(session.startedAt)}`,
    remainingLabel:
      remainingMinutes > 0 ? `${remainingMinutes} min left` : 'Timer elapsed · not auto-released',
  };
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function OwnerToolsScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const propertyId = property?.propertyId ?? '';
  const viewerRole = property?.role;
  const canManage = viewerRole === 'owner' || viewerRole === 'admin';

  const [snapshotState, setSnapshotState] = useState<{
    propertyId: string;
    data: OwnerToolsSnapshot;
  } | null>(null);
  const [errorState, setErrorState] = useState<{
    propertyId: string;
    message: string;
  } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [inviteRole, setInviteRole] = useState<InviteRole>('resident');
  const [inviteExpiry, setInviteExpiry] = useState<InviteExpiry>('7d');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [latestInvite, setLatestInvite] = useState<{
    propertyId: string;
    code: string;
    role: InviteRole;
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const requestIdRef = useRef(0);

  const loadSnapshot = useCallback(async () => {
    if (!propertyId || !canManage) return;
    const requestId = ++requestIdRef.current;
    setRefreshing(true);
    const result = await fetchOwnerToolsSnapshot(propertyId);
    if (requestId !== requestIdRef.current) return;
    if (result.success) {
      setSnapshotState({ propertyId, data: result.snapshot });
      setErrorState(null);
    } else {
      setErrorState({ propertyId, message: result.message });
    }
    setRefreshing(false);
  }, [propertyId, canManage]);

  useEffect(() => {
    if (!propertyId || !canManage) return;
    let cancelled = false;
    const requestId = ++requestIdRef.current;

    fetchOwnerToolsSnapshot(propertyId)
      .then((result) => {
        if (cancelled || requestId !== requestIdRef.current) return;
        if (result.success) {
          setSnapshotState({ propertyId, data: result.snapshot });
          setErrorState(null);
        } else {
          setErrorState({ propertyId, message: result.message });
        }
      })
      .catch(() => {
        if (cancelled || requestId !== requestIdRef.current) return;
        setErrorState({
          propertyId,
          message: 'Could not load owner tools. Please try again.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [propertyId, canManage]);

  if (!property) {
    if (workspace.status === 'error') {
      return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={styles.stateWrap}>
            <View style={styles.stateCard}>
              <Text style={styles.stateTitle}>Could not load your property</Text>
              <Text style={styles.stateBody}>
                {workspace.error || 'Please check your connection and try again.'}
              </Text>
              <Pressable
                style={styles.stateBtn}
                onPress={() => router.canGoBack() && router.back()}
              >
                <Text style={styles.stateBtnText}>Go Back</Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      );
    }
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.stateWrap}>
          <Text style={styles.stateBody}>
            {workspace.status === 'no_property' ? 'No property joined yet.' : 'Loading property…'}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!canManage) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.stateWrap}>
          <View style={styles.stateCard}>
            <Text style={styles.stateEmoji}>🔒</Text>
            <Text style={styles.stateTitle}>Owner or Admin Access Required</Text>
            <Text style={styles.stateBody}>
              Only the owner or an admin of {property.propertyName} can manage invite codes and
              members.
            </Text>
            <Pressable
              style={styles.stateBtn}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile' as any))}
            >
              <Text style={styles.stateBtnText}>Go Back</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const snapshot = snapshotState?.propertyId === propertyId ? snapshotState.data : null;
  const error = errorState?.propertyId === propertyId ? errorState.message : '';
  const loading = !snapshot && !error;
  const currentLatestInvite =
    latestInvite?.propertyId === propertyId ? latestInvite : null;
  const invites = snapshot?.invites ?? [];
  const members = snapshot?.members ?? [];
  const activeSessions = snapshot?.activeSessions ?? [];
  const activeInvites = invites.filter((invite) => getInviteStatus(invite).isActive).length;

  const handleCreateInvite = async () => {
    setCreatingInvite(true);
    let expiresAt: string | undefined;
    if (inviteExpiry !== 'never') {
      const expiry = new Date();
      if (inviteExpiry === '24h') {
        expiry.setHours(expiry.getHours() + 24);
      } else {
        expiry.setDate(expiry.getDate() + 7);
      }
      expiresAt = expiry.toISOString();
    }

    const result = await createInviteCode(propertyId, inviteRole, expiresAt ? { expiresAt } : undefined);
    setCreatingInvite(false);

    if (!result.success) {
      Alert.alert('Could Not Create Invite', result.message);
      return;
    }

    setLatestInvite({
      propertyId,
      code: result.code,
      role: result.role === 'admin' ? 'admin' : 'resident',
    });
    await loadSnapshot();
  };

  const handleShareInvite = async (code: string, role: InviteRole) => {
    const message = `Join ${property.propertyName} on Nest.\n\nInvitation code: ${code}\nRole: ${role}\n\nOpen Nest, sign in, and choose "Join your PG" to enter this code.`;
    try {
      await Share.share({ title: 'Nest invitation code', message });
    } catch {
      Alert.alert('Invitation Code', code);
    }
  };

  const handleRevokeInvite = (invite: PropertyInvite) => {
    Alert.alert(
      'Revoke Invite Code?',
      `Invite code ${invite.code} will stop working immediately. Existing members are not affected.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Revoke',
          style: 'destructive',
          onPress: async () => {
            setBusyKey(`invite-${invite.id}`);
            const result = await revokeInviteCode(invite.id);
            if (!result.success) {
              Alert.alert('Could Not Revoke Invite', result.message);
            } else {
              if (currentLatestInvite?.code === invite.code) setLatestInvite(null);
              await loadSnapshot();
            }
            setBusyKey(null);
          },
        },
      ],
    );
  };

  const handleToggleMemberRole = (member: PropertyMemberInfo) => {
    if (viewerRole !== 'owner') return;
    const nextRole: InviteRole = member.role === 'admin' ? 'resident' : 'admin';
    const name = memberDisplayName(member);
    Alert.alert(
      nextRole === 'admin' ? 'Promote to Admin?' : 'Change to Resident?',
      nextRole === 'admin'
        ? `${name} will be able to manage machines, invite codes, and members (except admins).`
        : `${name} will lose admin permissions and become a regular resident.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: nextRole === 'admin' ? 'Make Admin' : 'Make Resident',
          onPress: async () => {
            setBusyKey(`member-${member.userId}`);
            const result = await updatePropertyMemberRole(propertyId, member.userId, nextRole);
            if (!result.success) {
              Alert.alert('Could Not Update Role', result.message);
            } else {
              await loadSnapshot();
            }
            setBusyKey(null);
          },
        },
      ],
    );
  };

  const handleRemoveMember = (member: PropertyMemberInfo) => {
    const name = memberDisplayName(member);
    Alert.alert(
      'Remove Member?',
      `Remove ${name} from ${property.propertyName}? They will lose access to this property immediately. Members with an active wash cannot be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setBusyKey(`member-${member.userId}`);
            const result = await removePropertyMember(propertyId, member.userId);
            if (!result.success) {
              Alert.alert('Could Not Remove Member', result.message);
            } else {
              await loadSnapshot();
            }
            setBusyKey(null);
          },
        },
      ],
    );
  };

  const handleForceComplete = (session: ActivePropertySession) => {
    const timing = getSessionTiming(session);
    Alert.alert(
      'Force Complete Wash?',
      `Mark ${session.residentName}'s ${session.cycleName} on ${session.machineName} as completed and free the machine?\n\n${timing.remainingLabel}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Force Complete',
          style: 'destructive',
          onPress: async () => {
            setBusyKey(`session-${session.sessionId}`);
            const result = await forceCompleteSession(session.sessionId);
            if (!result.success) {
              Alert.alert('Could Not Complete Session', result.message);
            } else {
              await Promise.allSettled([
                initPropertyInventory(propertyId),
                initActiveSession(),
                getSessionHistory(propertyId),
              ]);
              await loadSnapshot();
            }
            setBusyKey(null);
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      {/* Navigation Header */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/profile' as any);
            }
          }}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back to Profile"
        >
          <Text style={styles.backChevron}>‹</Text>
        </Pressable>
        <View style={styles.topBarTitles}>
          <Text style={styles.topBarTitle}>Owner Tools</Text>
          <Text style={styles.topBarSub}>
            {property.propertyName} · {viewerRole}
          </Text>
        </View>
        <Pressable
          onPress={() => loadSnapshot()}
          style={styles.refreshNavBtn}
          accessibilityRole="button"
          accessibilityLabel="Refresh owner tools"
          disabled={refreshing}
        >
          <Text style={styles.refreshNavBtnText}>{refreshing ? '…' : '↻'}</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadSnapshot()}
            tintColor={NestColors.forestGreen}
            colors={[NestColors.forestGreen]}
          />
        }
      >
        {/* Server-backed banner */}
        <View style={styles.serverBanner}>
          <Text style={styles.serverBannerTitle}>🛠️ PROPERTY ADMINISTRATION</Text>
          <Text style={styles.serverBannerBody}>
            Invite codes, memberships, and active washes below are saved to the server for{' '}
            {property.propertyName}. Only owners and admins can see this screen.
          </Text>
        </View>

        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>⚠️ {error}</Text>
            <Pressable
              style={styles.errorRetryBtn}
              onPress={() => loadSnapshot()}
            >
              <Text style={styles.errorRetryBtnText}>Try Again</Text>
            </Pressable>
          </View>
        ) : null}

        {loading && !snapshot ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator color={NestColors.forestGreen} />
            <Text style={styles.loadingText}>Loading owner tools…</Text>
          </View>
        ) : (
          <>
            {/* ─── Invite Codes ─────────────────────────────────────────────── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Invite Codes</Text>
                  <Text style={styles.sectionSub}>
                    {invites.length === 0
                      ? 'No invite codes created yet'
                      : `${activeInvites} active · ${invites.length} total`}
                  </Text>
                </View>
              </View>

              <View style={styles.card}>
                <Text style={styles.fieldLabel}>Role for new members</Text>
                <View style={styles.segmentRow}>
                  {(['resident', 'admin'] as InviteRole[]).map((role) => {
                    const selected = inviteRole === role;
                    return (
                      <Pressable
                        key={role}
                        style={[styles.segmentBtn, selected && styles.segmentBtnSelected]}
                        onPress={() => setInviteRole(role)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        <Text
                          style={[
                            styles.segmentBtnText,
                            selected && styles.segmentBtnTextSelected,
                          ]}
                        >
                          {role === 'resident' ? 'Resident' : 'Admin'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Expires</Text>
                <View style={styles.segmentRow}>
                  {EXPIRY_OPTIONS.map((option) => {
                    const selected = inviteExpiry === option.key;
                    return (
                      <Pressable
                        key={option.key}
                        style={[styles.segmentBtn, selected && styles.segmentBtnSelected]}
                        onPress={() => setInviteExpiry(option.key)}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                      >
                        <Text
                          style={[
                            styles.segmentBtnText,
                            selected && styles.segmentBtnTextSelected,
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  style={[styles.primaryBtn, creatingInvite && styles.btnDisabled]}
                  onPress={handleCreateInvite}
                  disabled={creatingInvite}
                  accessibilityRole="button"
                  accessibilityLabel="Generate invite code"
                >
                  <Text style={styles.primaryBtnText}>
                    {creatingInvite ? 'Generating…' : '＋ Generate Invite Code'}
                  </Text>
                </Pressable>

                {currentLatestInvite && (
                  <View style={styles.latestInviteBox}>
                    <Text style={styles.latestInviteLabel}>NEW INVITE CODE</Text>
                    <Text style={styles.latestInviteCode}>{currentLatestInvite.code}</Text>
                    <Text style={styles.latestInviteRole}>
                      {currentLatestInvite.role === 'admin' ? 'Admin invite' : 'Resident invite'}
                    </Text>
                    <Pressable
                      style={styles.shareBtn}
                      onPress={() =>
                        handleShareInvite(currentLatestInvite.code, currentLatestInvite.role)
                      }
                    >
                      <Text style={styles.shareBtnText}>Share Invite Code</Text>
                    </Pressable>
                  </View>
                )}
              </View>

              {invites.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyCardText}>
                    Generate a code above and share it with residents so they can join this
                    property.
                  </Text>
                </View>
              ) : (
                <View style={styles.itemList}>
                  {invites.map((invite) => {
                    const status = getInviteStatus(invite);
                    const isBusy = busyKey === `invite-${invite.id}`;
                    return (
                      <View key={invite.id} style={styles.itemCard}>
                        <View style={styles.itemTopRow}>
                          <View style={styles.itemTitleWrap}>
                            <Text style={styles.inviteCode}>{invite.code}</Text>
                            <Text style={styles.itemMeta}>
                              {invite.role === 'admin' ? 'Admin' : 'Resident'} ·{' '}
                              {invite.maxUses === null
                                ? `${invite.usesCount} uses · Unlimited`
                                : `${invite.usesCount} / ${invite.maxUses} uses`}
                            </Text>
                            <Text style={styles.itemMeta}>
                              {invite.expiresAt
                                ? `Expires ${formatDateTime(invite.expiresAt)}`
                                : 'No expiry'}
                              {invite.revokedAt
                                ? ` · Revoked ${formatDateTime(invite.revokedAt)}`
                                : ''}
                            </Text>
                          </View>
                          <View style={[styles.statusPill, { backgroundColor: status.bg }]}>
                            <Text style={[styles.statusPillText, { color: status.color }]}>
                              {status.label}
                            </Text>
                          </View>
                        </View>
                        {status.isActive && (
                          <View style={styles.itemActions}>
                            <Pressable
                              style={styles.secondaryActionBtn}
                              onPress={() =>
                                handleShareInvite(
                                  invite.code,
                                  invite.role === 'admin' ? 'admin' : 'resident',
                                )
                              }
                            >
                              <Text style={styles.secondaryActionBtnText}>Share</Text>
                            </Pressable>
                            <Pressable
                              style={[
                                styles.dangerActionBtn,
                                isBusy && styles.btnDisabled,
                              ]}
                              onPress={() => handleRevokeInvite(invite)}
                              disabled={isBusy}
                            >
                              <Text style={styles.dangerActionBtnText}>
                                {isBusy ? 'Revoking…' : 'Revoke'}
                              </Text>
                            </Pressable>
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {/* ─── Members ─────────────────────────────────────────────────── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Members</Text>
                  <Text style={styles.sectionSub}>
                    {members.length} {members.length === 1 ? 'member' : 'members'} in this property
                  </Text>
                </View>
              </View>

              {members.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyCardText}>No members found for this property.</Text>
                </View>
              ) : (
                <View style={styles.itemList}>
                  {members.map((member) => {
                    const name = memberDisplayName(member);
                    const initial = name.slice(0, 1).toUpperCase();
                    const isBusy = busyKey === `member-${member.userId}`;
                    const canChangeRole =
                      viewerRole === 'owner' && member.role !== 'owner' && !member.isSelf;
                    const canRemove =
                      !member.isSelf &&
                      member.role !== 'owner' &&
                      (viewerRole === 'owner' || member.role === 'resident');
                    const removeDisabled = isBusy || member.hasActiveSession;
                    const roleLabel =
                      member.role === 'owner'
                        ? 'Owner'
                        : member.role === 'admin'
                          ? 'Admin'
                          : 'Resident';
                    const roleColor =
                      member.role === 'owner'
                        ? '#92400E'
                        : member.role === 'admin'
                          ? '#1E40AF'
                          : NestColors.secondaryText;
                    const roleBg =
                      member.role === 'owner'
                        ? '#FEF3C7'
                        : member.role === 'admin'
                          ? '#DBEAFE'
                          : '#F3F4F6';

                    return (
                      <View key={member.userId} style={styles.itemCard}>
                        <View style={styles.memberRow}>
                          <View style={styles.memberAvatar}>
                            <Text style={styles.memberAvatarText}>{initial}</Text>
                          </View>
                          <View style={styles.memberInfo}>
                            <Text style={styles.memberName}>
                              {name}
                              {member.isSelf ? ' (You)' : ''}
                            </Text>
                            <Text style={styles.itemMeta}>
                              {member.email || 'No email on profile'}
                              {member.roomNumber ? ` · Room ${member.roomNumber}` : ''}
                            </Text>
                            <Text style={styles.itemMeta}>
                              Joined {formatDateTime(member.joinedAt) || 'recently'}
                            </Text>
                            {member.hasActiveSession && (
                              <Text style={styles.activeWashHint}>
                                Active wash running — complete it before removing.
                              </Text>
                            )}
                          </View>
                          <View style={[styles.statusPill, { backgroundColor: roleBg }]}>
                            <Text style={[styles.statusPillText, { color: roleColor }]}>
                              {roleLabel}
                            </Text>
                          </View>
                        </View>

                        {(canChangeRole || canRemove) && (
                          <View style={styles.itemActions}>
                            {canChangeRole && (
                              <Pressable
                                style={[
                                  styles.secondaryActionBtn,
                                  isBusy && styles.btnDisabled,
                                ]}
                                onPress={() => handleToggleMemberRole(member)}
                                disabled={isBusy}
                              >
                                <Text style={styles.secondaryActionBtnText}>
                                  {member.role === 'admin' ? 'Make Resident' : 'Make Admin'}
                                </Text>
                              </Pressable>
                            )}
                            {canRemove && (
                              <Pressable
                                style={[
                                  styles.dangerActionBtn,
                                  removeDisabled && styles.btnDisabled,
                                ]}
                                onPress={() => handleRemoveMember(member)}
                                disabled={removeDisabled}
                              >
                                <Text style={styles.dangerActionBtnText}>
                                  {isBusy ? 'Removing…' : 'Remove'}
                                </Text>
                              </Pressable>
                            )}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {/* ─── Active Sessions ─────────────────────────────────────────── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Active Wash Sessions</Text>
                  <Text style={styles.sectionSub}>
                    {activeSessions.length === 0
                      ? 'No active wash sessions right now'
                      : `${activeSessions.length} running · force-complete stuck washes`}
                  </Text>
                </View>
              </View>

              {activeSessions.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyCardText}>
                    When a resident starts a wash, it will appear here. Machines are never freed
                    automatically when a timer reaches zero.
                  </Text>
                </View>
              ) : (
                <View style={styles.itemList}>
                  {activeSessions.map((session) => {
                    const timing = getSessionTiming(session);
                    const isBusy = busyKey === `session-${session.sessionId}`;
                    return (
                      <View key={session.sessionId} style={styles.itemCard}>
                        <View style={styles.itemTopRow}>
                          <View style={styles.itemTitleWrap}>
                            <Text style={styles.memberName}>
                              {session.machineName}
                              {session.machineCode ? ` · ${session.machineCode}` : ''}
                            </Text>
                            <Text style={styles.itemMeta}>
                              {session.residentName}
                              {session.isOwn && session.residentName !== 'You' ? ' (You)' : ''} ·{' '}
                              {session.cycleName}
                            </Text>
                            <Text style={styles.itemMeta}>
                              {timing.startedLabel} · {timing.remainingLabel}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.itemActions}>
                          <Pressable
                            style={[
                              styles.dangerActionBtn,
                              isBusy && styles.btnDisabled,
                            ]}
                            onPress={() => handleForceComplete(session)}
                            disabled={isBusy}
                          >
                            <Text style={styles.dangerActionBtnText}>
                              {isBusy ? 'Completing…' : 'Force Complete'}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Server-backed owner tools · Supabase RLS + RPCs · Drying spaces remain demo data until
            backend support is added.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: NestColors.forestGreen,
  },
  stateWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: NestColors.warmOffWhite,
  },
  stateCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: NestColors.border,
  },
  stateEmoji: { fontSize: 44, marginBottom: 12 },
  stateTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: NestColors.darkText,
    textAlign: 'center',
    marginBottom: 8,
  },
  stateBody: {
    fontSize: 14,
    color: NestColors.secondaryText,
    textAlign: 'center',
    lineHeight: 21,
  },
  stateBtn: {
    marginTop: 18,
    backgroundColor: NestColors.forestGreen,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  stateBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: NestColors.forestGreen,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backChevron: {
    fontSize: 26,
    color: '#FFFFFF',
    fontWeight: '300',
    marginTop: -2,
  },
  topBarTitles: {
    alignItems: 'center',
    flex: 1,
    marginHorizontal: 8,
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  topBarSub: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.75)',
    marginTop: 1,
  },
  refreshNavBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshNavBtnText: {
    fontSize: 19,
    color: '#FFFFFF',
    fontWeight: '700',
  },

  scrollView: {
    flex: 1,
    backgroundColor: NestColors.warmOffWhite,
  },
  scrollContent: {
    paddingBottom: Platform.OS === 'ios' ? 100 : 80,
  },

  serverBanner: {
    backgroundColor: '#EBF2ED',
    borderBottomWidth: 1,
    borderBottomColor: '#D8E0D9',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  serverBannerTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: NestColors.forestGreen,
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  serverBannerBody: {
    fontSize: 11,
    color: '#374840',
    lineHeight: 16,
  },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    color: '#78350F',
    lineHeight: 17,
  },
  errorRetryBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  errorRetryBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: NestColors.forestGreen,
  },

  loadingCard: {
    marginHorizontal: 16,
    marginTop: 24,
    paddingVertical: 28,
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: NestColors.border,
  },
  loadingText: {
    fontSize: 13,
    color: NestColors.secondaryText,
  },

  section: {
    marginTop: 20,
    paddingHorizontal: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: NestColors.darkText,
  },
  sectionSub: {
    fontSize: 12,
    color: NestColors.secondaryText,
    marginTop: 2,
  },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: NestColors.border,
    marginBottom: 10,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374840',
    marginBottom: 7,
  },
  segmentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  segmentBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#F3F6F4',
    borderWidth: 1,
    borderColor: '#E1E8E3',
  },
  segmentBtnSelected: {
    backgroundColor: NestColors.forestGreen,
    borderColor: NestColors.forestGreen,
  },
  segmentBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374840',
  },
  segmentBtnTextSelected: {
    color: '#FFFFFF',
  },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: NestColors.forestGreen,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.55,
  },

  latestInviteBox: {
    marginTop: 14,
    backgroundColor: '#F0F5F1',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D8E0D9',
  },
  latestInviteLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: NestColors.secondaryText,
    letterSpacing: 0.8,
  },
  latestInviteCode: {
    fontSize: 22,
    fontWeight: '800',
    color: NestColors.forestGreen,
    letterSpacing: 1.2,
    marginTop: 4,
  },
  latestInviteRole: {
    fontSize: 11,
    color: NestColors.secondaryText,
    marginTop: 2,
  },
  shareBtn: {
    marginTop: 10,
    backgroundColor: NestColors.forestGreen,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 9,
  },
  shareBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  itemList: {
    gap: 10,
  },
  itemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: NestColors.border,
  },
  itemTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  itemTitleWrap: {
    flex: 1,
  },
  inviteCode: {
    fontSize: 15,
    fontWeight: '800',
    color: NestColors.darkText,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  itemMeta: {
    fontSize: 11,
    color: NestColors.secondaryText,
    marginTop: 3,
    lineHeight: 16,
  },
  activeWashHint: {
    fontSize: 11,
    color: '#92400E',
    fontWeight: '700',
    marginTop: 5,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  itemActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 10,
    marginTop: 10,
  },
  secondaryActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
  },
  secondaryActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: NestColors.darkText,
  },
  dangerActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
  },
  dangerActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },

  memberRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  memberAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: NestColors.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 14,
    fontWeight: '800',
    color: NestColors.darkText,
  },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: NestColors.border,
    borderStyle: 'dashed',
  },
  emptyCardText: {
    fontSize: 12,
    color: NestColors.secondaryText,
    textAlign: 'center',
    lineHeight: 18,
  },

  footer: {
    marginTop: 24,
    paddingHorizontal: 24,
  },
  footerText: {
    fontSize: 10,
    color: '#9CA3AF',
    fontStyle: 'italic',
    textAlign: 'center',
    lineHeight: 15,
  },
});
