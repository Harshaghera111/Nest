import React, { useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  Pressable,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { Image } from 'expo-image';

import { NestColors } from '@/constants/theme';
import { Machine } from '@/data/mockData';
import { usePropertyInventory, useRealtimeState, useWorkspace } from '@/hooks/useActiveProperty';
import { initPropertyInventory } from '@/store/inventoryStore';
import { refreshWorkspace } from '@/store/workspaceStore';

// ─── Hotspot Configuration ────────────────────────────────────────────────────
// Precise responsive percentage-based coordinates matching assets/images/laundry-room.jpg (1200 x 896)
type HotspotPosition = {
  left: number;
  top: number;
  width: number;
  height: number;
};

const HOTSPOT_POSITIONS: Record<string, HotspotPosition> = {
  M1: { left: 47.5, top: 43.0, width: 11.5, height: 23.0 },  // Machine 1 (Left Washer)
  M2: { left: 58.0, top: 54.0, width: 11.5, height: 23.0 },  // Machine 2 (Center Washer)
  M3: { left: 68.5, top: 48.0, width: 11.5, height: 23.0 },  // Machine 3 (Right Washer)
};

// ─── Status Visual Helpers ───────────────────────────────────────────────────

type StatusTheme = {
  dotColor: string;
  badgeBg: string;
  badgeBorder: string;
  textColor: string;
  pulseBorder: string;
  shortLabel: string;
  fullLabel: string;
  accessibleDescription: string;
};

function getStatusTheme(machine: Machine): StatusTheme {
  switch (machine.status) {
    case 'available':
      return {
        dotColor: NestColors.available,
        badgeBg: '#FFFFFF',
        badgeBorder: 'rgba(82, 183, 136, 0.5)',
        textColor: '#1E6B47',
        pulseBorder: 'rgba(82, 183, 136, 0.4)',
        shortLabel: 'Free',
        fullLabel: 'Available',
        accessibleDescription: 'Available and ready for use',
      };
    case 'occupied':
      return {
        dotColor: NestColors.occupied,
        badgeBg: '#FFFFFF',
        badgeBorder: 'rgba(224, 122, 95, 0.5)',
        textColor: '#A93B24',
        pulseBorder: 'rgba(224, 122, 95, 0.4)',
        shortLabel: machine.remainingMinutes !== undefined ? `${machine.remainingMinutes}m` : 'Busy',
        fullLabel: machine.remainingMinutes !== undefined ? `${machine.remainingMinutes} min left` : 'In Use',
        accessibleDescription: `In use, finishes in ${machine.remainingMinutes ?? 0} minutes`,
      };
    case 'maintenance':
      return {
        dotColor: NestColors.maintenance,
        badgeBg: '#F8F9FA',
        badgeBorder: 'rgba(176, 190, 197, 0.7)',
        textColor: '#4B5563',
        pulseBorder: 'rgba(176, 190, 197, 0.4)',
        shortLabel: 'Out',
        fullLabel: 'Under Service',
        accessibleDescription: 'Out of service for maintenance',
      };
    default:
      return {
        dotColor: NestColors.maintenance,
        badgeBg: '#F8F9FA',
        badgeBorder: 'rgba(176, 190, 197, 0.7)',
        textColor: '#4B5563',
        pulseBorder: 'rgba(176, 190, 197, 0.4)',
        shortLabel: 'Unknown',
        fullLabel: 'Unknown Status',
        accessibleDescription: 'Status currently unknown',
      };
  }
}

// ─── Header & Dynamic Availability Summary ───────────────────────────────────

function LaundryHeader({
  machines,
  propertyName,
  location,
  canManage,
}: {
  machines: Machine[];
  propertyName: string;
  location: string;
  canManage: boolean;
}) {
  const total = machines.length;
  const available = machines.filter((m) => m.status === 'available').length;
  const occupied = machines.filter((m) => m.status === 'occupied').length;
  const maintenance = machines.filter((m) => m.status === 'maintenance').length;
  const realtime = useRealtimeState();
  const syncLabel =
    realtime.status === 'connected'
      ? 'Live updates'
      : realtime.status === 'connecting'
        ? 'Connecting…'
        : 'Updates on refresh';
  const syncDotColor =
    realtime.status === 'connected'
      ? NestColors.available
      : realtime.status === 'connecting'
        ? NestColors.accent
        : NestColors.maintenance;

  const propertySubtitle = `${propertyName} · ${location}`;

  // Proportions for visual bar with division-by-zero protection
  const availPct = total > 0 ? Math.round((available / total) * 100) : 0;
  const occPct = total > 0 ? Math.round((occupied / total) * 100) : 0;
  const maintPct = total > 0 ? Math.max(0, 100 - availPct - occPct) : 0;

  return (
    <View style={styles.headerContainer}>
      {/* Top Nav Bar */}
      <View style={styles.navBar}>
        <Pressable
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(tabs)' as any);
            }
          }}
          style={styles.navBackBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.navBackChevron}>‹</Text>
        </Pressable>
        <View style={styles.navTitles}>
          <Text style={styles.navHeaderTitle}>Laundry Room</Text>
          <Text style={styles.navHeaderSubtitle}>{propertySubtitle}</Text>
        </View>
        {canManage ? (
          <Pressable
            onPress={() => router.push('/laundry/manage' as any)}
            style={styles.navManageBtn}
            accessibilityRole="button"
            accessibilityLabel="Manage Inventory"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.navManageBtnText}>⚙️</Text>
          </Pressable>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {/* Availability Summary Card */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <View>
            <Text style={styles.summaryTitle}>
              {total === 0
                ? '0 of 0 Machines Free'
                : `${available} of ${total} Machines Free`}
            </Text>
            <Text style={styles.summarySubtitle}>
              {total === 0 ? 'No machines registered' : `Live ${location} capacity`}
            </Text>
          </View>
          <View style={styles.headerStatusCol}>
            <View style={styles.openPill}>
              <View style={styles.openPillDot} />
              <Text style={styles.openPillText}>Open 24/7</Text>
            </View>
            <View style={styles.syncPill}>
              <View style={[styles.syncPillDot, { backgroundColor: syncDotColor }]} />
              <Text style={styles.syncPillText}>{syncLabel}</Text>
            </View>
          </View>
        </View>

        {/* Visual Multi-segment Progress Bar */}
        <View style={styles.progressBar}>
          {availPct > 0 && (
            <View style={[styles.progressSegment, { width: `${availPct}%`, backgroundColor: NestColors.available }]} />
          )}
          {occPct > 0 && (
            <View style={[styles.progressSegment, { width: `${occPct}%`, backgroundColor: NestColors.occupied }]} />
          )}
          {maintPct > 0 && (
            <View style={[styles.progressSegment, { width: `${maintPct}%`, backgroundColor: NestColors.maintenance }]} />
          )}
        </View>

        {/* Breakdown Stat Pills */}
        <View style={styles.statPillsRow}>
          <View style={[styles.statPill, { backgroundColor: NestColors.available + '18' }]}>
            <View style={[styles.statDot, { backgroundColor: NestColors.available }]} />
            <Text style={[styles.statText, { color: '#1B4332' }]}>{available} Available</Text>
          </View>
          <View style={[styles.statPill, { backgroundColor: NestColors.occupied + '18' }]}>
            <View style={[styles.statDot, { backgroundColor: NestColors.occupied }]} />
            <Text style={[styles.statText, { color: '#7C2D12' }]}>{occupied} In Use</Text>
          </View>
          {maintenance > 0 && (
            <View style={[styles.statPill, { backgroundColor: '#E5E7EB' }]}>
              <View style={[styles.statDot, { backgroundColor: NestColors.maintenance }]} />
              <Text style={[styles.statText, { color: '#374151' }]}>{maintenance} Service</Text>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

// ─── Illustrated Interactive Room Component ───────────────────────────────────

function IllustratedRoom({
  machines,
  onSelectMachine,
  canManage,
}: {
  machines: Machine[];
  onSelectMachine: (machineId: string) => void;
  canManage: boolean;
}) {
  // Count how many machines have valid visual positions in the current illustration
  const mappedCount = machines.filter(
    (m) => (m.slotId && HOTSPOT_POSITIONS[m.slotId]) || HOTSPOT_POSITIONS[m.id]
  ).length;

  return (
    <View style={styles.roomSection}>
      {/* Interaction Hint */}
      <View style={styles.hintBanner}>
        <Text style={styles.hintIcon}>👆</Text>
        <Text style={styles.hintText}>Tap a machine to view its status.</Text>
      </View>

      {/* Canvas Frame */}
      <View style={styles.canvasFrame}>
        <View style={styles.canvas}>
          {/* Static Isometric Laundry Room Illustration */}
          <Image
            source={require('@/assets/images/laundry-room.jpg')}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={300}
            accessibilityLabel="Isometric illustrated laundry room with 3 white front-loading washing machines under a wooden counter with forest green cabinets"
          />

          {/* Empty Room State */}
          {machines.length === 0 && (
            <View style={styles.canvasEmptyOverlay}>
              <Text style={styles.canvasEmptyIcon}>🌿</Text>
              <Text style={styles.canvasEmptyTitle}>No Machines Assigned</Text>
              <Text style={styles.canvasEmptySub}>
                {canManage
                  ? 'This property does not have any active washing machines.'
                  : 'Ask your property owner or admin to add washing machines.'}
              </Text>
              {canManage && (
                <Pressable
                  style={styles.canvasEmptyManageBtn}
                  onPress={() => router.push('/laundry/manage' as any)}
                  accessibilityRole="button"
                  accessibilityLabel="Manage Machines"
                >
                  <Text style={styles.canvasEmptyManageBtnText}>+ Manage Inventory</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* Interactive Machine Hotspots — Rendered ONLY for real machines with valid illustration slots */}
          {machines.map((machine) => {
            const slotKey = machine.slotId ?? (HOTSPOT_POSITIONS[machine.id] ? machine.id : undefined);
            if (!slotKey) return null;
            const pos = HOTSPOT_POSITIONS[slotKey];
            if (!pos) return null;

            const theme = getStatusTheme(machine);
            const shortLabel = machine.slotId ?? (machine.id.length <= 4 ? machine.id : machine.label.slice(0, 3));
            const compactLabel = `${shortLabel} · ${theme.shortLabel}`;

            return (
              <Pressable
                key={machine.id}
                style={({ pressed }) => [
                  styles.hotspotTouchArea,
                  {
                    left: `${pos.left}%`,
                    top: `${pos.top}%`,
                    width: `${pos.width}%`,
                    height: `${pos.height}%`,
                    transform: [{ scale: pressed ? 0.94 : 1 }],
                  },
                ]}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                onPress={() => onSelectMachine(machine.id)}
                accessibilityRole="button"
                accessibilityLabel={`${machine.label}, ${theme.accessibleDescription}`}
                accessibilityHint="Double tap to open machine details"
              >
                {/* Visual Map-pin Badge Centered on Machine */}
                <View style={styles.badgeWrapper}>
                  {/* Floating Pill */}
                  <View
                    style={[
                      styles.hotspotBadge,
                      {
                        backgroundColor: theme.badgeBg,
                        borderColor: theme.badgeBorder,
                      },
                    ]}
                  >
                    <View style={[styles.badgeDot, { backgroundColor: theme.dotColor }]} />
                    <Text
                      style={[styles.badgeLabelText, { color: theme.textColor }]}
                      numberOfLines={1}
                      ellipsizeMode="clip"
                    >
                      {compactLabel}
                    </Text>
                  </View>

                  {/* Downward indicator arrow */}
                  <View style={[styles.badgePointer, { borderTopColor: theme.badgeBg }]} />

                  {/* Soft target pulse at drum center */}
                  <View style={[styles.drumTargetRing, { borderColor: theme.pulseBorder }]} />
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Canvas Footer */}
        <View style={styles.canvasFooter}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: NestColors.available }]} />
            <Text style={styles.legendText}>Available</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: NestColors.occupied }]} />
            <Text style={styles.legendText}>In Use</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: NestColors.maintenance }]} />
            <Text style={styles.legendText}>Out of Service</Text>
          </View>
        </View>

        {/* Note if some machines are in annex bays beyond the 3 room spots */}
        {machines.length > mappedCount && (
          <View style={styles.annexNotice}>
            <Text style={styles.annexNoticeText}>
              ℹ️ {machines.length - mappedCount} additional machine{machines.length - mappedCount > 1 ? 's are' : ' is'} located in annex bays (accessible in list below).
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Compact Machine List (Accessible Alternative) ────────────────────────────

type FilterKey = 'all' | 'available' | 'occupied' | 'maintenance';

function CompactMachineList({
  machines,
  onSelectMachine,
  canManage,
}: {
  machines: Machine[];
  onSelectMachine: (machineId: string) => void;
  canManage: boolean;
}) {
  const [filter, setFilter] = useState<FilterKey>('all');

  const filteredMachines =
    filter === 'all'
      ? machines
      : machines.filter((m) => m.status === filter);

  const filters: { key: FilterKey; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: machines.length },
    { key: 'available', label: 'Free', count: machines.filter((m) => m.status === 'available').length },
    { key: 'occupied', label: 'In Use', count: machines.filter((m) => m.status === 'occupied').length },
    { key: 'maintenance', label: 'Service', count: machines.filter((m) => m.status === 'maintenance').length },
  ];

  return (
    <View style={styles.listSection}>
      <View style={styles.listHeaderRow}>
        <View>
          <Text style={styles.listSectionTitle}>All Machines</Text>
          <Text style={styles.listSectionSubtitle}>
            Accessible list view for all {machines.length} property machines
          </Text>
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterTabsRow}>
        {filters.map((f) => {
          const isActive = filter === f.key;
          return (
            <Pressable
              key={f.key}
              style={[styles.filterChip, isActive && styles.filterChipActive]}
              onPress={() => setFilter(f.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={`Filter by ${f.label}, ${f.count} machines`}
            >
              <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
                {f.label} ({f.count})
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Machine Cards */}
      <View style={styles.machineCardsContainer}>
        {filteredMachines.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyCardText}>
              {machines.length === 0
                ? 'No washing machines registered in this inventory.'
                : 'No machines in this status category.'}
            </Text>
            {machines.length === 0 && canManage && (
              <Pressable
                style={styles.emptyCardManageBtn}
                onPress={() => router.push('/laundry/manage' as any)}
                accessibilityRole="button"
                accessibilityLabel="Manage Machines"
              >
                <Text style={styles.emptyCardManageBtnText}>+ Manage Inventory</Text>
              </Pressable>
            )}
          </View>
        ) : (
          filteredMachines.map((machine) => {
            const theme = getStatusTheme(machine);
            const isOccupied = machine.status === 'occupied';

            return (
              <Pressable
                key={machine.id}
                style={({ pressed }) => [
                  styles.compactCard,
                  pressed && styles.compactCardPressed,
                ]}
                onPress={() => onSelectMachine(machine.id)}
                accessibilityRole="button"
                accessibilityLabel={`${machine.label}, ${theme.accessibleDescription}`}
                accessibilityHint="Double tap to open machine details"
              >
                {/* Left ID badge */}
                <View style={[styles.compactIdBadge, { backgroundColor: theme.dotColor + '16', borderColor: theme.dotColor + '40' }]}>
                  <Text style={[styles.compactIdText, { color: theme.textColor }]}>
                    {machine.code || machine.slotId || machine.label.slice(0, 4)}
                  </Text>
                </View>

                {/* Details */}
                <View style={styles.compactInfo}>
                  <View style={styles.compactTitleRow}>
                    <Text style={styles.compactName}>{machine.label}</Text>
                    <View style={[styles.compactStatusPill, { backgroundColor: theme.dotColor + '18' }]}>
                      <View style={[styles.compactStatusDot, { backgroundColor: theme.dotColor }]} />
                      <Text style={[styles.compactStatusPillText, { color: theme.textColor }]}>
                        {theme.fullLabel}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.compactLocationText}>
                    {machine.location}
                    {isOccupied && machine.occupiedBy && ` · Used by ${machine.occupiedBy}`}
                    {isOccupied && machine.endsAt && ` · Ends ${machine.endsAt}`}
                  </Text>
                </View>

                {/* Chevron */}
                <Text style={styles.compactChevron}>›</Text>
              </Pressable>
            );
          })
        )}
      </View>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function LaundryScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const {
    machines,
    status: inventoryStatus,
    error: inventoryError,
  } = usePropertyInventory(property?.propertyId);

  const canManage = property?.role === 'owner' || property?.role === 'admin';

  const handleSelectMachine = (machineId: string) => {
    router.push({
      pathname: '/laundry/machine' as any,
      params: { id: machineId },
    });
  };

  if (!property) {
    if (workspace.status === 'error') {
      return (
        <SafeAreaView style={styles.stateSafeArea} edges={['top']}>
          <View style={styles.stateWrap}>
            <View style={styles.stateCard}>
              <Text style={styles.stateTitle}>Could not load your property</Text>
              <Text style={styles.stateBody}>
                {workspace.error || 'Please check your connection and try again.'}
              </Text>
              <Pressable
                style={styles.stateBtn}
                onPress={() => refreshWorkspace().catch(() => {})}
              >
                <Text style={styles.stateBtnText}>Try Again</Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      );
    }

    if (workspace.status === 'no_property') {
      return (
        <SafeAreaView style={styles.stateSafeArea} edges={['top']}>
          <View style={styles.stateWrap}>
            <View style={styles.stateCard}>
              <Text style={styles.stateEmoji}>🏠</Text>
              <Text style={styles.stateTitle}>No property joined yet</Text>
              <Text style={styles.stateBody}>
                Join your PG with an invitation code, or create a property as owner, to see its
                laundry room.
              </Text>
              <Pressable
                style={styles.stateBtn}
                onPress={() => router.push('/(auth)/join-pg' as any)}
              >
                <Text style={styles.stateBtnText}>Set Up Your PG →</Text>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView style={styles.stateSafeArea} edges={['top']}>
        <View style={styles.stateWrap}>
          <Text style={styles.stateBody}>Loading laundry room…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (inventoryStatus === 'error' && machines.length === 0) {
    return (
      <SafeAreaView style={styles.stateSafeArea} edges={['top']}>
        <View style={styles.stateWrap}>
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>Could not load machines</Text>
            <Text style={styles.stateBody}>
              {inventoryError || 'Please check your connection and try again.'}
            </Text>
            <Pressable
              style={styles.stateBtn}
              onPress={() => initPropertyInventory(property.propertyId).catch(() => {})}
            >
              <Text style={styles.stateBtnText}>Try Again</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (
    (inventoryStatus === 'idle' || inventoryStatus === 'loading') &&
    machines.length === 0
  ) {
    return (
      <SafeAreaView style={styles.stateSafeArea} edges={['top']}>
        <View style={styles.stateWrap}>
          <Text style={styles.stateBody}>Loading laundry room…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Dynamic Header and Capacity Summary */}
        <LaundryHeader
          machines={machines}
          propertyName={property.propertyName}
          location={property.location || 'Ground Floor'}
          canManage={canManage}
        />

        {/* Main Body */}
        <View style={styles.mainContent}>
          {inventoryStatus === 'error' && (
            <View style={styles.cacheBanner}>
              <Text style={styles.cacheBannerText}>
                {inventoryError || 'Could not refresh machines.'} Showing saved machines.
              </Text>
            </View>
          )}

          {/* Main Visual Feature: Illustrated Laundry Room */}
          <IllustratedRoom
            machines={machines}
            onSelectMachine={handleSelectMachine}
            canManage={canManage}
          />

          {/* Accessible Alternative: Compact Machine List */}
          <CompactMachineList
            machines={machines}
            onSelectMachine={handleSelectMachine}
            canManage={canManage}
          />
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
  stateSafeArea: {
    flex: 1,
    backgroundColor: NestColors.warmOffWhite,
  },
  stateWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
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
  cacheBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  cacheBannerText: { fontSize: 12, color: '#92400E', lineHeight: 17 },
  scrollView: {
    flex: 1,
    backgroundColor: NestColors.warmOffWhite,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: NestColors.warmOffWhite,
  },

  // ─── Dev Scenario Toolbar ─────────────────────────────────────────────────
  devBar: {
    backgroundColor: '#1E4634',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.12)',
    paddingVertical: 8,
    width: '100%',
    maxWidth: '100%',
    overflow: 'hidden',
  },
  devBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  devBarTitleBlock: {
    flex: 1,
    marginRight: 8,
  },
  devBarTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FDE047',
    letterSpacing: 0.8,
  },
  devBarSub: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '500',
  },
  devChipsScroll: {
    paddingHorizontal: 16,
    paddingRight: 24,
    gap: 6,
    alignItems: 'center',
  },
  devChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    justifyContent: 'center',
  },
  devChipActive: {
    backgroundColor: '#FFFFFF',
    borderColor: '#FFFFFF',
  },
  devChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  devChipTextActive: {
    color: NestColors.forestGreen,
    fontWeight: '800',
  },
  devManageBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    flexShrink: 0,
  },
  devManageBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: NestColors.forestGreen,
  },

  // ─── Header ───────────────────────────────────────────────────────────────
  headerContainer: {
    backgroundColor: NestColors.forestGreen,
    paddingHorizontal: 18,
    paddingBottom: 28,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  navBackBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBackChevron: {
    fontSize: 28,
    color: '#FFFFFF',
    fontWeight: '300',
    marginTop: -3,
  },
  navTitles: {
    alignItems: 'center',
  },
  navManageBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navManageBtnText: {
    fontSize: 18,
  },
  navHeaderTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  navHeaderSubtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.75)',
    marginTop: 2,
    fontWeight: '500',
  },

  // Summary Card
  summaryCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 20,
    padding: 16,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  summaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  summaryTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  summarySubtitle: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
    marginTop: 2,
  },
  openPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 5,
  },
  openPillDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: NestColors.available,
  },
  openPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerStatusCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 5,
  },
  syncPillDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  syncPillText: {
    fontSize: 10,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.9)',
  },
  progressBar: {
    height: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    borderRadius: 3,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressSegment: {
    height: '100%',
  },
  statPillsRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 5,
    backgroundColor: '#FFFFFF',
  },
  statDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statText: {
    fontSize: 12,
    fontWeight: '700',
  },

  // ─── Main Body Container ──────────────────────────────────────────────────
  mainContent: {
    backgroundColor: NestColors.warmOffWhite,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    marginTop: -16,
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    flex: 1,
  },

  // ─── Illustrated Room Section ─────────────────────────────────────────────
  roomSection: {
    marginBottom: 24,
  },
  hintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: NestColors.border,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  hintIcon: {
    fontSize: 14,
  },
  hintText: {
    fontSize: 13,
    fontWeight: '600',
    color: NestColors.darkText,
  },

  canvasFrame: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 10,
    borderWidth: 1,
    borderColor: NestColors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
  },
  canvas: {
    width: '100%',
    aspectRatio: 1200 / 896, // Matches the 1200x896 illustration exactly
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#F3EFEA',
  },

  // Empty canvas overlay
  canvasEmptyOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(250, 246, 240, 0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  canvasEmptyIcon: {
    fontSize: 32,
    marginBottom: 8,
  },
  canvasEmptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: NestColors.darkText,
    marginBottom: 4,
  },
  canvasEmptySub: {
    fontSize: 12,
    color: NestColors.secondaryText,
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 12,
  },
  canvasEmptyManageBtn: {
    backgroundColor: NestColors.forestGreen,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  canvasEmptyManageBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Hotspots
  hotspotTouchArea: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  badgeWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  hotspotBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 10,
    borderWidth: 1.2,
    gap: 3.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.18,
    shadowRadius: 3,
    elevation: 4,
    flexWrap: 'nowrap',
    alignSelf: 'center',
  },
  badgeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    flexShrink: 0,
  },
  badgeLabelText: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: -0.2,
    includeFontPadding: false,
    flexShrink: 0,
  },
  badgePointer: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderTopWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },
  drumTargetRing: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderStyle: 'dashed',
    marginTop: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },

  canvasFooter: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 10,
    paddingBottom: 2,
    borderTopWidth: 1,
    borderTopColor: '#F0ECE6',
    marginTop: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '600',
    color: NestColors.secondaryText,
  },

  annexNotice: {
    backgroundColor: '#F0F5F1',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 8,
    alignItems: 'center',
  },
  annexNoticeText: {
    fontSize: 11,
    color: NestColors.forestGreen,
    fontWeight: '600',
  },

  // ─── Compact Machine List ─────────────────────────────────────────────────
  listSection: {
    marginTop: 6,
    marginBottom: 8,
  },
  listHeaderRow: {
    marginBottom: 12,
  },
  listSectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: NestColors.darkText,
    letterSpacing: -0.2,
  },
  listSectionSubtitle: {
    fontSize: 12,
    color: NestColors.secondaryText,
    marginTop: 2,
  },

  filterTabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
    flexWrap: 'wrap',
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: NestColors.border,
  },
  filterChipActive: {
    backgroundColor: NestColors.forestGreen,
    borderColor: NestColors.forestGreen,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: NestColors.secondaryText,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },

  machineCardsContainer: {
    gap: 10,
  },
  compactCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: NestColors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
    gap: 12,
  },
  compactCardPressed: {
    backgroundColor: '#F9F7F4',
    transform: [{ scale: 0.99 }],
  },
  compactIdBadge: {
    minWidth: 44,
    height: 42,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactIdText: {
    fontSize: 13,
    fontWeight: '800',
  },
  compactInfo: {
    flex: 1,
  },
  compactTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  compactName: {
    fontSize: 15,
    fontWeight: '700',
    color: NestColors.darkText,
  },
  compactStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 4,
  },
  compactStatusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  compactStatusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  compactLocationText: {
    fontSize: 12,
    color: NestColors.secondaryText,
  },
  compactChevron: {
    fontSize: 20,
    color: '#CBD5E1',
    fontWeight: '300',
    paddingRight: 4,
  },

  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: NestColors.border,
  },
  emptyCardText: {
    fontSize: 13,
    color: NestColors.secondaryText,
    marginBottom: 10,
  },
  emptyCardManageBtn: {
    backgroundColor: NestColors.forestGreen,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  emptyCardManageBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
