/**
 * src/app/(tabs)/laundry/index.tsx
 * Laundry Room — interactive illustrated room + machine pod grid.
 *
 * Inventory is property-scoped and server-backed (Supabase via inventoryStore).
 * Supports any machine count (0, 1, 2 default, 3, 6, 8, 10+). Illustration
 * hotspots render for slots M1–M3; every machine always appears in the pod grid.
 */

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

import { NestWorld as W } from '@/constants/theme';
import { Machine } from '@/data/mockData';
import { usePropertyInventory, useRealtimeState, useWorkspace } from '@/hooks/useActiveProperty';
import { initPropertyInventory } from '@/store/inventoryStore';
import { refreshWorkspace } from '@/store/workspaceStore';
import {
  Icons,
  MachinePodCard,
  NestIcon,
  PressableScale,
  SectionHeader,
  StateCard,
  WorldHeader,
  worldShared,
  worldStyles,
} from '@/components/ui/NestWorld';

// ─── Hotspot positions for laundry-room.jpg (1200 x 896) ──────────────────────

type HotspotPosition = { left: number; top: number; width: number; height: number };

const HOTSPOT_POSITIONS: Record<string, HotspotPosition> = {
  M1: { left: 47.5, top: 43.0, width: 11.5, height: 23.0 },
  M2: { left: 58.0, top: 54.0, width: 11.5, height: 23.0 },
  M3: { left: 68.5, top: 48.0, width: 11.5, height: 23.0 },
};

// ─── Status visual helpers ────────────────────────────────────────────────────

function hotspotTheme(machine: Machine) {
  switch (machine.status) {
    case 'available':
      return {
        dot: '#2E9C70',
        text: '#1B6B4A',
        border: 'rgba(46,156,112,0.45)',
        pulse: 'rgba(46,156,112,0.45)',
        short: 'Free',
        full: 'Available and ready for use',
      };
    case 'occupied':
      return {
        dot: W.coral,
        text: '#9C4530',
        border: 'rgba(224,122,95,0.5)',
        pulse: 'rgba(224,122,95,0.45)',
        short: machine.remainingMinutes !== undefined ? `${machine.remainingMinutes}m` : 'Busy',
        full:
          machine.remainingMinutes !== undefined
            ? `In use, finishes in ${machine.remainingMinutes} minutes`
            : 'In use',
      };
    default:
      return {
        dot: '#94A39B',
        text: '#4E5A54',
        border: 'rgba(148,163,155,0.55)',
        pulse: 'rgba(148,163,155,0.4)',
        short: 'Out',
        full: 'Out of service for maintenance',
      };
  }
}

// ─── Header + live summary ────────────────────────────────────────────────────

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
  const syncColor =
    realtime.status === 'connected'
      ? W.forestMid
      : realtime.status === 'connecting'
        ? '#3E8CA6'
        : W.faint;

  const availPct = total > 0 ? available / total : 0;
  const occPct = total > 0 ? occupied / total : 0;

  return (
    <WorldHeader
      variant="light"
      title="Laundry Room"
      subtitle={`${propertyName} · ${location}`}
      leading={
        <View style={styles.leadingIcon}>
          <NestIcon name={Icons.washerFill} size={18} color={W.forest} />
        </View>
      }
      right={
        canManage ? (
          <Pressable
            onPress={() => router.push('/laundry/manage' as any)}
            style={({ pressed }) => [styles.headerActionBtn, pressed && { opacity: 0.75 }]}
            accessibilityRole="button"
            accessibilityLabel="Manage inventory"
            hitSlop={8}
          >
            <NestIcon name={Icons.settings} size={17} color={W.ink} />
          </Pressable>
        ) : undefined
      }
    >
      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.summaryTitle}>
              {total === 0 ? 'No machines yet' : `${available} of ${total} ready to wash`}
            </Text>
            <Text style={styles.summarySub} numberOfLines={1}>
              {total === 0 ? 'Ask an owner or admin to add machines' : `Live ${location} capacity`}
            </Text>
          </View>
          <View style={styles.syncPill}>
            <View style={[styles.syncDot, { backgroundColor: syncColor }]} />
            <Text style={styles.syncText}>{syncLabel}</Text>
          </View>
        </View>

        <View style={styles.progressBar}>
          {available > 0 && (
            <View style={[styles.progressSegment, { width: `${availPct * 100}%`, backgroundColor: W.forestMid }]} />
          )}
          {occupied > 0 && (
            <View style={[styles.progressSegment, { width: `${occPct * 100}%`, backgroundColor: W.coral }]} />
          )}
          {total === 0 && <View style={[styles.progressSegment, { width: '100%', backgroundColor: W.bgDeep }]} />}
        </View>

        <View style={styles.statPillsRow}>
          <View style={[styles.statPill, { backgroundColor: W.mintSoft }]}>
            <View style={[styles.statDot, { backgroundColor: W.forestMid }]} />
            <Text style={[styles.statText, { color: W.forest }]}>{available} Free</Text>
          </View>
          <View style={[styles.statPill, { backgroundColor: W.coralSoft }]}>
            <View style={[styles.statDot, { backgroundColor: W.coral }]} />
            <Text style={[styles.statText, { color: '#95412C' }]}>{occupied} In use</Text>
          </View>
          {maintenance > 0 && (
            <View style={[styles.statPill, { backgroundColor: W.bgDeep }]}>
              <View style={[styles.statDot, { backgroundColor: W.faint }]} />
              <Text style={[styles.statText, { color: W.muted }]}>
                {maintenance} Service
              </Text>
            </View>
          )}
        </View>
      </View>
    </WorldHeader>
  );
}

