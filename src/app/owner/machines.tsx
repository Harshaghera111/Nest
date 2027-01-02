/**
 * src/app/owner/machines.tsx
 * Owner/admin machine inventory management.
 *
 * Server-backed via inventoryStore. Preserves all inventory invariants:
 * stable machine IDs, property-scoped codes, blocked removal/status changes
 * while a wash session is active, and support for any machine count (0+).
 */

import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { NestWorld as W } from '@/constants/theme';
import {
  Badge,
  CozyRoomStage,
  DecorativeBubbles,
  FloatingBubbles,
  Icons,
  NestIcon,
  PressableScale,
  SectionHeader,
  StateCard,
  WorldHeader,
  worldShared,
} from '@/components/ui/NestWorld';
import { Machine, MachineStatus } from '@/data/mockData';
import { usePropertyInventory, useWorkspace } from '@/hooks/useActiveProperty';
import {
  addMachineToProperty,
  initPropertyInventory,
  updateMachineInProperty,
  removeMachineFromProperty,
  VALID_SLOTS,
  SLOT_DESCRIPTIONS,
} from '@/store/inventoryStore';
import { refreshWorkspace } from '@/store/workspaceStore';

function statusVisual(status: MachineStatus) {
  switch (status) {
    case 'available':
      return { bg: W.mintSoft, color: '#1B6B4A', label: 'Available' };
    case 'occupied':
      return { bg: W.coralSoft, color: '#9C4530', label: 'In Use' };
    case 'maintenance':
      return { bg: '#EEF0F2', color: '#4B5563', label: 'Out of Service' };
  }
}

