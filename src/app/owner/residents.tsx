/**
 * src/app/owner/residents.tsx
 * Owner/admin Residents & Invites screen.
 *
 * Server-backed management of invite codes, members, roles, and removals.
 * All mutations are enforced by Supabase RLS + RPCs.
 */

import React, { useMemo, useState } from 'react';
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
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { NestWorld as W } from '@/constants/theme';
import { useOwnerTools } from '@/hooks/useOwnerTools';
import { useWorkspace } from '@/hooks/useActiveProperty';
import { createInviteCode } from '@/store/propertyStore';
import {
  removePropertyMember,
  revokeInviteCode,
  updatePropertyMemberRole,
  type PropertyInvite,
  type PropertyMemberInfo,
} from '@/store/propertyAdminStore';
import {
  Badge,
  Icons,
  NestIcon,
  PressableScale,
  SectionHeader,
  StateCard,
  WorldHeader,
  worldShared,
} from '@/components/ui/NestWorld';

type InviteRole = 'resident' | 'admin';
type InviteExpiry = '24h' | '7d' | 'never';

const EXPIRY_OPTIONS: { key: InviteExpiry; label: string }[] = [
  { key: '24h', label: '24 hours' },
  { key: '7d', label: '7 days' },
  { key: 'never', label: 'Never' },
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
  return { label: 'Active', color: '#1B6B4A', bg: W.mintSoft, isActive: true };
}

function memberDisplayName(member: PropertyMemberInfo): string {
  return member.fullName.trim() || member.email.trim() || 'Resident';
}

function rolePalette(role: PropertyMemberInfo['role']) {
  if (role === 'owner') return { bg: W.goldSoft, color: '#8A6312', label: 'Owner' };
  if (role === 'admin') return { bg: W.lavenderSoft, color: '#5F4FB0', label: 'Admin' };
  return { bg: W.bgDeep, color: W.muted, label: 'Resident' };
}