// ─── Illustrated interactive room ─────────────────────────────────────────────

function IllustratedRoom({
  machines,
  onSelectMachine,
  canManage,
}: {
  machines: Machine[];
  onSelectMachine: (machineId: string) => void;
  canManage: boolean;
}) {
  const mappedCount = machines.filter(
    (m) => (m.slotId && HOTSPOT_POSITIONS[m.slotId]) || HOTSPOT_POSITIONS[m.id],
  ).length;

  return (
    <View style={styles.roomSection}>
      <View style={styles.hintBanner}>
        <NestIcon name={Icons.info} size={15} color={W.muted} />
        <Text style={styles.hintText}>
          Tap a machine in the room to open its controls.
        </Text>
      </View>

      <View style={styles.canvasFrame}>
        <View style={styles.canvas}>
          <Image
            source={require('@/assets/images/laundry-room.jpg')}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={300}
            accessibilityLabel="Illustrated laundry room with front-loading washing machines"
          />

          {machines.length === 0 && (
            <View style={styles.canvasEmptyOverlay}>
              <View style={styles.canvasEmptyIconWrap}>
                <NestIcon name={Icons.leaf} size={22} color={W.forest} />
              </View>
              <Text style={styles.canvasEmptyTitle}>No machines assigned</Text>
              <Text style={styles.canvasEmptySub}>
                {canManage
                  ? 'This property has no washing machines yet. Add the first one to bring the room to life.'
                  : 'Ask your property owner or admin to add washing machines.'}
              </Text>
              {canManage && (
                <PressableScale
                  style={[worldStyles.primaryBtn, { paddingVertical: 11, paddingHorizontal: 16 }]}
                  onPress={() => router.push('/laundry/manage' as any)}
                >
                  <Text style={[worldStyles.primaryBtnText, { fontSize: 13 }]}>+ Manage Inventory</Text>
                </PressableScale>
              )}
            </View>
          )}

          {machines.map((machine) => {
            const slotKey =
              machine.slotId ?? (HOTSPOT_POSITIONS[machine.id] ? machine.id : undefined);
            if (!slotKey) return null;
            const pos = HOTSPOT_POSITIONS[slotKey];
            if (!pos) return null;

            const theme = hotspotTheme(machine);
            const shortLabel =
              machine.code || machine.slotId || (machine.id.length <= 4 ? machine.id : machine.label.slice(0, 3));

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
                accessibilityLabel={`${machine.label}, ${theme.full}`}
                accessibilityHint="Opens machine details"
              >
                <View style={styles.badgeWrapper}>
                  <View style={[styles.hotspotBadge, { borderColor: theme.border }]}>
                    <View style={[styles.badgeDot, { backgroundColor: theme.dot }]} />
                    <Text style={[styles.badgeLabelText, { color: theme.text }]} numberOfLines={1}>
                      {shortLabel} · {theme.short}
                    </Text>
                  </View>
                  <View style={styles.badgePointer} />
                  <View style={[styles.drumTargetRing, { borderColor: theme.pulse }]} />
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.canvasFooter}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#2E9C70' }]} />
            <Text style={styles.legendText}>Available</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: W.coral }]} />
            <Text style={styles.legendText}>In use</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#A7B3AC' }]} />
            <Text style={styles.legendText}>Service</Text>
          </View>
        </View>

        {machines.length > mappedCount && (
          <View style={styles.annexNotice}>
            <Text style={styles.annexNoticeText}>
              {machines.length - mappedCount} additional{' '}
              {machines.length - mappedCount > 1 ? 'machines are' : 'machine is'} in annex bays — all
              available as pods below.
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Machine pod grid + filters ───────────────────────────────────────────────

type FilterKey = 'all' | 'available' | 'occupied' | 'maintenance';

function MachineGrid({
  machines,
  onSelectMachine,
  canManage,
}: {
  machines: Machine[];
  onSelectMachine: (machineId: string) => void;
  canManage: boolean;
}) {
  const [filter, setFilter] = useState<FilterKey>('all');
  const filtered = filter === 'all' ? machines : machines.filter((m) => m.status === filter);

  const filters: { key: FilterKey; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: machines.length },
    { key: 'available', label: 'Free', count: machines.filter((m) => m.status === 'available').length },
    { key: 'occupied', label: 'In use', count: machines.filter((m) => m.status === 'occupied').length },
    { key: 'maintenance', label: 'Service', count: machines.filter((m) => m.status === 'maintenance').length },
  ];

  return (
    <View style={styles.listSection}>
      <SectionHeader
        title="All machines"
        label={`${machines.length} IN THIS PROPERTY`}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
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
                {f.label}
              </Text>
              <View style={[styles.filterCount, isActive && styles.filterCountActive]}>
                <Text style={[styles.filterCountText, isActive && styles.filterCountTextActive]}>
                  {f.count}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>

      {filtered.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIconWrap}>
            <NestIcon name={machines.length === 0 ? Icons.washer : Icons.search} size={20} color={W.forest} />
          </View>
          <Text style={styles.emptyTitle}>
            {machines.length === 0 ? 'No machines registered' : 'Nothing in this status'}
          </Text>
          <Text style={styles.emptyText}>
            {machines.length === 0
              ? canManage
                ? 'Add the first washing machine to this property.'
                : 'Ask your property owner or admin to add machines.'
              : 'Try another filter to see the rest of the room.'}
          </Text>
          {machines.length === 0 && canManage && (
            <PressableScale
              style={[worldStyles.primaryBtn, { marginTop: 12, paddingVertical: 11, paddingHorizontal: 18 }]}
              onPress={() => router.push('/laundry/manage' as any)}
            >
              <Text style={[worldStyles.primaryBtnText, { fontSize: 13 }]}>+ Manage Inventory</Text>
            </PressableScale>
          )}
        </View>
      ) : (
        <View style={styles.podGrid}>
          {filtered.map((machine) => (
            <MachinePodCard
              key={machine.id}
              machine={machine}
              style={styles.podGridItem}
              onPress={() => onSelectMachine(machine.id)}
            />
          ))}
        </View>
      )}
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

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
        <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
          <StatusBar style="dark" />
          <StateCard
            icon={Icons.home}
            title="Could not load your property"
            body={workspace.error || 'Please check your connection and try again.'}
            actionLabel="Try Again"
            onAction={() => refreshWorkspace().catch(() => {})}
          />
        </SafeAreaView>
      );
    }
    if (workspace.status === 'no_property') {
      return (
        <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
          <StatusBar style="dark" />
          <StateCard
            icon={Icons.home}
            title="No property joined yet"
            body="Join your PG with an invitation code, or create a property as owner, to see its laundry room."
            actionLabel="Set Up Your PG →"
            onAction={() => router.push('/(auth)/join-pg' as any)}
          />
        </SafeAreaView>
      );
    }
    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <Text style={styles.loadingText}>Loading laundry room…</Text>
      </SafeAreaView>
    );
  }

  if (inventoryStatus === 'error' && machines.length === 0) {
    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <StateCard
          icon={Icons.washer}
          title="Could not load machines"
          body={inventoryError || 'Please check your connection and try again.'}
          actionLabel="Try Again"
          onAction={() => initPropertyInventory(property.propertyId).catch(() => {})}
        />
      </SafeAreaView>
    );
  }

  if ((inventoryStatus === 'idle' || inventoryStatus === 'loading') && machines.length === 0) {
    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <Text style={styles.loadingText}>Loading laundry room…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <LaundryHeader
          machines={machines}
          propertyName={property.propertyName}
          location={property.location || 'Ground Floor'}
          canManage={canManage}
        />

        <View style={styles.body}>
          {inventoryStatus === 'error' && (
            <View style={styles.cacheBanner}>
              <Text style={styles.cacheBannerText}>
                {inventoryError || 'Could not refresh machines.'} Showing saved machines.
              </Text>
            </View>
          )}

          <IllustratedRoom
            machines={machines}
            onSelectMachine={handleSelectMachine}
            canManage={canManage}
          />

          <MachineGrid
            machines={machines}
            onSelectMachine={handleSelectMachine}
            canManage={canManage}
          />

          <View style={{ height: Platform.OS === 'ios' ? 96 : 80 }} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: W.bg },
  loadingText: { fontSize: 14, color: W.muted, fontWeight: '600' },
  scrollView: { flex: 1, backgroundColor: W.bg },
  scrollContent: { flexGrow: 1, backgroundColor: W.bg },

  // Header
  leadingIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActionBtn: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: W.surface,
    borderWidth: 1,
    borderColor: W.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: {
    backgroundColor: W.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: W.border,
  },
  summaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 12,
  },
  summaryTitle: { fontSize: 17, fontWeight: '800', color: W.ink, letterSpacing: -0.3 },
  summarySubtitle: { fontSize: 11.5, color: W.muted, marginTop: 2 },
  summarySub: { fontSize: 11.5, color: W.muted, marginTop: 2 },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: W.bg,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 5,
  },
  syncDot: { width: 6, height: 6, borderRadius: 3 },
  syncText: { fontSize: 10, fontWeight: '700', color: W.muted },
  progressBar: {
    height: 6,
    backgroundColor: W.bgDeep,
    borderRadius: 3,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 12,
  },
  progressSegment: { height: '100%' },
  statPillsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 5,
  },
  statDot: { width: 6, height: 6, borderRadius: 3 },
  statText: { fontSize: 11.5, fontWeight: '700' },

  // Body
  body: {
    backgroundColor: W.bg,
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 8,
    flex: 1,
  },
  cacheBanner: {
    backgroundColor: W.goldSoft,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F0DEAE',
  },
  cacheBannerText: { fontSize: 11.5, color: '#6B4C0E', lineHeight: 17 },

  // Illustrated room
  roomSection: { marginBottom: 20 },
  hintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: W.surface,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: W.border,
    gap: 8,
  },
  hintEmoji: { fontSize: 14 },
  hintText: { flex: 1, fontSize: 12, fontWeight: '600', color: W.muted },
  canvasFrame: {
    backgroundColor: W.surface,
    borderRadius: 20,
    padding: 8,
    borderWidth: 1,
    borderColor: W.border,
  },
  canvas: {
    width: '100%',
    aspectRatio: 1200 / 896,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#F3EFEA',
  },
  canvasEmptyOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(244,240,231,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  canvasEmptyIcon: { fontSize: 30, marginBottom: 6 },
  canvasEmptyIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 14,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  canvasEmptyTitle: { fontSize: 16, fontWeight: '800', color: W.ink, marginBottom: 4 },
  canvasEmptySub: {
    fontSize: 12,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 12,
  },
  canvasEmptyManageBtn: {
    backgroundColor: W.forest,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  canvasEmptyManageBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  hotspotTouchArea: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  badgeWrapper: { alignItems: 'center', justifyContent: 'center' },
  hotspotBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 10,
    borderWidth: 1.2,
    gap: 3.5,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.18,
    shadowRadius: 3,
    elevation: 4,
    alignSelf: 'center',
  },
  badgeDot: { width: 5, height: 5, borderRadius: 2.5, flexShrink: 0 },
  badgeLabelText: {
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: -0.2,
    flexShrink: 0,
  },
  badgePointer: {
    width: 0,
    height: 0,
    borderStyle: 'solid',
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderTopWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: '#FFFFFF',
    marginTop: -1,
  },
  drumTargetRing: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderStyle: 'dashed',
    marginTop: 2,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  canvasFooter: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingTop: 10,
    paddingBottom: 2,
    borderTopWidth: 1,
    borderTopColor: W.border,
    marginTop: 8,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, fontWeight: '600', color: W.muted },
  annexNotice: {
    backgroundColor: W.sageSoft,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 8,
    alignItems: 'center',
  },
  annexNoticeText: {
    fontSize: 11,
    color: W.forest,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 16,
  },

  // Machine grid
  listSection: { marginTop: 2, marginBottom: 8 },
  filterRow: { gap: 8, paddingBottom: 14, paddingRight: 8 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: W.surface,
    borderWidth: 1,
    borderColor: W.border,
  },
  filterChipActive: {
    backgroundColor: W.forest,
    borderColor: W.forest,
  },
  filterChipText: { fontSize: 12, fontWeight: '700', color: W.muted },
  filterChipTextActive: { color: '#FFFFFF' },
  filterCount: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: W.bgDeep,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterCountActive: { backgroundColor: 'rgba(255,255,255,0.2)' },
  filterCountText: { fontSize: 10, fontWeight: '800', color: W.muted },
  filterCountTextActive: { color: '#FFFFFF' },

  podGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  podGridItem: { width: '48.3%' },

  emptyCard: {
    backgroundColor: W.surface,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: W.border,
  },
  emptyEmoji: { fontSize: 28, marginBottom: 6 },
  emptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: W.mintSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: W.ink, marginBottom: 4 },
  emptyText: { fontSize: 12, color: W.muted, textAlign: 'center', lineHeight: 18 },
});