export default function OwnerMachinesScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const propertyId = property?.propertyId ?? '';
  const role = property?.role;
  const canManage = role === 'owner' || role === 'admin';

  const {
    machines,
    status: inventoryStatus,
    error: inventoryError,
  } = usePropertyInventory(property?.propertyId);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingMachine, setEditingMachine] = useState<Machine | null>(null);
  const [label, setLabel] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState<MachineStatus>('available');
  const [slotId, setSlotId] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  if (!property) {
    if (workspace.status === 'error') {
      return (
        <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
          <StatusBar style="dark" />
          <StateCard
            emoji="🏠"
            title="Could not load your property"
            body={workspace.error || 'Please check your connection and try again.'}
            actionLabel="Try Again"
            onAction={() => refreshWorkspace().catch(() => {})}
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
          emoji="🔒"
          title="Owner or admin access required"
          body={`Only the owner or an admin of ${property.propertyName} can manage machines.`}
          actionLabel="Go to Home"
          onAction={() => router.replace('/(tabs)' as any)}
        />
      </SafeAreaView>
    );
  }

  if (inventoryStatus === 'error' && machines.length === 0) {
    return (
      <SafeAreaView style={worldShared.stateWrap} edges={['top']}>
        <StatusBar style="dark" />
        <StateCard
          emoji="🧺"
          title="Could not load machines"
          body={inventoryError || 'Please check your connection and try again.'}
          actionLabel="Try Again"
          onAction={() => initPropertyInventory(propertyId).catch(() => {})}
        />
      </SafeAreaView>
    );
  }

  const handleRefresh = async () => {
    setRefreshing(true);
    await initPropertyInventory(propertyId).catch(() => {});
    setRefreshing(false);
  };

  const handleOpenAdd = () => {
    setEditingMachine(null);
    setLabel('');
    setLocation(property.location || 'Ground Floor');
    setStatus('available');
    const assignedSlots = new Set(machines.map((m) => m.slotId).filter(Boolean));
    const firstFreeSlot = VALID_SLOTS.find((s) => !assignedSlots.has(s));
    setSlotId(firstFreeSlot || '');
    setFormError(null);
    setModalVisible(true);
  };

  const handleOpenEdit = (machine: Machine) => {
    setEditingMachine(machine);
    setLabel(machine.label);
    setLocation(machine.location);
    setStatus(machine.status);
    setSlotId(machine.slotId || '');
    setFormError(null);
    setModalVisible(true);
  };

  const handleSave = async () => {
    setFormError(null);
    setIsSubmitting(true);
    try {
      if (editingMachine) {
        const res = await updateMachineInProperty(propertyId, editingMachine.id, {
          label,
          location,
          status,
          slotId,
        });
        if (!res.success) {
          setFormError(res.error || 'Failed to update machine.');
          setIsSubmitting(false);
          return;
        }
        Alert.alert('Machine Updated', `"${res.machine?.label}" has been updated.`);
      } else {
        const res = await addMachineToProperty(propertyId, {
          label,
          location,
          status,
          slotId: slotId || undefined,
        });
        if (!res.success) {
          setFormError(res.error || 'Failed to add machine.');
          setIsSubmitting(false);
          return;
        }
        Alert.alert(
          'Machine Added',
          `"${res.machine?.label}" has been added to ${property.propertyName}.`,
        );
      }
      setModalVisible(false);
    } catch (e: any) {
      setFormError(e?.message || 'An unexpected error occurred while saving.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmRemove = (machine: Machine) => {
    Alert.alert(
      'Remove Washing Machine?',
      `Are you sure you want to remove "${machine.label}"${machine.code ? ` (${machine.code})` : ''} from ${property.propertyName}?\n\nThis removes it from the laundry room and machine list. Its recorded wash history will also be removed. Machines with an active wash session cannot be removed.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            const res = await removeMachineFromProperty(propertyId, machine.id);
            if (!res.success) {
              Alert.alert('Cannot Remove Machine', res.error || 'Failed to remove machine.');
            } else {
              Alert.alert('Machine Removed', `"${machine.label}" was removed successfully.`);
            }
          },
        },
      ],
    );
  };

  const free = machines.filter((m) => m.status === 'available').length;
  const busy = machines.filter((m) => m.status === 'occupied').length;
  const service = machines.filter((m) => m.status === 'maintenance').length;

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar style="light" />

      <WorldHeader
        title="Machines"
        subtitle={`${property.propertyName} · ${machines.length} total`}
        leading={
          <View style={styles.leadingIcon}>
            <NestIcon name={Icons.washer} size={19} color="#FFFFFF" />
          </View>
        }
        right={
          <Pressable
            onPress={handleOpenAdd}
            style={({ pressed }) => [styles.addNavBtn, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityLabel="Add new machine"
          >
            <NestIcon name={Icons.plus} size={16} color={W.forestDeep} />
            <Text style={styles.addNavBtnText}>Add</Text>
          </Pressable>
        }
      >
        <View style={styles.headerCard}>
          <DecorativeBubbles tone="dark" style={{ opacity: 0.5 }} />
          <FloatingBubbles count={3} tone="dark" />
          <Text style={styles.headerKicker}>LAUNDRY ROOM INVENTORY</Text>
          <Text style={styles.headerTitle}>
            {machines.length === 0
              ? 'No machines registered yet'
              : `${machines.length} machine${machines.length === 1 ? '' : 's'} in this property`}
          </Text>
          <View style={styles.headerStats}>
            <View style={styles.headerStat}>
              <Text style={[styles.headerStatValue, { color: W.mint }]}>{free}</Text>
              <Text style={styles.headerStatLabel}>Free</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStat}>
              <Text style={[styles.headerStatValue, { color: '#FFC0AE' }]}>{busy}</Text>
              <Text style={styles.headerStatLabel}>In use</Text>
            </View>
            <View style={styles.headerStatDivider} />
            <View style={styles.headerStat}>
              <Text style={[styles.headerStatValue, { color: 'rgba(255,255,255,0.72)' }]}>
                {service}
              </Text>
              <Text style={styles.headerStatLabel}>Service</Text>
            </View>
          </View>
        </View>
      </WorldHeader>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={W.forest}
            colors={[W.forest]}
          />
        }
      >
        <View style={styles.notice}>
          <Text style={styles.noticeIcon}>🛠️</Text>
          <Text style={styles.noticeText}>
            Changes save to Supabase for {property.propertyName} and are visible to every resident.
            Machines with an active wash cannot be removed or taken out of service.
          </Text>
        </View>

        <SectionHeader label="LIVE ROOM VIEW" title="Laundry room" />
        <CozyRoomStage
          machines={machines}
          maxPods={6}
          onPressMachine={handleOpenEdit}
          emptyTitle="Add your first machine"
          emptyBody="Set up the laundry room so residents can see real-time availability."
          emptyActionLabel="＋ Add machine"
          onEmptyPress={handleOpenAdd}
          style={{ marginBottom: 20 }}
        />

        <SectionHeader
          label={machines.length === 0 ? 'EMPTY INVENTORY' : `${machines.length} MACHINES`}
          title="Property machines"
          actionLabel="＋ Add"
          onAction={handleOpenAdd}
        />

        {inventoryStatus === 'loading' && machines.length === 0 ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator color={W.forest} />
            <Text style={styles.loadingText}>Loading machines…</Text>
          </View>
        ) : machines.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyEmoji}>📦</Text>
            <Text style={styles.emptyTitle}>No machines registered</Text>
            <Text style={styles.emptyBody}>
              This property has zero washing machines. Add the first machine to get started.
            </Text>
            <PressableScale style={styles.emptyBtn} onPress={handleOpenAdd}>
              <Text style={styles.emptyBtnText}>＋ Add First Machine</Text>
            </PressableScale>
          </View>
        ) : (
          <View style={styles.list}>
            {machines.map((machine) => {
              const visual = statusVisual(machine.status);
              return (
                <View key={machine.id} style={styles.machineCard}>
                  <View style={styles.machineTop}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.machineName} numberOfLines={1}>
                        {machine.label}
                      </Text>
                      <Text style={styles.machineCode} numberOfLines={1}>
                        {machine.code ? `Machine code ${machine.code}` : 'Uncoded machine'}
                      </Text>
                    </View>
                    <Badge label={visual.label.toUpperCase()} bg={visual.bg} color={visual.color} />
                  </View>

                  <View style={styles.machineMetaRow}>
                    <Text style={styles.machineMetaText}>📍 {machine.location}</Text>
                    <View style={styles.metaDot} />
                    <Text style={styles.machineMetaText} numberOfLines={1}>
                      {machine.slotId ? `Room slot ${machine.slotId}` : 'Annex (list only)'}
                    </Text>
                  </View>

                  <View style={styles.machineActions}>
                    <Pressable
                      style={({ pressed }) => [styles.editBtn, pressed && { opacity: 0.75 }]}
                      onPress={() => handleOpenEdit(machine)}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${machine.label}`}
                    >
                      <Text style={styles.editBtnText}>Edit</Text>
                    </Pressable>
                    <Pressable
                      style={({ pressed }) => [styles.removeBtn, pressed && { opacity: 0.75 }]}
                      onPress={() => handleConfirmRemove(machine)}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${machine.label}`}
                    >
                      <Text style={styles.removeBtnText}>Remove</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <Text style={styles.footerText}>
          Property scope: {property.propertyName} · Inventory synced with Supabase
        </Text>
      </ScrollView>

      {/* Add / Edit Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>
                  {editingMachine ? 'Edit Machine' : 'Add New Machine'}
                </Text>
                <Text style={styles.modalSubtitle}>
                  {property.propertyName} · {property.location || 'Ground Floor'}
                </Text>
              </View>
              <Pressable
                onPress={() => setModalVisible(false)}
                style={styles.modalCloseBtn}
                accessibilityLabel="Close form"
              >
                <NestIcon name={Icons.close} size={16} color={W.muted} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={styles.modalFormScroll}>
              {formError ? (
                <View style={styles.formErrorBox}>
                  <Text style={styles.formErrorText}>⚠️ {formError}</Text>
                </View>
              ) : null}

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  Machine Display Name <Text style={styles.fieldRequired}>*</Text>
                </Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Washer 4 or Speed Queen 2"
                  placeholderTextColor={W.faint}
                  value={label}
                  onChangeText={(t) => {
                    setLabel(t);
                    setFormError(null);
                  }}
                  autoCapitalize="words"
                />
                <Text style={styles.fieldHint}>Must be unique within this property.</Text>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  Floor / Room Location <Text style={styles.fieldRequired}>*</Text>
                </Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Ground Floor, Basement Annex"
                  placeholderTextColor={W.faint}
                  value={location}
                  onChangeText={(t) => {
                    setLocation(t);
                    setFormError(null);
                  }}
                  autoCapitalize="sentences"
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Machine Status</Text>
                <View style={styles.statusSegmentRow}>
                  {[
                    ...(editingMachine?.status === 'occupied'
                      ? [{ key: 'occupied' as const, label: 'In Use' }]
                      : []),
                    { key: 'available' as const, label: 'Available' },
                    { key: 'maintenance' as const, label: 'Out of Service' },
                  ].map((s) => {
                    const isSelected = status === s.key;
                    const lockedByActiveSession = editingMachine?.status === 'occupied';
                    return (
                      <Pressable
                        key={s.key}
                        style={[
                          styles.statusSegmentBtn,
                          isSelected && styles.statusSegmentBtnSelected,
                          lockedByActiveSession && { opacity: 0.7 },
                        ]}
                        disabled={lockedByActiveSession}
                        onPress={() => setStatus(s.key)}
                      >
                        <Text
                          style={[
                            styles.statusSegmentText,
                            isSelected && styles.statusSegmentTextSelected,
                          ]}
                        >
                          {s.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text style={styles.fieldHint}>
                  {editingMachine?.status === 'occupied'
                    ? 'In Use is controlled by the active wash session. Complete the session before changing status.'
                    : 'In Use is set automatically when a resident starts a wash session.'}
                </Text>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  Room Illustration Slot{' '}
                  <Text style={styles.fieldOptional}>(Optional)</Text>
                </Text>
                <Text style={styles.fieldHint}>
                  Assign to an interactive hotspot in the room illustration, or leave unassigned for
                  annex machines.
                </Text>
                <View style={styles.slotGrid}>
                  <Pressable
                    style={[styles.slotOption, slotId === '' && styles.slotOptionSelected]}
                    onPress={() => setSlotId('')}
                  >
                    <Text
                      style={[
                        styles.slotOptionText,
                        slotId === '' && styles.slotOptionTextSelected,
                      ]}
                    >
                      None (Annex / List only)
                    </Text>
                  </Pressable>
                  {VALID_SLOTS.map((s) => {
                    const isSelected = slotId === s;
                    const occupant = machines.find(
                      (m) => m.slotId === s && m.id !== editingMachine?.id,
                    );
                    const isTaken = !!occupant;
                    return (
                      <Pressable
                        key={s}
                        style={[
                          styles.slotOption,
                          isSelected && styles.slotOptionSelected,
                          isTaken && !isSelected && styles.slotOptionTaken,
                        ]}
                        onPress={() => {
                          if (isTaken) {
                            Alert.alert(
                              'Slot Already Assigned',
                              `Slot ${s} is already assigned to "${occupant?.label}". Edit that machine first to free the slot, then try again.`,
                            );
                          } else {
                            setSlotId(s);
                          }
                        }}
                      >
                        <View style={styles.slotOptionHeader}>
                          <Text
                            style={[
                              styles.slotOptionKey,
                              isSelected && styles.slotOptionTextSelected,
                            ]}
                          >
                            {s}
                          </Text>
                          <Text
                            style={[
                              styles.slotOccupantText,
                              isSelected && styles.slotOptionTextSelected,
                            ]}
                          >
                            {isTaken ? `In use by ${occupant?.label}` : 'Free'}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.slotDescText,
                            isSelected && styles.slotOptionDescSelected,
                          ]}
                        >
                          {SLOT_DESCRIPTIONS[s]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={{ height: 24 }} />
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                style={styles.modalCancelBtn}
                onPress={() => setModalVisible(false)}
                disabled={isSubmitting}
              >
                <Text style={styles.modalCancelBtnText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalSubmitBtn, isSubmitting && { opacity: 0.6 }]}
                onPress={handleSave}
                disabled={isSubmitting}
              >
                <Text style={styles.modalSubmitBtnText}>
                  {isSubmitting ? 'Saving…' : editingMachine ? 'Update Machine' : 'Add Machine'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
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
  addNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: W.mint,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addNavBtnText: { fontSize: 12.5, fontWeight: '900', color: W.forestDeep },
  headerCard: {
    backgroundColor: 'rgba(255,255,255,0.11)',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    padding: 14,
    overflow: 'hidden',
  },
  headerKicker: {
    fontSize: 9,
    fontWeight: '900',
    color: W.mint,
    letterSpacing: 1.4,
    marginBottom: 3,
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.3 },
  headerStats: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.17)',
    borderRadius: 14,
    paddingVertical: 10,
    marginTop: 12,
  },
  headerStat: { flex: 1, alignItems: 'center' },
  headerStatValue: { fontSize: 18, fontWeight: '900', color: '#FFFFFF' },
  headerStatLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.62)',
    marginTop: 1,
  },
  headerStatDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.14)' },
  scroll: { flex: 1, backgroundColor: W.bg },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: Platform.OS === 'ios' ? 108 : 92,
  },
  notice: {
    flexDirection: 'row',
    gap: 9,
    backgroundColor: W.mintSoft,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#CDE8DA',
    padding: 12,
    marginBottom: 18,
  },
  noticeIcon: { fontSize: 15 },
  noticeText: { flex: 1, fontSize: 11.5, color: '#254C3A', lineHeight: 16, fontWeight: '600' },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: W.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: W.border,
    paddingVertical: 26,
  },
  loadingText: { fontSize: 12.5, color: W.muted, fontWeight: '600' },
  emptyCard: {
    backgroundColor: W.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: W.border,
    padding: 24,
    alignItems: 'center',
  },
  emptyEmoji: { fontSize: 30, marginBottom: 6 },
  emptyTitle: { fontSize: 14.5, fontWeight: '800', color: W.ink, marginBottom: 4 },
  emptyBody: {
    fontSize: 11.5,
    color: W.muted,
    textAlign: 'center',
    lineHeight: 17,
    marginBottom: 14,
  },
  emptyBtn: {
    backgroundColor: W.forest,
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  emptyBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  list: { gap: 11 },
  machineCard: {
    backgroundColor: W.surface,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: W.border,
    padding: 13,
    shadowColor: '#0E3528',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  machineTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  machineName: { fontSize: 15, fontWeight: '800', color: W.ink },
  machineCode: {
    fontSize: 10,
    color: W.faint,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 2,
  },
  machineMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    marginTop: 9,
    marginBottom: 11,
  },
  machineMetaText: { fontSize: 11.5, color: W.muted, fontWeight: '600' },
  metaDot: { width: 3.5, height: 3.5, borderRadius: 2, backgroundColor: W.border },
  machineActions: {
    flexDirection: 'row',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: W.border,
    paddingTop: 10,
  },
  editBtn: {
    flex: 1,
    backgroundColor: W.mintSoft,
    borderRadius: 11,
    paddingVertical: 9,
    alignItems: 'center',
  },
  editBtnText: { fontSize: 12, fontWeight: '800', color: W.forest },
  removeBtn: {
    flex: 1,
    backgroundColor: W.coralSoft,
    borderRadius: 11,
    paddingVertical: 9,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1D2C8',
  },
  removeBtnText: { fontSize: 12, fontWeight: '800', color: '#9C4530' },
  footerText: {
    fontSize: 10.5,
    color: W.faint,
    textAlign: 'center',
    marginTop: 18,
    fontWeight: '500',
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(14,53,40,0.45)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: W.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    maxHeight: '92%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: W.border,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: W.ink },
  modalSubtitle: { fontSize: 12, color: W.muted, marginTop: 2 },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: W.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalFormScroll: { paddingHorizontal: 20, paddingTop: 16 },
  formErrorBox: {
    backgroundColor: W.coralSoft,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#F1D2C8',
  },
  formErrorText: { fontSize: 12, color: '#9C4530', fontWeight: '700', lineHeight: 17 },
  fieldGroup: { marginBottom: 18 },
  fieldLabel: { fontSize: 12.5, fontWeight: '800', color: W.ink, marginBottom: 6 },
  fieldRequired: { color: '#C0503A' },
  fieldOptional: { fontSize: 10.5, fontWeight: '500', color: W.faint },
  fieldHint: { fontSize: 11, color: W.muted, marginTop: 6, lineHeight: 15 },
  textInput: {
    backgroundColor: W.bg,
    borderWidth: 1,
    borderColor: W.border,
    borderRadius: 13,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: W.ink,
  },
  statusSegmentRow: { flexDirection: 'row', gap: 8 },
  statusSegmentBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    backgroundColor: W.bg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: W.border,
  },
  statusSegmentBtnSelected: { backgroundColor: W.mintSoft, borderColor: W.forest },
  statusSegmentText: { fontSize: 11, fontWeight: '700', color: W.muted, textAlign: 'center' },
  statusSegmentTextSelected: { color: W.forest, fontWeight: '900' },
  slotGrid: { gap: 8, marginTop: 8 },
  slotOption: {
    backgroundColor: W.bg,
    borderWidth: 1,
    borderColor: W.border,
    borderRadius: 12,
    padding: 10,
  },
  slotOptionSelected: { borderColor: W.forest, backgroundColor: W.mintSoft },
  slotOptionTaken: { opacity: 0.7 },
  slotOptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  slotOptionKey: { fontSize: 13, fontWeight: '900', color: W.ink },
  slotOccupantText: { fontSize: 10.5, color: W.muted, fontWeight: '600' },
  slotOptionText: { fontSize: 13, fontWeight: '700', color: W.ink },
  slotOptionTextSelected: { color: W.forest },
  slotDescText: { fontSize: 10.5, color: W.muted },
  slotOptionDescSelected: { color: W.forest },
  modalFooter: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: W.border,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: W.bg,
  },
  modalCancelBtnText: { fontSize: 14, fontWeight: '700', color: W.muted },
  modalSubmitBtn: {
    flex: 2,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: W.forest,
  },
  modalSubmitBtnText: { fontSize: 14, fontWeight: '900', color: '#FFFFFF' },
});