export default function OwnerResidentsScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const propertyId = property?.propertyId ?? '';
  const viewerRole = property?.role;
  const canManage = viewerRole === 'owner' || viewerRole === 'admin';

  const {
    snapshot,
    error,
    loading,
    refreshing,
    refresh,
    refreshSilent,
  } = useOwnerTools(propertyId, canManage);

  const [inviteRole, setInviteRole] = useState<InviteRole>('resident');
  const [inviteExpiry, setInviteExpiry] = useState<InviteExpiry>('7d');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [latestInvite, setLatestInvite] = useState<{
    propertyId: string;
    code: string;
    role: InviteRole;
  } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const members = useMemo(() => snapshot?.members ?? [], [snapshot]);
  const invites = useMemo(() => snapshot?.invites ?? [], [snapshot]);
  const activeSessions = useMemo(() => snapshot?.activeSessions ?? [], [snapshot]);
  const activeInvites = invites.filter((invite) => getInviteStatus(invite).isActive).length;
  const currentLatestInvite = latestInvite?.propertyId === propertyId ? latestInvite : null;

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return members;
    return members.filter((member) =>
      [
        member.fullName,
        member.email,
        member.roomNumber,
        member.role,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  }, [members, search]);

  if (!property) {
    if (workspace.status === 'error') {
      return (
        <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
          <StatusBar style="dark" />
          <StateCard
            icon={Icons.home}
            title="Could not load your property"
            body={workspace.error || 'Please check your connection and try again.'}
            actionLabel="Go Back"
            onAction={() => router.replace('/owner' as any)}
          />
        </SafeAreaView>
      );
    }
    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <ActivityIndicator color={W.forest} />
      </SafeAreaView>
    );
  }

  if (!canManage) {
    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <StateCard
          icon={Icons.lock}
          title="Owner or admin access required"
          body={`Only the owner or an admin of ${property.propertyName} can manage residents and invites.`}
          actionLabel="Go to Home"
          onAction={() => router.replace('/(tabs)' as any)}
        />
      </SafeAreaView>
    );
  }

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

    const result = await createInviteCode(
      propertyId,
      inviteRole,
      expiresAt ? { expiresAt } : undefined,
    );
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
    await refreshSilent();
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
              await refreshSilent();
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
              await refreshSilent();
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
              await refreshSilent();
            }
            setBusyKey(null);
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" />

      <WorldHeader
        variant="light"
        title="Residents & Invites"
        subtitle={`${property.propertyName} · ${viewerRole}`}
        leading={
          <View style={styles.leadingIcon}>
            <NestIcon name={Icons.people} size={18} color={W.forest} />
          </View>
        }
        right={
          <Pressable
            onPress={() => refresh()}
            style={({ pressed }) => [styles.refreshBtn, pressed && { opacity: 0.75 }]}
            accessibilityRole="button"
            accessibilityLabel="Refresh residents and invites"
            disabled={refreshing}
          >
            <NestIcon name={Icons.refresh} size={17} color={W.ink} />
          </Pressable>
        }
      >
        <View style={styles.headerCard}>
          <Text style={styles.headerKicker}>YOUR COMMUNITY</Text>
          <Text style={styles.headerTitle}>
            {members.length} {members.length === 1 ? 'member' : 'members'} ·{' '}
            {activeSessions.length} washing now
          </Text>
          <Text style={styles.headerSub}>
            Invite residents, manage roles, and keep the laundry room friendly.
          </Text>
          <View style={styles.headerStats}>
            <View style={styles.headerStat}>
              <Text style={styles.headerStatValue}>{activeInvites}</Text>
              <Text style={styles.headerStatLabel}>Active invites</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStat}>
              <Text style={styles.headerStatValue}>
                {members.filter((m) => m.role === 'owner' || m.role === 'admin').length}
              </Text>
              <Text style={styles.headerStatLabel}>Owners & admins</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStat}>
              <Text style={styles.headerStatValue}>
                {members.filter((m) => m.role === 'resident').length}
              </Text>
              <Text style={styles.headerStatLabel}>Residents</Text>
            </View>
          </View>
        </View>
      </WorldHeader>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => refresh()}
            tintColor={W.forest}
            colors={[W.forest]}
          />
        }
      >
        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{error}</Text>
            <Pressable style={styles.errorRetryBtn} onPress={() => refresh()}>
              <Text style={styles.errorRetryBtnText}>Try Again</Text>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator color={W.forest} />
            <Text style={styles.loadingText}>Loading residents & invites…</Text>
          </View>
        ) : (
          <>
            {/* Invite creator */}
            <SectionHeader label="GROW YOUR COMMUNITY" title="Create an invite" />
            <View style={styles.inviteCard}>
              <Text style={styles.fieldLabel}>Who are you inviting?</Text>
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

              <Text style={[styles.fieldLabel, { marginTop: 14 }]}>Code expires</Text>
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

              <PressableScale
                style={[styles.primaryBtn, creatingInvite && styles.btnDisabled]}
                onPress={handleCreateInvite}
                disabled={creatingInvite}
                accessibilityLabel="Generate invite code"
              >
                <Text style={styles.primaryBtnText}>
                  {creatingInvite ? 'Generating…' : '+ Generate Invite Code'}
                </Text>
              </PressableScale>

              {currentLatestInvite && (
                <View style={styles.ticket}>
                  <View style={styles.ticketLeft}>
                    <View style={styles.ticketNotchTop} />
                    <View style={styles.ticketNotchBottom} />
                  </View>
                  <View style={styles.ticketBody}>
                    <Text style={styles.ticketLabel}>NEW INVITE CODE</Text>
                    <Text style={styles.ticketCode} selectable>
                      {currentLatestInvite.code}
                    </Text>
                    <Text style={styles.ticketRole}>
                      {currentLatestInvite.role === 'admin' ? 'Admin invite' : 'Resident invite'}
                    </Text>
                    <Pressable
                      style={styles.shareBtn}
                      onPress={() =>
                        handleShareInvite(currentLatestInvite.code, currentLatestInvite.role)
                      }
                      accessibilityRole="button"
                      accessibilityLabel="Share invite code"
                    >
                      <NestIcon name={Icons.share} size={14} color={W.forest} />
                      <Text style={styles.shareBtnText}>Share Invite Code</Text>
                    </Pressable>
                  </View>
                </View>
              )}
              <Text style={styles.inviteNote}>
                Share the code with a resident. They enter it after signing in via “Join your PG”.
              </Text>
            </View>

            {/* Invite list */}
            <SectionHeader
              label={`${activeInvites} ACTIVE · ${invites.length} TOTAL`}
              title="Invite codes"
            />
            {invites.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconWrap}>
                  <NestIcon name={Icons.ticket} size={20} color={W.forest} />
                </View>
                <Text style={styles.emptyTitle}>No invites yet</Text>
                <Text style={styles.emptyBody}>
                  Generate a code above and share it with residents so they can join{' '}
                  {property.propertyName}.
                </Text>
              </View>
            ) : (
              <View style={styles.list}>
                {invites.map((invite) => {
                  const status = getInviteStatus(invite);
                  const isBusy = busyKey === `invite-${invite.id}`;
                  return (
                    <View key={invite.id} style={styles.itemCard}>
                      <View style={styles.itemTop}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.inviteCodeText}>{invite.code}</Text>
                          <Text style={styles.itemMeta} numberOfLines={1}>
                            {invite.role === 'admin' ? 'Admin' : 'Resident'} ·{' '}
                            {invite.maxUses === null
                              ? `${invite.usesCount} uses · Unlimited`
                              : `${invite.usesCount} / ${invite.maxUses} uses`}
                          </Text>
                          <Text style={styles.itemMeta} numberOfLines={1}>
                            {invite.expiresAt
                              ? `Expires ${formatDateTime(invite.expiresAt)}`
                              : 'No expiry'}
                            {invite.revokedAt
                              ? ` · Revoked ${formatDateTime(invite.revokedAt)}`
                              : ''}
                          </Text>
                        </View>
                        <Badge label={status.label.toUpperCase()} bg={status.bg} color={status.color} />
                      </View>
                      {status.isActive && (
                        <View style={styles.itemActions}>
                          <Pressable
                            style={styles.secondaryBtn}
                            onPress={() =>
                              handleShareInvite(
                                invite.code,
                                invite.role === 'admin' ? 'admin' : 'resident',
                              )
                            }
                          >
                            <Text style={styles.secondaryBtnText}>Share</Text>
                          </Pressable>
                          <Pressable
                            style={[styles.dangerBtn, isBusy && styles.btnDisabled]}
                            onPress={() => handleRevokeInvite(invite)}
                            disabled={isBusy}
                          >
                            <Text style={styles.dangerBtnText}>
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

            {/* Members */}
            <SectionHeader
              label={`${members.length} ${members.length === 1 ? 'MEMBER' : 'MEMBERS'}`}
              title="Members & roles"
            />
            <View style={styles.searchWrap}>
              <NestIcon name={Icons.search} size={16} color={W.faint} />
              <TextInput
                style={styles.searchInput}
                value={search}
                onChangeText={setSearch}
                placeholder="Search by name, email, room…"
                placeholderTextColor={W.faint}
                autoCapitalize="none"
                returnKeyType="search"
                accessibilityLabel="Search members"
              />
            </View>

            {members.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconWrap}>
                  <NestIcon name={Icons.people} size={20} color={W.forest} />
                </View>
                <Text style={styles.emptyTitle}>No members found</Text>
                <Text style={styles.emptyBody}>
                  Invite residents with a code above. Members will appear here once they join.
                </Text>
              </View>
            ) : filteredMembers.length === 0 ? (
              <View style={styles.emptyCard}>
                <View style={styles.emptyIconWrap}>
                  <NestIcon name={Icons.search} size={20} color={W.forest} />
                </View>
                <Text style={styles.emptyTitle}>No matching members</Text>
                <Text style={styles.emptyBody}>Try another name, email, or room number.</Text>
              </View>
            ) : (
              <View style={styles.list}>
                {filteredMembers.map((member) => {
                  const name = memberDisplayName(member);
                  const initial = name.slice(0, 1).toUpperCase();
                  const isBusy = busyKey === `member-${member.userId}`;
                  const palette = rolePalette(member.role);
                  const canChangeRole =
                    viewerRole === 'owner' && member.role !== 'owner' && !member.isSelf;
                  const canRemove =
                    !member.isSelf &&
                    member.role !== 'owner' &&
                    (viewerRole === 'owner' || member.role === 'resident');
                  const removeDisabled = isBusy || member.hasActiveSession;

                  return (
                    <View key={member.userId} style={styles.itemCard}>
                      <View style={styles.memberRow}>
                        <View style={styles.memberAvatar}>
                          <Text style={styles.memberAvatarText}>{initial}</Text>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={styles.memberName} numberOfLines={1}>
                            {name}
                            {member.isSelf ? ' (You)' : ''}
                          </Text>
                          <Text style={styles.itemMeta} numberOfLines={1}>
                            {member.email || 'No email on profile'}
                          </Text>
                          <Text style={styles.itemMeta} numberOfLines={1}>
                            {member.roomNumber ? `Room ${member.roomNumber} · ` : ''}
                            Joined {formatDateTime(member.joinedAt) || 'recently'}
                          </Text>
                          {member.hasActiveSession ? (
                            <Text style={styles.activeWashHint}>
                              Active wash running — complete it before removing.
                            </Text>
                          ) : null}
                        </View>
                        <Badge label={palette.label.toUpperCase()} bg={palette.bg} color={palette.color} />
                      </View>

                      {(canChangeRole || canRemove) && (
                        <View style={styles.itemActions}>
                          {canChangeRole && (
                            <Pressable
                              style={[styles.secondaryBtn, isBusy && styles.btnDisabled]}
                              onPress={() => handleToggleMemberRole(member)}
                              disabled={isBusy}
                            >
                              <Text style={styles.secondaryBtnText}>
                                {member.role === 'admin' ? 'Make Resident' : 'Make Admin'}
                              </Text>
                            </Pressable>
                          )}
                          {canRemove && (
                            <Pressable
                              style={[styles.dangerBtn, removeDisabled && styles.btnDisabled]}
                              onPress={() => handleRemoveMember(member)}
                              disabled={removeDisabled}
                            >
                              <Text style={styles.dangerBtnText}>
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
          </>
        )}

        <View style={styles.footerNote}>
          <Text style={styles.footerNoteText}>
            Server-backed owner tools · Supabase RLS + RPCs enforce every role change, invite, and
            removal.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: W.bg },
  leadingIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: W.surface,
    borderWidth: 1,
    borderColor: W.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCard: {
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    padding: 14,
  },
  headerKicker: {
    fontSize: 9,
    fontWeight: '800',
    color: W.forest,
    letterSpacing: 1.4,
    marginBottom: 3,
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: W.ink, letterSpacing: -0.3 },
  headerSub: {
    fontSize: 11.5,
    color: W.muted,
    marginTop: 3,
    lineHeight: 16,
  },
  headerStats: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: W.bg,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 8,
    marginTop: 12,
  },
  headerStat: { flex: 1, alignItems: 'center' },
  headerStatValue: { fontSize: 18, fontWeight: '800', color: W.ink },
  headerStatLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: W.muted,
    marginTop: 1,
    textAlign: 'center',
  },
  headerStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: W.border,
  },

  scroll: { flex: 1, backgroundColor: W.bg },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: Platform.OS === 'ios' ? 108 : 92,
  },

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
    backgroundColor: W.goldSoft,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#F0DEAE',
  },
  errorBannerText: { flex: 1, fontSize: 12, color: '#6B4C0E', lineHeight: 17, fontWeight: '600' },
  errorRetryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  errorRetryBtnText: { fontSize: 11, fontWeight: '800', color: W.forest },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    paddingVertical: 28,
  },
  loadingText: { fontSize: 12.5, color: W.muted, fontWeight: '600' },

  inviteCard: {
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    padding: 14,
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: W.muted,
    letterSpacing: 0.4,
    marginBottom: 7,
    textTransform: 'uppercase',
  },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: W.bg,
    borderWidth: 1,
    borderColor: W.border,
    alignItems: 'center',
  },
  segmentBtnSelected: { backgroundColor: W.forest, borderColor: W.forest },
  segmentBtnText: { fontSize: 12, fontWeight: '800', color: W.muted },
  segmentBtnTextSelected: { color: '#FFFFFF' },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: W.forest,
    borderRadius: 15,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: W.forest,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  primaryBtnText: { fontSize: 14.5, fontWeight: '900', color: '#FFFFFF' },
  btnDisabled: { opacity: 0.55 },

  ticket: {
    flexDirection: 'row',
    marginTop: 14,
    backgroundColor: W.goldSoft,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#E8CC82',
    overflow: 'hidden',
  },
  ticketLeft: {
    width: 12,
    backgroundColor: W.gold,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ticketNotchTop: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: W.surface,
    marginTop: -8,
  },
  ticketNotchBottom: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: W.surface,
    marginBottom: -8,
  },
  ticketBody: { flex: 1, padding: 13, alignItems: 'center' },
  ticketLabel: {
    fontSize: 9,
    fontWeight: '900',
    color: '#8A6312',
    letterSpacing: 1.2,
  },
  ticketCode: {
    fontSize: 28,
    fontWeight: '900',
    color: W.ink,
    letterSpacing: 2,
    marginTop: 4,
  },
  ticketRole: { fontSize: 11, fontWeight: '700', color: '#8A6312', marginTop: 2 },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginTop: 11,
  },
  shareBtnText: { fontSize: 12, fontWeight: '800', color: W.forest },
  inviteNote: {
    fontSize: 10.5,
    color: W.faint,
    lineHeight: 15,
    marginTop: 10,
    textAlign: 'center',
  },

  list: { gap: 10, marginBottom: 18 },
  itemCard: {
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    padding: 13,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  itemTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  inviteCodeText: {
    fontSize: 18,
    fontWeight: '900',
    color: W.ink,
    letterSpacing: 1,
    marginBottom: 2,
  },
  itemMeta: { fontSize: 11, color: W.muted, fontWeight: '600', marginTop: 2, lineHeight: 15 },
  itemActions: { flexDirection: 'row', gap: 8, marginTop: 11 },
  secondaryBtn: {
    flex: 1,
    backgroundColor: W.mintSoft,
    borderRadius: 11,
    paddingVertical: 9,
    alignItems: 'center',
  },
  secondaryBtnText: { fontSize: 11.5, fontWeight: '800', color: W.forest },
  dangerBtn: {
    flex: 1,
    backgroundColor: W.coralSoft,
    borderRadius: 11,
    paddingVertical: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1D2C8',
  },
  dangerBtnText: { fontSize: 11.5, fontWeight: '800', color: '#9C4530' },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: W.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: W.border,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: W.ink,
    paddingVertical: 9,
  },

  memberRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  memberAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarText: { fontSize: 15, fontWeight: '900', color: W.forest },
  memberName: { fontSize: 13.5, fontWeight: '800', color: W.ink },
  activeWashHint: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#9C4530',
    marginTop: 4,
    lineHeight: 14,
  },

  emptyCard: {
    backgroundColor: W.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: W.border,
    padding: 22,
    alignItems: 'center',
    marginBottom: 18,
  },
  emptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyEmoji: { fontSize: 28, marginBottom: 6 },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: W.ink, marginBottom: 4 },
  emptyBody: {
    fontSize: 11.5,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 17,
  },

  footerNote: { paddingHorizontal: 4, paddingBottom: 8 },
  footerNoteText: {
    fontSize: 10.5,
    color: W.faint,
    lineHeight: 15,
    textAlign: 'center',
    fontWeight: '500',
  },
});
