import React, { useState } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  Alert,
  Modal,
  Platform,
  KeyboardAvoidingView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';

import { NestColors } from '@/constants/theme';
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

// ─── Status Visual Helpers ───────────────────────────────────────────────────

function getStatusBadge(status: MachineStatus) {
  switch (status) {
    case 'available':
      return { bg: NestColors.available + '18', color: '#1B4332', label: 'Available' };
    case 'occupied':
      return { bg: NestColors.occupied + '18', color: '#7C2D12', label: 'In Use' };
    case 'maintenance':
      return { bg: '#E5E7EB', color: '#374151', label: 'Out of Service' };
  }
}

// ─── Main Manage Screen ───────────────────────────────────────────────────────

export default function ManageMachinesScreen() {
  const workspace = useWorkspace();
  const property = workspace.property;
  const propertyId = property?.propertyId ?? '';
  const {
    machines,
    status: inventoryStatus,
    error: inventoryError,
  } = usePropertyInventory(property?.propertyId);

  // Modal form state
  const [modalVisible, setModalVisible] = useState(false);
  const [editingMachine, setEditingMachine] = useState<Machine | null>(null);

  // Form input fields
  const [label, setLabel] = useState('');
  const [location, setLocation] = useState('');
  const [status, setStatus] = useState<MachineStatus>('available');
  const [slotId, setSlotId] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
                onPress={() => refreshWorkspace().catch(() => {})}
              >
                <Text style={styles.stateBtnText}>Try Again</Text>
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

  const canManage = property.role === 'owner' || property.role === 'admin';
  if (!canManage) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.stateWrap}>
          <View style={styles.stateCard}>
            <Text style={styles.stateEmoji}>🔒</Text>
            <Text style={styles.stateTitle}>Owner or Admin Access Required</Text>
            <Text style={styles.stateBody}>
              Only the owner or an admin of {property.propertyName} can add, edit, or remove
              washing machines.
            </Text>
            <Pressable
              style={styles.stateBtn}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/laundry' as any))}
            >
              <Text style={styles.stateBtnText}>Go Back</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (inventoryStatus === 'error' && machines.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.stateWrap}>
          <View style={styles.stateCard}>
            <Text style={styles.stateTitle}>Could not load machines</Text>
            <Text style={styles.stateBody}>
              {inventoryError || 'Please check your connection and try again.'}
            </Text>
            <Pressable
              style={styles.stateBtn}
              onPress={() => initPropertyInventory(propertyId).catch(() => {})}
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
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.stateWrap}>
          <Text style={styles.stateBody}>Loading machines…</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Open modal for Adding
  const handleOpenAdd = () => {
    setEditingMachine(null);
    setLabel('');
    setLocation(property.location || 'Ground Floor');
    setStatus('available');

    // Find first unassigned slot as smart suggestion
    const assignedSlots = new Set(machines.map((m) => m.slotId).filter(Boolean));
    const firstFreeSlot = VALID_SLOTS.find((s) => !assignedSlots.has(s));
    setSlotId(firstFreeSlot || '');

    setFormError(null);
    setModalVisible(true);
  };

  // Open modal for Editing
  const handleOpenEdit = (machine: Machine) => {
    setEditingMachine(machine);
    setLabel(machine.label);
    setLocation(machine.location);
    setStatus(machine.status);
    setSlotId(machine.slotId || '');
    setFormError(null);
    setModalVisible(true);
  };

  // Save Add / Edit
  const handleSave = async () => {
    setFormError(null);
    setIsSubmitting(true);

    try {
      if (editingMachine) {
        // Update existing machine (empty slotId clears the illustration slot)
        const res = await updateMachineInProperty(propertyId, editingMachine.id, {
          label,
          location,
          status,
          slotId: slotId,
        });

        if (!res.success) {
          setFormError(res.error || 'Failed to update machine.');
          setIsSubmitting(false);
          return;
        }

        Alert.alert('Machine Updated', `"${res.machine?.label}" has been updated.`);
      } else {
        // Add new machine with stable server ID + per-property code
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

        Alert.alert('Machine Added', `"${res.machine?.label}" has been added to ${property.propertyName}.`);
      }

      setModalVisible(false);
    } catch (e: any) {
      setFormError(e?.message || 'An unexpected error occurred while saving.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Confirm and Remove machine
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
      ]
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
              router.replace('/laundry' as any);
            }
          }}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back to Laundry Room"
        >
          <Text style={styles.backChevron}>‹</Text>
        </Pressable>
        <View style={styles.topBarTitles}>
          <Text style={styles.topBarTitle}>Manage Machines</Text>
          <Text style={styles.topBarSub}>
            {property.propertyName} · {property.location}
          </Text>
        </View>
        <Pressable
          onPress={handleOpenAdd}
          style={styles.addNavBtn}
          accessibilityRole="button"
          accessibilityLabel="Add new machine"
        >
          <Text style={styles.addNavBtnText}>＋ Add</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Staff Banner */}
        <View style={styles.devNoticeBanner}>
          <View style={styles.devNoticeHeader}>
            <Text style={styles.devNoticeIcon}>🛠️</Text>
            <Text style={styles.devNoticeTitle}>OWNER / ADMIN INVENTORY</Text>
          </View>
          <Text style={styles.devNoticeBody}>
            Changes here are saved to the server for {property.propertyName} and visible to every
            resident of this property. Machines with an active wash session cannot be removed or
            taken out of service.
          </Text>
        </View>

        {/* Inventory Summary */}
        <View style={styles.summaryBox}>
          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.summaryCount}>{machines.length}</Text>
              <Text style={styles.summaryCountLabel}>Total Machines</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View>
              <Text style={[styles.summaryCount, { color: NestColors.available }]}>
                {machines.filter((m) => m.status === 'available').length}
              </Text>
              <Text style={styles.summaryCountLabel}>Available</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View>
              <Text style={[styles.summaryCount, { color: NestColors.occupied }]}>
                {machines.filter((m) => m.status === 'occupied').length}
              </Text>
              <Text style={styles.summaryCountLabel}>In Use</Text>
            </View>
            <View style={styles.summaryDivider} />
            <View>
              <Text style={[styles.summaryCount, { color: '#6B7280' }]}>
                {machines.filter((m) => m.status === 'maintenance').length}
              </Text>
              <Text style={styles.summaryCountLabel}>Service</Text>
            </View>
          </View>
        </View>

        {/* Machine List */}
        <View style={styles.listSection}>
          <View style={styles.listSectionHeader}>
            <Text style={styles.listTitle}>Property Machines</Text>
            <Text style={styles.listSub}>
              {machines.length === 0
                ? 'No machines in this inventory'
                : `Tap edit or remove to update inventory`}
            </Text>
          </View>

          {machines.length === 0 ? (
            <View style={styles.emptyStateCard}>
              <Text style={styles.emptyIcon}>📦</Text>
              <Text style={styles.emptyTitle}>No Machines Registered</Text>
              <Text style={styles.emptySub}>
                This property has zero washing machines. Tap &quot;Add Machine&quot; to register the first
                machine.
              </Text>
              <Pressable style={styles.emptyAddBtn} onPress={handleOpenAdd}>
                <Text style={styles.emptyAddBtnText}>＋ Add First Machine</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.machineCardList}>
              {machines.map((machine) => {
                const badge = getStatusBadge(machine.status);
                const hasSlot = !!machine.slotId;

                return (
                  <View key={machine.id} style={styles.machineItemCard}>
                    {/* Header Row */}
                    <View style={styles.machineItemTop}>
                      <View style={styles.machineItemTitleWrap}>
                        <Text style={styles.machineItemName}>{machine.label}</Text>
                        <Text style={styles.machineItemId}>
                          {machine.code ? `Machine code ${machine.code}` : 'Uncoded machine'}
                        </Text>
                      </View>
                      <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.statusPillText, { color: badge.color }]}>
                          {badge.label}
                        </Text>
                      </View>
                    </View>

                    {/* Metadata details */}
                    <View style={styles.machineMetaRow}>
                      <Text style={styles.machineMetaText}>📍 {machine.location}</Text>
                      <View style={styles.metaDot} />
                      <Text
                        style={[
                          styles.machineSlotText,
                          hasSlot ? styles.slotAssigned : styles.slotUnassigned,
                        ]}
                      >
                        {hasSlot ? `🖼️ Room Slot ${machine.slotId}` : '📋 Annex (List Only)'}
                      </Text>
                    </View>

                    {/* Actions */}
                    <View style={styles.machineItemActions}>
                      <Pressable
                        style={styles.actionBtnEdit}
                        onPress={() => handleOpenEdit(machine)}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit details for ${machine.label}`}
                      >
                        <Text style={styles.actionBtnEditText}>✎ Edit</Text>
                      </Pressable>

                      <Pressable
                        style={styles.actionBtnDelete}
                        onPress={() => handleConfirmRemove(machine)}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${machine.label}`}
                      >
                        <Text style={styles.actionBtnDeleteText}>🗑 Remove</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* Server scope footer */}
        <View style={styles.footerSection}>
          <Text style={styles.footerDisclaimer}>
            Property scope: {property.propertyName} · Inventory synced with Supabase
          </Text>
        </View>
      </ScrollView>

      {/* ─── Add / Edit Modal Form ─────────────────────────────────────────── */}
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
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View>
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
                <Text style={styles.modalCloseText}>✕</Text>
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={styles.modalFormScroll}>
              {/* Form Validation Alert */}
              {formError && (
                <View style={styles.formErrorBox}>
                  <Text style={styles.formErrorText}>⚠️ {formError}</Text>
                </View>
              )}

              {/* Display Label */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  Machine Display Name <Text style={styles.fieldRequired}>*</Text>
                </Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Washer 4 or Speed Queen 2"
                  placeholderTextColor="#9CA3AF"
                  value={label}
                  onChangeText={(t) => {
                    setLabel(t);
                    setFormError(null);
                  }}
                  autoCapitalize="words"
                />
                <Text style={styles.fieldHint}>Must be unique within this property.</Text>
              </View>

              {/* Floor / Room Location */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  Floor / Room Location <Text style={styles.fieldRequired}>*</Text>
                </Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. Ground Floor, Basement Annex"
                  placeholderTextColor="#9CA3AF"
                  value={location}
                  onChangeText={(t) => {
                    setLocation(t);
                    setFormError(null);
                  }}
                  autoCapitalize="sentences"
                />
              </View>

              {/* Machine Status */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Machine Status</Text>
                <View style={styles.statusSegmentRow}>
                  {(
                    [
                      ...(editingMachine?.status === 'occupied'
                        ? [{ key: 'occupied' as const, label: 'In Use' }]
                        : []),
                      { key: 'available' as const, label: 'Available' },
                      { key: 'maintenance' as const, label: 'Out of Service' },
                    ]
                  ).map((s) => {
                    const isSelected = status === s.key;
                    const lockedByActiveSession =
                      editingMachine?.status === 'occupied';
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

              {/* Illustrated Room Slot Assignment */}
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>
                  Room Illustration Slot <Text style={styles.fieldOptional}>(Optional)</Text>
                </Text>
                <Text style={styles.fieldHint}>
                  Assign to an interactive hotspot in the room illustration, or leave unassigned for
                  annex machines.
                </Text>

                <View style={styles.slotGrid}>
                  {/* None option */}
                  <Pressable
                    style={[styles.slotOption, slotId === '' && styles.slotOptionSelected]}
                    onPress={() => setSlotId('')}
                  >
                    <Text
                      style={[styles.slotOptionText, slotId === '' && styles.slotOptionTextSelected]}
                    >
                      None (Annex / List only)
                    </Text>
                  </Pressable>

                  {/* 6 Illustrated Slots */}
                  {VALID_SLOTS.map((s) => {
                    const isSelected = slotId === s;
                    // Check if slot is taken by another machine
                    const occupant = machines.find(
                      (m) => m.slotId === s && m.id !== editingMachine?.id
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
                            {isTaken ? `(In use by ${occupant?.label})` : 'Free'}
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

            {/* Modal Actions */}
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
  scrollView: {
    flex: 1,
    backgroundColor: NestColors.warmOffWhite,
  },
  scrollContent: {
    paddingBottom: Platform.OS === 'ios' ? 100 : 80,
  },

  // ─── Top Bar ───────────────────────────────────────────────────────────────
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
  addNavBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  addNavBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: NestColors.forestGreen,
  },

  // ─── Development Notice Banner ─────────────────────────────────────────────
  devNoticeBanner: {
    backgroundColor: '#FEF3C7',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  devNoticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  devNoticeIcon: {
    fontSize: 12,
  },
  devNoticeTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
    letterSpacing: 0.8,
  },
  devNoticeBody: {
    fontSize: 11,
    color: '#78350F',
    lineHeight: 16,
  },

  // ─── Summary Box ───────────────────────────────────────────────────────────
  summaryBox: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: NestColors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  summaryCount: {
    fontSize: 20,
    fontWeight: '800',
    color: NestColors.darkText,
    textAlign: 'center',
  },
  summaryCountLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: NestColors.secondaryText,
    marginTop: 2,
    textAlign: 'center',
  },
  summaryDivider: {
    width: 1,
    height: 28,
    backgroundColor: NestColors.border,
  },

  // ─── List Section ──────────────────────────────────────────────────────────
  listSection: {
    marginTop: 16,
    paddingHorizontal: 16,
  },
  listSectionHeader: {
    marginBottom: 12,
  },
  listTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: NestColors.darkText,
  },
  listSub: {
    fontSize: 12,
    color: NestColors.secondaryText,
    marginTop: 2,
  },

  machineCardList: {
    gap: 12,
  },
  machineItemCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: NestColors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  machineItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  machineItemTitleWrap: {
    flex: 1,
  },
  machineItemName: {
    fontSize: 16,
    fontWeight: '700',
    color: NestColors.darkText,
  },
  machineItemId: {
    fontSize: 10,
    color: '#9CA3AF',
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    marginTop: 2,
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
  machineMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
    flexWrap: 'wrap',
  },
  machineMetaText: {
    fontSize: 12,
    color: NestColors.secondaryText,
  },
  metaDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: NestColors.border,
  },
  machineSlotText: {
    fontSize: 11,
    fontWeight: '600',
  },
  slotAssigned: {
    color: NestColors.forestGreen,
  },
  slotUnassigned: {
    color: '#6B7280',
  },
  machineItemActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 10,
  },
  actionBtnEdit: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
  },
  actionBtnEditText: {
    fontSize: 12,
    fontWeight: '700',
    color: NestColors.darkText,
  },
  actionBtnDelete: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#FEE2E2',
  },
  actionBtnDeleteText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },

  // Empty State
  emptyStateCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: NestColors.border,
    marginVertical: 10,
  },
  emptyIcon: {
    fontSize: 36,
    marginBottom: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: NestColors.darkText,
    marginBottom: 4,
  },
  emptySub: {
    fontSize: 12,
    color: NestColors.secondaryText,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 16,
  },
  emptyAddBtn: {
    backgroundColor: NestColors.forestGreen,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 14,
  },
  emptyAddBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // Footer section
  footerSection: {
    marginTop: 24,
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  footerDisclaimer: {
    fontSize: 10,
    color: '#9CA3AF',
    fontStyle: 'italic',
    textAlign: 'center',
  },

  // ─── Modal Styles ───────────────────────────────────────────────────────────
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '90%',
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: NestColors.darkText,
  },
  modalSubtitle: {
    fontSize: 12,
    color: NestColors.secondaryText,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseText: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '700',
  },
  modalFormScroll: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  formErrorBox: {
    backgroundColor: '#FEE2E2',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  formErrorText: {
    fontSize: 12,
    color: '#B91C1C',
    fontWeight: '600',
    lineHeight: 17,
  },
  fieldGroup: {
    marginBottom: 18,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: NestColors.darkText,
    marginBottom: 6,
  },
  fieldRequired: {
    color: '#DC2626',
  },
  fieldOptional: {
    fontSize: 11,
    fontWeight: '500',
    color: '#9CA3AF',
  },
  fieldHint: {
    fontSize: 11,
    color: NestColors.secondaryText,
    marginBottom: 8,
    lineHeight: 15,
  },
  textInput: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: NestColors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: NestColors.darkText,
  },
  statusSegmentRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statusSegmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  statusSegmentBtnSelected: {
    backgroundColor: NestColors.forestGreen + '12',
    borderColor: NestColors.forestGreen,
  },
  statusSegmentText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B7280',
  },
  statusSegmentTextSelected: {
    color: NestColors.forestGreen,
    fontWeight: '800',
  },

  // Slot Grid
  slotGrid: {
    gap: 8,
  },
  slotOption: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: NestColors.border,
    borderRadius: 12,
    padding: 10,
  },
  slotOptionSelected: {
    borderColor: NestColors.forestGreen,
    backgroundColor: NestColors.forestGreen + '08',
  },
  slotOptionTaken: {
    opacity: 0.75,
    backgroundColor: '#F3F4F6',
  },
  slotOptionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  slotOptionKey: {
    fontSize: 13,
    fontWeight: '800',
    color: NestColors.darkText,
  },
  slotOccupantText: {
    fontSize: 11,
    color: '#6B7280',
  },
  slotOptionText: {
    fontSize: 13,
    fontWeight: '600',
    color: NestColors.darkText,
  },
  slotOptionTextSelected: {
    color: NestColors.forestGreen,
  },
  slotDescText: {
    fontSize: 11,
    color: NestColors.secondaryText,
  },
  slotOptionDescSelected: {
    color: NestColors.forestGreen,
  },

  // Modal Footer
  modalFooter: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4B5563',
  },
  modalSubmitBtn: {
    flex: 2,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
    backgroundColor: NestColors.forestGreen,
  },
  modalSubmitBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
