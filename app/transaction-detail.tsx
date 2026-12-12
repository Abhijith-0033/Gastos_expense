import React, { useEffect, useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  TouchableOpacity, 
  ScrollView, 
  ActivityIndicator, 
  Alert,
  StatusBar,
  DeviceEventEmitter
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { 
  ArrowLeft, 
  Edit3, 
  Trash2, 
  Calendar, 
  Clock, 
  Tag, 
  Wallet, 
  FileText, 
  ArrowDownLeft, 
  ArrowUpRight, 
  RotateCcw,
  Layers
} from 'lucide-react-native';
import { format, parseISO } from 'date-fns';
import { Colors, Typography, Layout } from '../constants/Theme';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { getTransactionById, deleteTransaction, Transaction, Account } from '../services/database';
import { formatCurrency } from '../utils/currency';
import { safeBack } from '../utils/navigation';
import { ConfirmActionSheet } from '../components/ConfirmActionSheet';

export default function TransactionDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { accounts, refreshData } = useApp();
  const { colors, radius } = useTheme();

  const [loading, setLoading] = useState(true);
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let isMounted = true;
    if (id) {
      getTransactionById(Number(id))
        .then((tx) => {
          if (isMounted) {
            setTransaction(tx);
            setLoading(false);
          }
        })
        .catch((err) => {
          console.error('[TransactionDetail] Failed to load:', err);
          if (isMounted) {
            Alert.alert('Error', 'Unable to load transaction details.');
            setLoading(false);
          }
        });
    } else {
      setLoading(false);
    }
    return () => {
      isMounted = false;
    };
  }, [id]);

  const matchedAccount = accounts.find((a: Account) => a.id === transaction?.account_id);

  const isIncome = transaction?.type === 'income' || transaction?.category === 'Income';
  const isTransfer = transaction?.type === 'transfer' || transaction?.category === 'Transfer';

  let badgeColor = colors.danger[600];
  let badgeBg = '#FEE2E2';
  let badgeLabel = 'EXPENSE';
  let amountSign = '-';

  if (isIncome) {
    badgeColor = colors.success[600];
    badgeBg = '#DCFCE7';
    badgeLabel = 'INCOME';
    amountSign = '+';
  } else if (isTransfer) {
    badgeColor = colors.primary[600];
    badgeBg = '#DBEAFE';
    badgeLabel = 'TRANSFER';
    amountSign = '';
  }

  const handleDelete = async () => {
    if (!transaction || isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteTransaction(
        transaction.id, 
        transaction.account_id, 
        transaction.amount, 
        transaction.category
      );
      await refreshData();
      DeviceEventEmitter.emit('RECOMPUTE_SATISFACTION');
      setConfirmDelete(false);
      safeBack(router);
    } catch (err) {
      console.error('[TransactionDetail] Delete error:', err);
      Alert.alert('Error', 'Failed to delete transaction.');
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]}>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={colors.primary[600]} />
        </View>
      </SafeAreaView>
    );
  }

  if (!transaction) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity 
            style={[styles.iconButton, { backgroundColor: colors.white }]} 
            onPress={() => safeBack(router)}
          >
            <ArrowLeft size={20} color={colors.gray[800]} />
          </TouchableOpacity>
        </View>
        <View style={styles.centerContainer}>
          <Text style={[styles.emptyText, { color: colors.gray[500] }]}>
            Transaction not found
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  let formattedDate = 'N/A';
  let formattedTime = 'N/A';
  try {
    const parsed = parseISO(transaction.date);
    formattedDate = format(parsed, 'EEEE, dd MMMM yyyy');
    formattedTime = format(parsed, 'hh:mm a');
  } catch {}

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.gray[50] }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle="dark-content" />

      {/* Header Bar */}
      <View style={styles.headerRow}>
        <TouchableOpacity 
          style={[styles.iconButton, { backgroundColor: colors.white }]} 
          onPress={() => safeBack(router)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <ArrowLeft size={20} color={colors.gray[800]} />
        </TouchableOpacity>

        <Text style={[styles.headerTitle, { color: colors.gray[900] }]}>
          Transaction Details
        </Text>

        <TouchableOpacity 
          style={[styles.iconButton, { backgroundColor: colors.white }]} 
          onPress={() => router.push({ pathname: '/edit-transaction', params: { id: transaction.id } })}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Edit3 size={18} color={colors.primary[600]} />
        </TouchableOpacity>
      </View>

      <ScrollView 
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 24) + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Main Amount Hero Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
          <View style={[styles.typeBadge, { backgroundColor: badgeBg }]}>
            {isIncome ? (
              <ArrowDownLeft size={14} color={badgeColor} style={{ marginRight: 4 }} />
            ) : isTransfer ? (
              <RotateCcw size={14} color={badgeColor} style={{ marginRight: 4 }} />
            ) : (
              <ArrowUpRight size={14} color={badgeColor} style={{ marginRight: 4 }} />
            )}
            <Text style={[styles.typeBadgeText, { color: badgeColor }]}>{badgeLabel}</Text>
          </View>

          <Text style={[styles.heroAmount, { color: badgeColor }]}>
            {amountSign}{formatCurrency(transaction.amount)}
          </Text>

          {transaction.description && transaction.description.trim() ? (
            <Text style={[styles.heroDescription, { color: colors.gray[700] }]}>
              {transaction.description.trim()}
            </Text>
          ) : null}
        </View>

        {/* Detailed Breakdown Card */}
        <View style={[styles.detailsCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
          {/* Category */}
          <View style={styles.detailItem}>
            <View style={[styles.detailIconBox, { backgroundColor: '#F3F4F6' }]}>
              <Tag size={18} color={colors.gray[700]} />
            </View>
            <View style={styles.detailTextContainer}>
              <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Category</Text>
              <Text style={[styles.detailValue, { color: colors.gray[900] }]}>
                {transaction.category || 'Uncategorized'}
              </Text>
            </View>
          </View>

          {/* Subcategory (if exists) */}
          {transaction.subcategory && transaction.subcategory.trim() ? (
            <>
              <View style={[styles.divider, { backgroundColor: colors.gray[100] }]} />
              <View style={styles.detailItem}>
                <View style={[styles.detailIconBox, { backgroundColor: '#F3F4F6' }]}>
                  <Layers size={18} color={colors.gray[700]} />
                </View>
                <View style={styles.detailTextContainer}>
                  <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Subcategory</Text>
                  <Text style={[styles.detailValue, { color: colors.gray[900] }]}>
                    {transaction.subcategory.trim()}
                  </Text>
                </View>
              </View>
            </>
          ) : null}

          {/* Account */}
          <View style={[styles.divider, { backgroundColor: colors.gray[100] }]} />
          <View style={styles.detailItem}>
            <View style={[styles.detailIconBox, { backgroundColor: '#EFF6FF' }]}>
              <Wallet size={18} color={colors.primary[600]} />
            </View>
            <View style={styles.detailTextContainer}>
              <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Account</Text>
              <Text style={[styles.detailValue, { color: colors.gray[900] }]}>
                {matchedAccount ? matchedAccount.name : 'Primary Account'}
              </Text>
            </View>
          </View>

          {/* Date */}
          <View style={[styles.divider, { backgroundColor: colors.gray[100] }]} />
          <View style={styles.detailItem}>
            <View style={[styles.detailIconBox, { backgroundColor: '#F3F4F6' }]}>
              <Calendar size={18} color={colors.gray[700]} />
            </View>
            <View style={styles.detailTextContainer}>
              <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Date</Text>
              <Text style={[styles.detailValue, { color: colors.gray[900] }]}>
                {formattedDate}
              </Text>
            </View>
          </View>

          {/* Time */}
          <View style={[styles.divider, { backgroundColor: colors.gray[100] }]} />
          <View style={styles.detailItem}>
            <View style={[styles.detailIconBox, { backgroundColor: '#F3F4F6' }]}>
              <Clock size={18} color={colors.gray[700]} />
            </View>
            <View style={styles.detailTextContainer}>
              <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Time</Text>
              <Text style={[styles.detailValue, { color: colors.gray[900] }]}>
                {formattedTime}
              </Text>
            </View>
          </View>

          {/* Note / Description */}
          {transaction.description && transaction.description.trim() ? (
            <>
              <View style={[styles.divider, { backgroundColor: colors.gray[100] }]} />
              <View style={styles.detailItem}>
                <View style={[styles.detailIconBox, { backgroundColor: '#F3F4F6' }]}>
                  <FileText size={18} color={colors.gray[700]} />
                </View>
                <View style={styles.detailTextContainer}>
                  <Text style={[styles.detailLabel, { color: colors.gray[500] }]}>Note</Text>
                  <Text style={[styles.detailValue, { color: colors.gray[900] }]}>
                    {transaction.description.trim()}
                  </Text>
                </View>
              </View>
            </>
          ) : null}
        </View>

        {/* Action Buttons */}
        <View style={styles.actionSection}>
          <TouchableOpacity
            style={[styles.primaryButton, { backgroundColor: colors.primary[600], borderRadius: radius.lg }]}
            activeOpacity={0.8}
            onPress={() => router.push({ pathname: '/edit-transaction', params: { id: transaction.id } })}
          >
            <Edit3 size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.primaryButtonText}>Edit Transaction</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.deleteButton, { borderRadius: radius.lg }]}
            activeOpacity={0.8}
            onPress={() => setConfirmDelete(true)}
          >
            <Trash2 size={18} color={colors.danger[600]} style={{ marginRight: 8 }} />
            <Text style={[styles.deleteButtonText, { color: colors.danger[600] }]}>Delete Transaction</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Delete Confirmation Sheet */}
      {confirmDelete && (
        <ConfirmActionSheet
          visible={confirmDelete}
          title="Delete Transaction?"
          description="Are you sure you want to delete this transaction? Your account balance will be adjusted accordingly."
          confirmLabel="Delete"
          actionType="delete"
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    ...Layout.shadows.sm,
  },
  headerTitle: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },
  emptyText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  heroCard: {
    alignItems: 'center',
    paddingVertical: 28,
    paddingHorizontal: 20,
    marginBottom: 16,
    ...Layout.shadows.sm,
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginBottom: 12,
  },
  typeBadgeText: {
    fontSize: 12,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.5,
  },
  heroAmount: {
    fontSize: 36,
    fontFamily: Typography.family.bold,
    marginBottom: 6,
  },
  heroDescription: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.medium,
    textAlign: 'center',
    marginTop: 4,
  },
  detailsCard: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 20,
    ...Layout.shadows.sm,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  detailIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  detailTextContainer: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 12,
    fontFamily: Typography.family.medium,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 15,
    fontFamily: Typography.family.bold,
  },
  divider: {
    height: 1,
    width: '100%',
  },
  actionSection: {
    gap: 12,
    marginTop: 4,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    ...Layout.shadows.sm,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: Typography.family.bold,
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    backgroundColor: '#FEE2E2',
  },
  deleteButtonText: {
    fontSize: 15,
    fontFamily: Typography.family.bold,
  },
});
