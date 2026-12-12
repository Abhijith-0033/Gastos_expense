import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Share,
  Linking,
} from 'react-native';
import { ScrollView, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import {
  ArrowLeft,
  Settings,
  Plus,
  Receipt,
  Share2,
  X,
  FileText,
  MessageSquare,
  Search,
  Users,
  Scale,
  PieChart,
} from 'lucide-react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { isToday, isYesterday, format } from 'date-fns';

import { Colors, Layout, Typography } from '../../constants/Theme';
import {
  getGroupById,
  getGroupMembers,
  getGroupExpenses,
  calculateBalancesPaise,
  calculateSettlementsPaise,
  getSettlementPayments,
  addSettlementPayment,
  deleteSettlementPayment,
  deleteExpense,
  generateBillGroupShareSummary,
  generateBillGroupPdfHtml,
  addMember,
  updateMemberName,
  updateMemberUpi,
  BillGroup,
  BillGroupMember,
  BillExpenseDetails,
  SettlementPayment,
} from '../../services/billSplitter';
import { BalancePaise, SettlementPaise } from '../../services/billSplitterEngine';
import { ExpenseListItem } from '../../components/bill-splitter/ExpenseListItem';
import { BalancesTab } from '../../components/bill-splitter/BalancesTab';
import { SummaryTab } from '../../components/bill-splitter/SummaryTab';
import { SwipeableRow } from '../../components/SwipeableRow';
import { ConfirmActionSheet } from '../../components/ConfirmActionSheet';

const MY_MEMBER_KEY = (groupId: number) => `bill_splitter_me_${groupId}`;

export default function GroupDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const groupId = parseInt(params.id as string, 10);

  const [group, setGroup] = useState<BillGroup | null>(null);
  const [members, setMembers] = useState<BillGroupMember[]>([]);
  const [expenses, setExpenses] = useState<BillExpenseDetails[]>([]);
  const [balancesPaise, setBalancesPaise] = useState<BalancePaise[]>([]);
  const [settlementsPaise, setSettlementsPaise] = useState<SettlementPaise[]>([]);
  const [settledPayments, setSettledPayments] = useState<SettlementPayment[]>([]);
  const [myMemberId, setMyMemberId] = useState<number | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'expenses' | 'balances' | 'summary'>('expenses');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [showExportOptions, setShowExportOptions] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showMembersModal, setShowMembersModal] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberUpi, setNewMemberUpi] = useState('');
  const [savingMember, setSavingMember] = useState(false);

  const [confirmSheet, setConfirmSheet] = useState<{
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [g, m, e, payments] = await Promise.all([
        getGroupById(groupId),
        getGroupMembers(groupId),
        getGroupExpenses(groupId),
        getSettlementPayments(groupId),
      ]);

      setGroup(g);
      setMembers(m);
      setExpenses(e);
      setSettledPayments(payments);

      if (g) {
        const bals = await calculateBalancesPaise(groupId);
        setBalancesPaise(bals);
        const sets = calculateSettlementsPaise(bals);
        setSettlementsPaise(sets);
      }

      // Load "who is me" identity
      const storedMe = await AsyncStorage.getItem(MY_MEMBER_KEY(groupId));
      if (storedMe) {
        setMyMemberId(parseInt(storedMe, 10));
      } else if (m.length > 0) {
        setMyMemberId(m[0].id);
      }
    } catch (e) {
      console.error(e);
      Alert.alert('Error', 'Failed to load group details');
      router.back();
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [groupId, router]);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const handleDeleteExpense = (exp: BillExpenseDetails) => {
    setConfirmSheet({
      title: 'Delete Expense?',
      description: `Are you sure you want to delete "${exp.title}"? Group balances will be updated immediately.`,
      onConfirm: async () => {
        setConfirmSheet(null);
        try {
          await deleteExpense(exp.id);
          fetchData();
        } catch (_e) {
          Alert.alert('Error', 'Failed to delete expense.');
        }
      },
    });
  };

  const handleSettle = async (settlement: SettlementPaise, method: 'cash' | 'upi') => {
    try {
      await addSettlementPayment(
        groupId,
        settlement.fromId,
        settlement.toId,
        settlement.amountPaise,
        method
      );
      fetchData();
    } catch (_e) {
      Alert.alert('Error', 'Failed to record settlement payment.');
    }
  };

  const handleDeletePayment = (paymentId: number) => {
    setConfirmSheet({
      title: 'Delete Settlement?',
      description: 'Are you sure you want to remove this settlement payment record?',
      onConfirm: async () => {
        setConfirmSheet(null);
        try {
          await deleteSettlementPayment(paymentId);
          fetchData();
        } catch (_e) {
          Alert.alert('Error', 'Failed to delete settlement record.');
        }
      },
    });
  };

  const handleShareWhatsApp = async () => {
    try {
      const text = await generateBillGroupShareSummary(groupId);
      const encoded = encodeURIComponent(text);
      const whatsappUrl = `whatsapp://send?text=${encoded}`;
      const canOpen = await Linking.canOpenURL(whatsappUrl);

      if (canOpen) {
        await Linking.openURL(whatsappUrl);
      } else {
        await Share.share({
          title: `${group?.name || 'Group'} Bill Split Summary`,
          message: text,
        });
      }
    } catch (e) {
      console.error('Failed to share via WhatsApp:', e);
    }
  };

  const handleExportPdf = async () => {
    setShowExportOptions(false);
    setExportingPdf(true);
    try {
      const html = await generateBillGroupPdfHtml(groupId);
      if (!html) {
        Alert.alert('Error', 'Failed to generate PDF content.');
        return;
      }
      const { uri } = await Print.printToFileAsync({ html });

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          dialogTitle: `Share ${group?.name || 'Group'} Bill Report`,
          UTI: 'com.adobe.pdf',
        });
      } else {
        Alert.alert('PDF Exported', 'PDF file created successfully.');
      }
    } catch (e) {
      console.error('PDF Export Error:', e);
      Alert.alert('Export Error', 'Failed to generate or share PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleAddNewMember = async () => {
    if (!newMemberName.trim()) {
      Alert.alert('Required', 'Please enter a member name');
      return;
    }
    setSavingMember(true);
    try {
      await addMember(groupId, newMemberName.trim(), newMemberUpi.trim() || undefined);
      setNewMemberName('');
      setNewMemberUpi('');
      await fetchData();
    } catch (_e) {
      Alert.alert('Error', 'Failed to add member.');
    } finally {
      setSavingMember(false);
    }
  };

  // Filtered & grouped expenses
  const filteredExpenses = useMemo(() => {
    if (!searchQuery.trim()) return expenses;
    const q = searchQuery.toLowerCase();
    return expenses.filter(e => e.title.toLowerCase().includes(q));
  }, [expenses, searchQuery]);

  const groupedExpenses = useMemo(() => {
    const groupsMap: { [key: string]: BillExpenseDetails[] } = {};

    filteredExpenses.forEach(exp => {
      const expDate = new Date(exp.date);
      let groupKey = format(expDate, 'MMMM d, yyyy');

      if (isToday(expDate)) {
        groupKey = 'TODAY';
      } else if (isYesterday(expDate)) {
        groupKey = 'YESTERDAY';
      }

      if (!groupsMap[groupKey]) {
        groupsMap[groupKey] = [];
      }
      groupsMap[groupKey].push(exp);
    });

    return Object.entries(groupsMap).map(([title, items]) => ({
      title,
      items,
    }));
  }, [filteredExpenses]);

  if (loading || !group) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={Colors.primary[600]} />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={24} color={Colors.gray[900]} />
          </TouchableOpacity>

          <View style={styles.headerTextContainer}>
            <View style={styles.groupHeaderRow}>
              <Text style={styles.groupEmoji}>{group.emoji || '🧾'}</Text>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {group.name}
              </Text>
            </View>
            {group.description ? (
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {group.description}
              </Text>
            ) : null}
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity onPress={() => setShowMembersModal(true)} hitSlop={8}>
              <Users size={20} color={Colors.gray[700]} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowExportOptions(true)} hitSlop={8}>
              <Share2 size={20} color={Colors.primary[600]} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.push(`/bill-splitter/manage-group?id=${groupId}`)}
              hitSlop={8}
            >
              <Settings size={20} color={Colors.gray[800]} />
            </TouchableOpacity>
          </View>
        </View>

        {/* 3-Tab Selector */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'expenses' && styles.tabItemActive]}
            onPress={() => setActiveTab('expenses')}
          >
            <Receipt
              size={16}
              color={activeTab === 'expenses' ? Colors.primary[700] : Colors.gray[500]}
            />
            <Text
              style={[styles.tabLabel, activeTab === 'expenses' && styles.tabLabelActive]}
            >
              Expenses
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'balances' && styles.tabItemActive]}
            onPress={() => setActiveTab('balances')}
          >
            <Scale
              size={16}
              color={activeTab === 'balances' ? Colors.primary[700] : Colors.gray[500]}
            />
            <Text
              style={[styles.tabLabel, activeTab === 'balances' && styles.tabLabelActive]}
            >
              Balances
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabItem, activeTab === 'summary' && styles.tabItemActive]}
            onPress={() => setActiveTab('summary')}
          >
            <PieChart
              size={16}
              color={activeTab === 'summary' ? Colors.primary[700] : Colors.gray[500]}
            />
            <Text
              style={[styles.tabLabel, activeTab === 'summary' && styles.tabLabelActive]}
            >
              Summary
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab Content */}
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchData();
              }}
            />
          }
        >
          {/* TAB 1: EXPENSES */}
          {activeTab === 'expenses' && (
            <View>
              {/* Search Bar */}
              <View style={styles.searchBar}>
                <Search size={16} color={Colors.gray[400]} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search group expenses..."
                  placeholderTextColor={Colors.gray[400]}
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
                {searchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <X size={16} color={Colors.gray[400]} />
                  </TouchableOpacity>
                )}
              </View>

              {/* Day-Grouped Expenses List */}
              {groupedExpenses.length > 0 ? (
                groupedExpenses.map(dayGroup => (
                  <View key={dayGroup.title} style={styles.dayGroupSection}>
                    <Text style={styles.dayGroupHeader}>{dayGroup.title}</Text>
                    {dayGroup.items.map(expense => (
                      <SwipeableRow
                        key={expense.id}
                        onDelete={() => handleDeleteExpense(expense)}
                        onEdit={() =>
                          router.push(
                            `/bill-splitter/add-group-expense?groupId=${groupId}&id=${expense.id}`
                          )
                        }
                      >
                        <ExpenseListItem
                          expense={expense}
                          myMemberId={myMemberId}
                          members={members}
                          onPress={() =>
                            router.push(
                              `/bill-splitter/add-group-expense?groupId=${groupId}&id=${expense.id}`
                            )
                          }
                        />
                      </SwipeableRow>
                    ))}
                  </View>
                ))
              ) : (
                <View style={styles.emptyContainer}>
                  <Text style={styles.emptyEmoji}>🧾</Text>
                  <Text style={styles.emptyTitle}>
                    {searchQuery ? 'No matching expenses' : 'No expenses yet'}
                  </Text>
                  <Text style={styles.emptyText}>
                    {searchQuery
                      ? 'Try another search term'
                      : 'Tap the + button to add the first shared expense!'}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* TAB 2: BALANCES */}
          {activeTab === 'balances' && (
            <BalancesTab
              settlements={settlementsPaise}
              balances={balancesPaise}
              members={members}
              myMemberId={myMemberId}
              settledPayments={settledPayments}
              onSettle={handleSettle}
              onDeletePayment={handleDeletePayment}
            />
          )}

          {/* TAB 3: SUMMARY */}
          {activeTab === 'summary' && (
            <SummaryTab
              group={group}
              members={members}
              expenses={expenses}
              balances={balancesPaise}
              onShareWhatsApp={handleShareWhatsApp}
              onExportPdf={handleExportPdf}
            />
          )}

          <View style={{ height: 100 }} />
        </ScrollView>

        {/* Floating Add Expense Button */}
        {activeTab === 'expenses' && (
          <TouchableOpacity
            style={styles.fab}
            onPress={() => router.push(`/bill-splitter/add-group-expense?groupId=${groupId}`)}
            activeOpacity={0.8}
          >
            <Plus size={28} color="white" />
          </TouchableOpacity>
        )}

        {/* Share / Export Options Sheet */}
        <Modal
          visible={showExportOptions}
          transparent
          animationType="fade"
          onRequestClose={() => setShowExportOptions(false)}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setShowExportOptions(false)}
          >
            <View style={styles.exportSheet}>
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>Share & Export</Text>

              <TouchableOpacity
                style={styles.exportOption}
                onPress={() => {
                  setShowExportOptions(false);
                  handleShareWhatsApp();
                }}
              >
                <View style={[styles.exportIcon, { backgroundColor: '#E8F5E9' }]}>
                  <MessageSquare size={20} color="#25D366" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.exportLabel}>Share on WhatsApp</Text>
                  <Text style={styles.exportSubLabel}>Quick text summary of balances and splits</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.exportOption}
                onPress={handleExportPdf}
                disabled={exportingPdf}
              >
                <View style={[styles.exportIcon, { backgroundColor: Colors.primary[50] }]}>
                  {exportingPdf ? (
                    <ActivityIndicator size="small" color={Colors.primary[600]} />
                  ) : (
                    <FileText size={20} color={Colors.primary[600]} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.exportLabel}>Export PDF Report</Text>
                  <Text style={styles.exportSubLabel}>Full breakdown with pie chart and details</Text>
                </View>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </Modal>

        {/* Inline Members Management Sheet */}
        <Modal
          visible={showMembersModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowMembersModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.membersSheetContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Group Members ({members.length})</Text>
                <TouchableOpacity onPress={() => setShowMembersModal(false)}>
                  <X size={20} color={Colors.gray[500]} />
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 300 }}>
                {members.map(m => (
                  <View key={`member-${m.id}`} style={styles.memberListItem}>
                    <View style={styles.memberAvatarCircle}>
                      <Text style={styles.memberAvatarChar}>{m.name.charAt(0).toUpperCase()}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.memberNameText}>
                        {m.name} {m.id === myMemberId ? '(You)' : ''}
                      </Text>
                      {m.upi_id ? (
                        <Text style={styles.memberUpiText}>UPI: {m.upi_id}</Text>
                      ) : (
                        <Text style={styles.noUpiText}>No UPI saved</Text>
                      )}
                    </View>
                  </View>
                ))}
              </ScrollView>

              <View style={styles.addMemberSection}>
                <Text style={styles.addMemberSectionTitle}>Add New Member</Text>
                <TextInput
                  style={styles.inlineMemberInput}
                  placeholder="Member Name"
                  placeholderTextColor={Colors.gray[400]}
                  value={newMemberName}
                  onChangeText={setNewMemberName}
                />
                <TextInput
                  style={styles.inlineMemberInput}
                  placeholder="UPI ID (optional)"
                  placeholderTextColor={Colors.gray[400]}
                  value={newMemberUpi}
                  onChangeText={setNewMemberUpi}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
                <TouchableOpacity
                  style={[styles.addMemberSubmitBtn, savingMember && { opacity: 0.7 }]}
                  onPress={handleAddNewMember}
                  disabled={savingMember}
                >
                  {savingMember ? (
                    <ActivityIndicator size="small" color="white" />
                  ) : (
                    <Text style={styles.addMemberSubmitText}>Add to Group</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {confirmSheet && (
          <ConfirmActionSheet
            visible={!!confirmSheet}
            title={confirmSheet.title}
            description={confirmSheet.description}
            confirmLabel="Delete"
            actionType="delete"
            onConfirm={confirmSheet.onConfirm}
            onCancel={() => setConfirmSheet(null)}
          />
        )}
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.white,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Layout.spacing.lg,
    paddingTop: 54,
    paddingBottom: Layout.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[100],
    backgroundColor: Colors.white,
  },
  backBtn: {
    padding: Layout.spacing.xs,
    marginLeft: -Layout.spacing.xs,
  },
  headerTextContainer: {
    flex: 1,
    marginHorizontal: Layout.spacing.sm,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  groupEmoji: {
    fontSize: 20,
  },
  headerTitle: {
    fontSize: Typography.size.lg,
    fontWeight: '800',
    color: Colors.gray[900],
  },
  headerSubtitle: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.gray[50],
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[200],
  },
  tabItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    gap: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemActive: {
    borderBottomColor: Colors.primary[600],
    backgroundColor: Colors.white,
  },
  tabLabel: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.gray[500],
  },
  tabLabelActive: {
    color: Colors.primary[700],
    fontWeight: '700',
  },
  scrollContent: {
    padding: Layout.spacing.lg,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.gray[100],
    borderRadius: Layout.radius.lg,
    paddingHorizontal: Layout.spacing.md,
    paddingVertical: 10,
    marginBottom: Layout.spacing.md,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: Typography.size.sm,
    color: Colors.gray[900],
    padding: 0,
  },
  dayGroupSection: {
    marginBottom: Layout.spacing.md,
  },
  dayGroupHeader: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.gray[500],
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: Layout.spacing.xs,
    marginLeft: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyEmoji: {
    fontSize: 48,
    marginBottom: Layout.spacing.sm,
  },
  emptyTitle: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: Colors.gray[800],
    marginBottom: 4,
  },
  emptyText: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
    textAlign: 'center',
    maxWidth: 220,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.primary[600],
    alignItems: 'center',
    justifyContent: 'center',
    ...Layout.shadows.md,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  exportSheet: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: Layout.radius.xl,
    borderTopRightRadius: Layout.radius.xl,
    padding: Layout.spacing.lg,
    paddingBottom: 40,
    ...Layout.shadows.lg,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.gray[300],
    alignSelf: 'center',
    marginBottom: Layout.spacing.md,
  },
  sheetTitle: {
    fontSize: Typography.size.lg,
    fontWeight: '800',
    color: Colors.gray[900],
    marginBottom: Layout.spacing.md,
  },
  exportOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Layout.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[100],
    gap: Layout.spacing.md,
  },
  exportIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportLabel: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.gray[900],
  },
  exportSubLabel: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
    marginTop: 2,
  },
  membersSheetContent: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: Layout.radius.xl,
    borderTopRightRadius: Layout.radius.xl,
    padding: Layout.spacing.lg,
    paddingBottom: 40,
    ...Layout.shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.md,
  },
  modalTitle: {
    fontSize: Typography.size.lg,
    fontWeight: '800',
    color: Colors.gray[900],
  },
  memberListItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[100],
    gap: 12,
  },
  memberAvatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberAvatarChar: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.primary[700],
  },
  memberNameText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.gray[900],
  },
  memberUpiText: {
    fontSize: 11,
    color: Colors.primary[600],
    marginTop: 2,
  },
  noUpiText: {
    fontSize: 11,
    color: Colors.gray[400],
    marginTop: 2,
  },
  addMemberSection: {
    marginTop: Layout.spacing.md,
    gap: 8,
  },
  addMemberSectionTitle: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.gray[700],
    marginBottom: 4,
  },
  inlineMemberInput: {
    backgroundColor: Colors.gray[50],
    borderWidth: 1,
    borderColor: Colors.gray[200],
    borderRadius: Layout.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: Typography.size.sm,
    color: Colors.gray[900],
  },
  addMemberSubmitBtn: {
    backgroundColor: Colors.primary[600],
    borderRadius: Layout.radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  addMemberSubmitText: {
    color: 'white',
    fontSize: Typography.size.sm,
    fontWeight: '700',
  },
});
