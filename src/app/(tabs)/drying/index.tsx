/**
 * src/app/(tabs)/drying/index.tsx
 * Drying Spaces — DEMO PREVIEW ONLY.
 *
 * Drying spaces are static mock data (DRYING_SPACES). Reservations are
 * simulated alerts and do not persist or sync to Supabase. Every surface on
 * this screen must keep that distinction clear.
 */

import React, { useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  Pressable,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { NestWorld as W } from '@/constants/theme';
import { DRYING_SPACES, DryingSpace } from '@/data/mockData';
import {
  DecorativeBubbles,
  DemoBanner,
  Icons,
  NestIcon,
  PressableScale,
  ProgressBar,
  SectionHeader,
  StatusPill,
  WorldHeader,
} from '@/components/ui/NestWorld';

// ─── Rope visual ──────────────────────────────────────────────────────────────

function DryingRopeRow({
  label,
  spaces,
  onSelect,
}: {
  label: string;
  spaces: DryingSpace[];
  onSelect: (space: DryingSpace) => void;
}) {
  return (
    <View style={styles.ropeRow}>
      <Text style={styles.ropeLabel}>{label}</Text>
      <View style={styles.ropeWrapper}>
        <View style={styles.ropeLine} />
        <View style={styles.spacesOnRope}>
          {spaces.map((space) => {
            const isAvail = space.status === 'available';
            return (
              <Pressable
                key={space.id}
                style={({ pressed }) => [styles.clothClip, pressed && { transform: [{ scale: 0.95 }] }]}
                onPress={() => onSelect(space)}
                android_ripple={{ color: 'rgba(0,0,0,0.06)' }}
                accessibilityRole="button"
                accessibilityLabel={`Drying space ${space.label}, ${isAvail ? 'available' : `occupied by ${space.occupiedBy}`}`}
              >
                <View
                  style={[
                    styles.clipPin,
                    { backgroundColor: isAvail ? '#4A9DB8' : W.coral },
                  ]}
                />
                <View
                  style={[
                    styles.clothPiece,
                    {
                      backgroundColor: isAvail ? W.skySoft : W.coralSoft,
                      borderColor: isAvail ? '#B7DEE9' : '#F1D2C8',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.clipSlotLabel,
                      { color: isAvail ? '#1F6E86' : '#9C4530' },
                    ]}
                  >
                    {space.label}
                  </Text>
                  {space.freesAt ? (
                    <Text style={styles.clipSlotSub}>{space.freesAt}</Text>
                  ) : (
                    <Text style={styles.clipSlotSub}>free</Text>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

// ─── Space detail sheet ───────────────────────────────────────────────────────

function SpaceDetailOverlay({
  space,
  onClose,
}: {
  space: DryingSpace;
  onClose: () => void;
}) {
  const isAvailable = space.status === 'available';

  function handleReserve() {
    // MOCK: no backend reservation is created.
    Alert.alert(
      'Reserve Drying Space?',
      `Reserve ${space.label} in ${space.location}?\n\n(Demo action — drying spaces are not connected to a backend yet)`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Simulate Reserve',
          onPress: () => {
            Alert.alert(
              'Simulated Reservation',
              `${space.label} would be reserved for you in the demo. No real reservation was saved.`,
            );
            onClose();
          },
        },
      ],
    );
  }

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.overlayBackdrop} onPress={onClose} />
      <View style={styles.sheet}>
        <View style={styles.sheetHandle} />

        <View style={styles.sheetHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sheetTitle}>Drying Space {space.label}</Text>
            <Text style={styles.sheetLocation}>{space.location}</Text>
          </View>
          <StatusPill
            status={isAvailable ? 'available' : 'occupied'}
            label={isAvailable ? 'Available' : 'Occupied'}
          />
        </View>

        <DemoBanner
          text="This is a visual preview. Reservation actions are simulated and do not affect real availability."
          style={{ marginBottom: 14 }}
        />

        {!isAvailable ? (
          <View style={styles.occupiedInfo}>
            <View style={styles.occupiedRow}>
              <Text style={styles.occupiedInfoLabel}>Currently used by</Text>
              <Text style={styles.occupiedInfoValue}>{space.occupiedBy}</Text>
            </View>
            {space.freesAt && (
              <View style={styles.occupiedRow}>
                <Text style={styles.occupiedInfoLabel}>Expected free at</Text>
                <Text style={styles.occupiedInfoValue}>{space.freesAt}</Text>
              </View>
            )}
          </View>
        ) : (
          <>
            <View style={styles.sheetInfoRow}>
              <Text style={styles.sheetInfoLabel}>Location</Text>
              <Text style={styles.sheetInfoValue}>{space.location}</Text>
            </View>
            <View style={styles.sheetInfoRow}>
              <Text style={styles.sheetInfoLabel}>Status</Text>
              <Text style={[styles.sheetInfoValue, { color: '#1B6B4A' }]}>Ready to use</Text>
            </View>
            <PressableScale style={styles.reserveBtn} onPress={handleReserve}>
              <Text style={styles.reserveBtnText}>Simulate Reservation</Text>
            </PressableScale>
            <Text style={styles.reserveNote}>Demo interaction — no real reservation is created.</Text>
          </>
        )}

        <Pressable style={styles.closeBtn} onPress={onClose}>
          <Text style={styles.closeBtnText}>Close</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function DryingScreen() {
  const [selectedSpace, setSelectedSpace] = useState<DryingSpace | null>(null);

  const free = DRYING_SPACES.filter((s) => s.status === 'available').length;
  const total = DRYING_SPACES.length;
  const occupied = total - free;

  const rowA = DRYING_SPACES.filter((s) => s.location === 'Terrace Row A');
  const rowB = DRYING_SPACES.filter((s) => s.location === 'Terrace Row B');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        <WorldHeader
          title="Drying Spaces"
          subtitle="Terrace · Demo preview"
          style={{ backgroundColor: '#1F6E86' }}
          leading={
            <View style={styles.leadingIcon}>
              <NestIcon name={Icons.wind} size={19} color="#FFFFFF" />
            </View>
          }
          right={
            <View style={styles.demoHeaderChip}>
              <Text style={styles.demoHeaderChipText}>DEMO</Text>
            </View>
          }
        >
          <View style={styles.summaryCard}>
            <DecorativeBubbles tone="dark" style={{ opacity: 0.4 }} />
            <View style={styles.summaryTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryTitle}>
                  {free} of {total} spaces free
                </Text>
                <Text style={styles.summarySub}>Static preview data · not server-backed</Text>
              </View>
              <View style={styles.summaryPills}>
                <View style={[styles.summaryPill, { backgroundColor: 'rgba(159,228,194,0.22)' }]}>
                  <Text style={[styles.summaryPillText, { color: W.mint }]}>{free} Free</Text>
                </View>
                <View style={[styles.summaryPill, { backgroundColor: 'rgba(224,122,95,0.24)' }]}>
                  <Text style={[styles.summaryPillText, { color: '#FFC2B3' }]}>
                    {occupied} Busy
                  </Text>
                </View>
              </View>
            </View>
            <ProgressBar
              progress={total > 0 ? free / total : 0}
              color={W.mint}
              trackColor="rgba(255,255,255,0.18)"
              height={8}
            />
            <Text style={styles.summaryFooter}>{free} of {total} drying spots available in the demo</Text>
          </View>
        </WorldHeader>

        <View style={styles.body}>
          <DemoBanner
            text="Drying spaces are not connected to the server yet. Everything below uses static demo data and simulated reservations."
            style={{ marginBottom: 16 }}
          />

          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: '#4A9DB8' }]} />
              <Text style={styles.legendText}>Available (demo)</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: W.coral }]} />
              <Text style={styles.legendText}>Occupied (demo)</Text>
            </View>
          </View>

          <SectionHeader label="CLOTHESLINE" title="Terrace Row A" />
          <View style={styles.ropeCard}>
            <DryingRopeRow label="Terrace Row A" spaces={rowA} onSelect={setSelectedSpace} />
          </View>

          <SectionHeader label="CLOTHESLINE" title="Terrace Row B" />
          <View style={styles.ropeCard}>
            <DryingRopeRow label="Terrace Row B" spaces={rowB} onSelect={setSelectedSpace} />
          </View>

          <SectionHeader label="ALL SPACES · DEMO" title="Browse spots" />
          <View style={styles.spaceGrid}>
            {DRYING_SPACES.map((space) => {
              const isAvail = space.status === 'available';
              return (
                <PressableScale
                  key={space.id}
                  style={[
                    styles.spaceCard,
                    isAvail ? styles.spaceCardAvail : styles.spaceCardOccupied,
                  ]}
                  onPress={() => setSelectedSpace(space)}
                  accessibilityLabel={`Drying space ${space.label}, ${isAvail ? 'available' : 'occupied'} (demo)`}
                >
                  <Text style={styles.spaceCardLabel}>{space.label}</Text>
                  <Text
                    style={[
                      styles.spaceCardStatus,
                      { color: isAvail ? '#1F6E86' : '#9C4530' },
                    ]}
                    numberOfLines={1}
                  >
                    {isAvail ? 'Free' : space.occupiedBy}
                  </Text>
                  {space.freesAt ? (
                    <Text style={styles.spaceCardFree}>free {space.freesAt}</Text>
                  ) : (
                    <Text style={styles.spaceCardFree}>demo</Text>
                  )}
                </PressableScale>
              );
            })}
          </View>

          <View style={styles.footerNote}>
            <Text style={styles.footerNoteText}>
              Coming soon: real drying-space reservations backed by Supabase. Until then, drying
              availability is a preview only.
            </Text>
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {selectedSpace && (
        <SpaceDetailOverlay space={selectedSpace} onClose={() => setSelectedSpace(null)} />
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#1F6E86' },
  scroll: { flex: 1, backgroundColor: W.bg },
  leadingIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoHeaderChip: {
    backgroundColor: W.gold,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoHeaderChipText: { fontSize: 9, fontWeight: '900', color: '#5B3E07', letterSpacing: 1 },

  summaryCard: {
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
  },
  summaryTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  summarySub: { fontSize: 11, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  summaryPills: { gap: 4, alignItems: 'flex-end' },
  summaryPill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  summaryPillText: { fontSize: 10, fontWeight: '800' },
  summaryFooter: { fontSize: 10.5, color: 'rgba(255,255,255,0.65)', marginTop: 8, fontWeight: '500' },

  body: {
    backgroundColor: W.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    marginTop: -18,
    paddingTop: 20,
    paddingHorizontal: 16,
  },

  legendRow: {
    flexDirection: 'row',
    gap: 18,
    marginBottom: 16,
    flexWrap: 'wrap',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 4.5 },
  legendText: { fontSize: 11.5, color: W.muted, fontWeight: '600' },

  ropeCard: {
    backgroundColor: W.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: W.border,
    padding: 14,
    marginBottom: 18,
  },
  ropeRow: {},
  ropeLabel: { fontSize: 11, fontWeight: '700', color: W.faint, marginBottom: 8 },
  ropeWrapper: { position: 'relative', paddingTop: 4 },
  ropeLine: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: '#B7DEE9',
    borderRadius: 2,
  },
  spacesOnRope: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 4,
    justifyContent: 'space-around',
    flexWrap: 'wrap',
  },
  clothClip: { alignItems: 'center' },
  clipPin: { width: 6, height: 14, borderRadius: 3, zIndex: 2 },
  clothPiece: {
    width: 44,
    height: 54,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -2,
    padding: 3,
  },
  clipSlotLabel: { fontSize: 12, fontWeight: '800' },
  clipSlotSub: { fontSize: 8.5, fontWeight: '600', color: W.faint, marginTop: 2 },

  spaceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 18,
  },
  spaceCard: {
    width: '22.5%',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    borderWidth: 1.5,
  },
  spaceCardAvail: {
    backgroundColor: W.skySoft,
    borderColor: '#B7DEE9',
  },
  spaceCardOccupied: {
    backgroundColor: W.surface,
    borderColor: W.border,
  },
  spaceCardLabel: { fontSize: 15, fontWeight: '800', color: W.ink, marginBottom: 3 },
  spaceCardStatus: { fontSize: 9.5, fontWeight: '700', textAlign: 'center' },
  spaceCardFree: { fontSize: 8.5, color: W.faint, marginTop: 2, textAlign: 'center' },

  footerNote: { alignItems: 'center', paddingHorizontal: 8 },
  footerNoteText: {
    fontSize: 10.5,
    color: W.faint,
    textAlign: 'center',
    lineHeight: 16,
    fontStyle: 'italic',
  },

  // Overlay / sheet
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
    zIndex: 50,
  },
  overlayBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(14,53,40,0.45)',
  },
  sheet: {
    backgroundColor: W.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    paddingBottom: 34,
    elevation: 16,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    backgroundColor: W.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: W.ink },
  sheetLocation: { fontSize: 12.5, color: W.muted, marginTop: 3 },
  occupiedInfo: { gap: 8, marginBottom: 16 },
  occupiedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: W.bg,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  occupiedInfoLabel: { fontSize: 12, color: W.muted },
  occupiedInfoValue: { fontSize: 13.5, fontWeight: '800', color: W.ink },
  sheetInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  sheetInfoLabel: { fontSize: 13, color: W.muted },
  sheetInfoValue: { fontSize: 13, fontWeight: '800', color: W.ink },
  reserveBtn: {
    backgroundColor: W.forest,
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  reserveBtnText: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  reserveNote: {
    fontSize: 10.5,
    color: W.faint,
    textAlign: 'center',
    fontStyle: 'italic',
    marginBottom: 8,
  },
  closeBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: W.bg,
    marginTop: 4,
  },
  closeBtnText: { fontSize: 14, fontWeight: '700', color: W.muted },
});
