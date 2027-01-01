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
import { router } from 'expo-router';

import { NestColors } from '@/constants/theme';
import { DRYING_SPACES, DryingSpace } from '@/data/mockData';

// ─── Rope Visual ──────────────────────────────────────────────────────────────
// Represents a drying rope with clips/spaces as visual slots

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

      {/* Rope line */}
      <View style={styles.ropeWrapper}>
        <View style={styles.ropeLine} />
        <View style={styles.spacesOnRope}>
          {spaces.map(space => (
            <Pressable
              key={space.id}
              style={[
                styles.clothClip,
                space.status === 'available' ? styles.clipAvailable : styles.clipOccupied,
              ]}
              onPress={() => onSelect(space)}
              android_ripple={{ color: 'rgba(0,0,0,0.08)' }}
            >
              {/* Clip pin */}
              <View style={[
                styles.clipPin,
                { backgroundColor: space.status === 'available' ? NestColors.available : NestColors.occupied }
              ]} />
              {/* Cloth hanging piece */}
              <View style={[
                styles.clothPiece,
                {
                  backgroundColor: space.status === 'available'
                    ? NestColors.sageGreen + '30'
                    : NestColors.occupied + '20',
                  borderColor: space.status === 'available'
                    ? NestColors.sageGreen
                    : NestColors.occupied + '60',
                }
              ]}>
                <Text style={styles.clipSlotLabel}>{space.label}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

// ─── Space Detail Sheet (bottom overlay) ─────────────────────────────────────

function SpaceDetailOverlay({
  space,
  onClose,
}: {
  space: DryingSpace;
  onClose: () => void;
}) {
  const isAvailable = space.status === 'available';

  function handleReserve() {
    // MOCK: In production, this calls the API to reserve the space.
    Alert.alert(
      'Reserve Drying Space?',
      `Reserve ${space.label} in ${space.location}?\n\n(Mock action — no backend connected)`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reserve',
          onPress: () => {
            Alert.alert('Reserved!', `${space.label} has been reserved for you. (Mock — not a real reservation)`);
            onClose();
          },
        },
      ]
    );
  }

  return (
    <View style={styles.overlay}>
      <Pressable style={styles.overlayBackdrop} onPress={onClose} />
      <View style={styles.sheet}>
        {/* Drag handle */}
        <View style={styles.sheetHandle} />

        <View style={styles.sheetHeader}>
          <View>
            <Text style={styles.sheetTitle}>Drying Space {space.label}</Text>
            <Text style={styles.sheetLocation}>{space.location}</Text>
          </View>
          <View style={[
            styles.sheetStatusPill,
            { backgroundColor: isAvailable ? NestColors.available + '20' : NestColors.occupied + '15' }
          ]}>
            <View style={[styles.sheetStatusDot, {
              backgroundColor: isAvailable ? NestColors.available : NestColors.occupied
            }]} />
            <Text style={[styles.sheetStatusText, {
              color: isAvailable ? NestColors.available : NestColors.occupied
            }]}>
              {isAvailable ? 'Available' : 'Occupied'}
            </Text>
          </View>
        </View>

        {!isAvailable && (
          <View style={styles.occupiedInfo}>
            <Text style={styles.occupiedInfoLabel}>Currently used by</Text>
            <Text style={styles.occupiedInfoValue}>{space.occupiedBy}</Text>
            {space.freesAt && (
              <>
                <Text style={styles.occupiedInfoLabel}>Expected free at</Text>
                <Text style={styles.occupiedInfoValue}>{space.freesAt}</Text>
              </>
            )}
          </View>
        )}

        {isAvailable && (
          <>
            <View style={styles.sheetInfoRow}>
              <Text style={styles.sheetInfoLabel}>Location</Text>
              <Text style={styles.sheetInfoValue}>{space.location}</Text>
            </View>
            <View style={styles.sheetInfoRow}>
              <Text style={styles.sheetInfoLabel}>Status</Text>
              <Text style={[styles.sheetInfoValue, { color: NestColors.available }]}>Ready to use</Text>
            </View>
            <Pressable
              style={styles.reserveBtn}
              onPress={handleReserve}
              android_ripple={{ color: 'rgba(255,255,255,0.15)' }}
            >
              <Text style={styles.reserveBtnText}>Reserve This Space</Text>
            </Pressable>
            <Text style={styles.reserveNote}>
              * Mock interaction. No real reservation is created.
            </Text>
          </>
        )}

        <Pressable style={styles.closeBtn} onPress={onClose}>
          <Text style={styles.closeBtnText}>Close</Text>
        </Pressable>
      </View>
    </View>
  );
}

// ─── Header ───────────────────────────────────────────────────────────────────

function DryingHeader() {
  const free = DRYING_SPACES.filter(s => s.status === 'available').length;
  const total = DRYING_SPACES.length;
  const occupied = total - free;

  return (
    <View style={styles.headerBanner}>
      {/* Decorative lines suggesting a terrace/outdoor space */}
      <View style={styles.terraceDeco}>
        {[0, 1, 2].map(i => (
          <View key={i} style={[styles.terraceBar, { opacity: 0.2 - i * 0.05 }]} />
        ))}
      </View>

      <Text style={styles.headerTitle}>Drying Area</Text>
      <Text style={styles.headerSub}>Terrace · All-day Access</Text>

      <View style={styles.headerStats}>
        <View style={[styles.headerStatPill, { backgroundColor: NestColors.available + '22' }]}>
          <Text style={[styles.headerStatText, { color: NestColors.available }]}>
            {free} Free
          </Text>
        </View>
        <View style={[styles.headerStatPill, { backgroundColor: NestColors.occupied + '18' }]}>
          <Text style={[styles.headerStatText, { color: NestColors.occupied }]}>
            {occupied} Occupied
          </Text>
        </View>
      </View>

      {/* Utilization bar */}
      <View style={styles.utilizationBar}>
        <View style={[styles.utilizationFill, { width: `${(free / total) * 100}%` }]} />
      </View>
      <Text style={styles.utilizationLabel}>{free} of {total} spaces available</Text>
    </View>
  );
}

// ─── Main Screen ──────────────────────────────────────────────────────────────

export default function DryingScreen() {
  const [selectedSpace, setSelectedSpace] = useState<DryingSpace | null>(null);

  // Split spaces into rows (Terrace A and Terrace B)
  const rowA = DRYING_SPACES.filter(s => s.location === 'Terrace Row A');
  const rowB = DRYING_SPACES.filter(s => s.location === 'Terrace Row B');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backChevron}>‹</Text>
        </Pressable>
        <Text style={styles.topBarTitle}>Drying Spaces</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        <DryingHeader />

        <View style={styles.body}>
          {/* Demo notice */}
          <View style={styles.demoBanner}>
            <Text style={styles.demoBannerText}>
              Demo preview · Drying spaces are not connected to the server yet. Reservations are
              simulated and do not affect real availability.
            </Text>
          </View>

          {/* Legend */}
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: NestColors.available }]} />
              <Text style={styles.legendText}>Available — Tap to reserve</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: NestColors.occupied }]} />
              <Text style={styles.legendText}>Occupied</Text>
            </View>
          </View>

          {/* Rope rows */}
          <Text style={styles.sectionLabel}>ROW A</Text>
          <DryingRopeRow label="Terrace Row A" spaces={rowA} onSelect={setSelectedSpace} />

          <Text style={styles.sectionLabel}>ROW B</Text>
          <DryingRopeRow label="Terrace Row B" spaces={rowB} onSelect={setSelectedSpace} />

          {/* All spaces list */}
          <Text style={styles.sectionLabel}>ALL SPACES</Text>
          <View style={styles.spaceGrid}>
            {DRYING_SPACES.map(space => (
              <Pressable
                key={space.id}
                style={[
                  styles.spaceCard,
                  space.status === 'available' ? styles.spaceCardAvail : styles.spaceCardOccupied,
                ]}
                onPress={() => setSelectedSpace(space)}
                android_ripple={{ color: 'rgba(0,0,0,0.06)' }}
              >
                <Text style={styles.spaceCardLabel}>{space.label}</Text>
                <Text style={[styles.spaceCardStatus, {
                  color: space.status === 'available' ? NestColors.available : NestColors.occupied
                }]}>
                  {space.status === 'available' ? 'Free' : space.occupiedBy}
                </Text>
                {space.freesAt && (
                  <Text style={styles.spaceCardFree}>free {space.freesAt}</Text>
                )}
              </Pressable>
            ))}
          </View>
        </View>

        <View style={{ height: 60 }} />
      </ScrollView>

      {/* Space detail overlay */}
      {selectedSpace && (
        <SpaceDetailOverlay
          space={selectedSpace}
          onClose={() => setSelectedSpace(null)}
        />
      )}
    </SafeAreaView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: NestColors.lightBlue },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: NestColors.lightBlue,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backChevron: { fontSize: 28, color: '#1A5F7A', fontWeight: '300', marginTop: -2 },
  topBarTitle: { fontSize: 17, fontWeight: '700', color: '#1A5F7A' },

  // Header
  headerBanner: {
    backgroundColor: NestColors.lightBlue,
    paddingHorizontal: 22,
    paddingBottom: 28,
    overflow: 'hidden',
  },
  terraceDeco: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: 80,
    gap: 0,
    justifyContent: 'space-around',
    paddingVertical: 8,
  },
  terraceBar: {
    height: 3,
    width: '100%',
    backgroundColor: '#1A5F7A',
    borderRadius: 2,
  },
  headerTitle: { fontSize: 26, fontWeight: '800', color: '#1A5F7A', letterSpacing: -0.3 },
  headerSub: { fontSize: 13, color: '#1A5F7A', opacity: 0.7, marginBottom: 14, marginTop: 4 },
  headerStats: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  headerStatPill: {
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  headerStatText: { fontSize: 13, fontWeight: '700' },
  utilizationBar: {
    height: 8,
    backgroundColor: 'rgba(26,95,122,0.15)',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 6,
  },
  utilizationFill: {
    height: '100%',
    backgroundColor: NestColors.available,
    borderRadius: 4,
  },
  utilizationLabel: { fontSize: 12, color: '#1A5F7A', opacity: 0.75 },

  // Body
  body: {
    backgroundColor: NestColors.warmOffWhite,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 20,
    paddingHorizontal: 16,
  },

  demoBanner: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  demoBannerText: { fontSize: 12, color: '#92400E', lineHeight: 17 },

  // Legend
  legendRow: {
    flexDirection: 'row',
    gap: 18,
    marginBottom: 20,
    flexWrap: 'wrap',
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12, color: NestColors.secondaryText },

  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: NestColors.secondaryText,
    letterSpacing: 1.3,
    marginBottom: 12,
    marginTop: 4,
  },

  // Rope Row
  ropeRow: { marginBottom: 28 },
  ropeLabel: { fontSize: 13, fontWeight: '600', color: NestColors.darkText, marginBottom: 16 },
  ropeWrapper: { position: 'relative' },
  ropeLine: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: NestColors.secondaryText + '50',
    borderRadius: 2,
  },
  spacesOnRope: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 8,
    justifyContent: 'space-around',
  },
  clothClip: { alignItems: 'center', gap: 0 },
  clipAvailable: {},
  clipOccupied: {},
  clipPin: { width: 6, height: 14, borderRadius: 3, zIndex: 2 },
  clothPiece: {
    width: 40,
    height: 50,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -2,
  },
  clipSlotLabel: { fontSize: 11, fontWeight: '700', color: NestColors.darkText },

  // Space Grid
  spaceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  spaceCard: {
    width: '22%',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  spaceCardAvail: {
    backgroundColor: NestColors.available + '15',
    borderWidth: 1.5,
    borderColor: NestColors.available + '40',
  },
  spaceCardOccupied: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: NestColors.border,
  },
  spaceCardLabel: { fontSize: 15, fontWeight: '800', color: NestColors.darkText, marginBottom: 4 },
  spaceCardStatus: { fontSize: 10, fontWeight: '700', textAlign: 'center' },
  spaceCardFree: { fontSize: 9, color: NestColors.secondaryText, marginTop: 2, textAlign: 'center' },

  // Space Detail Overlay
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'flex-end',
  },
  overlayBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 22,
    paddingBottom: 36,
    elevation: 16,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    backgroundColor: NestColors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 18,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: NestColors.darkText },
  sheetLocation: { fontSize: 13, color: NestColors.secondaryText, marginTop: 3 },
  sheetStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 5,
  },
  sheetStatusDot: { width: 8, height: 8, borderRadius: 4 },
  sheetStatusText: { fontSize: 12, fontWeight: '700' },
  occupiedInfo: { marginBottom: 18, gap: 4 },
  occupiedInfoLabel: { fontSize: 12, color: NestColors.secondaryText },
  occupiedInfoValue: { fontSize: 16, fontWeight: '700', color: NestColors.darkText, marginBottom: 8 },
  sheetInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetInfoLabel: { fontSize: 14, color: NestColors.secondaryText },
  sheetInfoValue: { fontSize: 14, fontWeight: '700', color: NestColors.darkText },
  reserveBtn: {
    backgroundColor: NestColors.forestGreen,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 8,
    elevation: 4,
    shadowColor: NestColors.forestGreen,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  reserveBtnText: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  reserveNote: {
    fontSize: 11,
    color: NestColors.secondaryText,
    textAlign: 'center',
    fontStyle: 'italic',
    marginBottom: 8,
  },
  closeBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    backgroundColor: NestColors.warmOffWhite,
    marginTop: 4,
  },
  closeBtnText: { fontSize: 14, fontWeight: '600', color: NestColors.secondaryText },
});
