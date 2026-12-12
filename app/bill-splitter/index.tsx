import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { ScrollView, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useRouter, useFocusEffect } from 'expo-router';
import { ArrowLeft, Plus, ArrowDownLeft, ArrowUpRight } from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Colors, Layout, Typography } from '../../constants/Theme';
import {
  getGroups,
  getGroupMembers,
  getGroupExpenses,
  deleteGroup,
  calculateBalancesPaise,
  BillGroup,
} from '../../services/billSplitter';
import { formatPaise } from '../../services/billSplitterEngine';
import { BillGroupCard } from '../../components/BillGroupCard';
import { SwipeableRow } from '../../components/SwipeableRow';
import { ConfirmActionSheet } from '../../components/ConfirmActionSheet';

const MY_MEMBER_KEY = (groupId: number) => `bill_splitter_me_${groupId}`;

export default function BillSplitterScreen() {
  const router = useRouter();
  const [groups, setGroups] = useState<any[]>([]);
  const [totalGetPaise, setTotalGetPaise] = useState(0);
  const [totalOwePaise, setTotalOwePaise] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmSheet, setConfirmSheet] = useState<{
    title: string;
    description: string;
    onConfirm: () => void;
  } | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const data = await getGroups();

      let aggregateGet = 0;
      let aggregateOwe = 0;

      const enriched = await Promise.all(
        data.map(async g => {
          const [members, expenses, balances] = await Promise.all([
            getGroupMembers(g.id),
            getGroupExpenses(g.id),
            calculateBalancesPaise(g.id),
          ]);

          const total = expenses.reduce((sum: number, exp: any) => sum + (exp.amount || 0), 0);

          // Find "me" in this group
          const storedMeId = await AsyncStorage.getItem(MY_MEMBER_KEY(g.id));
          const myId = storedMeId ? parseInt(storedMeId, 10) : members[0]?.id;
          const myBalance = balances.find(b => b.memberId === myId);
          const myNetPaise = myBalance ? myBalance.netPaise : 0;

          if (myNetPaise > 50) {
            aggregateGet += myNetPaise;
          } else if (myNetPaise < -50) {
            aggregateOwe += Math.abs(myNetPaise);
          }

          return {
            ...g,
            member_count: members.length,
            expense_count: expenses.length,
            total_expenses: total,
            my_net_paise: myNetPaise,
          };
        })
      );

      setTotalGetPaise(aggregateGet);
      setTotalOwePaise(aggregateOwe);
      setGroups(enriched);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const handleDeleteGroup = (group: BillGroup) => {
    setConfirmSheet({
      title: 'Delete Group?',
      description: `Are you sure you want to delete "${group.name}"? All members and expenses will be permanently removed.`,
      onConfirm: async () => {
        setConfirmSheet(null);
        try {
          await deleteGroup(group.id);
          fetchData();
        } catch (_e) {
          Alert.alert('Error', 'Failed to delete group.');
        }
      },
    });
  };

  const netStandingPaise = totalGetPaise - totalOwePaise;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <ArrowLeft size={24} color={Colors.gray[900]} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Split Bills</Text>
          <View style={{ width: 24 }} />
        </View>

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
          {/* Hero Overall Balance Card */}
          <View style={styles.heroCard}>
            <Text style={styles.heroLabel}>Overall Balance</Text>
            <Text
              style={[
                styles.heroAmount,
                netStandingPaise > 50
                  ? styles.positiveText
                  : netStandingPaise < -50
                  ? styles.negativeText
                  : styles.neutralText,
              ]}
            >
              {netStandingPaise > 50
                ? `+${formatPaise(netStandingPaise)}`
                : netStandingPaise < -50
                ? `-${formatPaise(Math.abs(netStandingPaise))}`
                : '₹0'}
            </Text>
            <Text style={styles.heroStatusSub}>
              {netStandingPaise > 50
                ? 'in total you get back'
                : netStandingPaise < -50
                ? 'in total you owe'
                : 'all groups settled up'}
            </Text>

            <View style={styles.pillsRow}>
              <View style={[styles.pill, styles.pillGreen]}>
                <ArrowDownLeft size={16} color={Colors.success[700]} />
                <View>
                  <Text style={styles.pillLabel}>You get back</Text>
                  <Text style={[styles.pillVal, { color: Colors.success[700] }]}>
                    {formatPaise(totalGetPaise)}
                  </Text>
                </View>
              </View>

              <View style={[styles.pill, styles.pillRed]}>
                <ArrowUpRight size={16} color={Colors.danger[700]} />
                <View>
                  <Text style={styles.pillLabel}>You owe</Text>
                  <Text style={[styles.pillVal, { color: Colors.danger[700] }]}>
                    {formatPaise(totalOwePaise)}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Section Header */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Your Groups</Text>
            <Text style={styles.sectionCount}>({groups.length})</Text>
          </View>

          {/* List */}
          {loading ? (
            <ActivityIndicator
              size="large"
              color={Colors.primary[500]}
              style={{ marginTop: 40 }}
            />
          ) : groups.length > 0 ? (
            <View style={{ gap: Layout.spacing.xs }}>
              {groups.map((group: any) => (
                <SwipeableRow
                  key={group.id}
                  onDelete={() => handleDeleteGroup(group)}
                  onEdit={() => router.push(`/bill-splitter/manage-group?id=${group.id}`)}
                >
                  <BillGroupCard
                    group={group}
                    onPress={() => router.push(`/bill-splitter/group-details?id=${group.id}`)}
                  />
                </SwipeableRow>
              ))}
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>✈️</Text>
              <Text style={styles.emptyTitle}>No groups yet</Text>
              <Text style={styles.emptyText}>
                Create a group for trips, roommates, or dinner bills!
              </Text>
            </View>
          )}

          <View style={{ height: 100 }} />
        </ScrollView>

        {/* FAB */}
        <TouchableOpacity
          style={styles.fab}
          onPress={() => router.push('/bill-splitter/manage-group')}
          activeOpacity={0.8}
        >
          <Plus size={28} color="white" />
        </TouchableOpacity>

        {confirmSheet && (
          <ConfirmActionSheet
            visible={!!confirmSheet}
            title={confirmSheet.title}
            description={confirmSheet.description}
            confirmLabel="Delete Group"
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
  headerTitle: {
    fontSize: Typography.size.lg,
    fontWeight: '800',
    color: Colors.gray[900],
  },
  scrollContent: {
    padding: Layout.spacing.lg,
    paddingBottom: 100,
  },
  heroCard: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.xl,
    padding: Layout.spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.gray[200],
    marginBottom: Layout.spacing.lg,
    ...Layout.shadows.sm,
  },
  heroLabel: {
    fontSize: Typography.size.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    color: Colors.gray[500],
    fontWeight: '700',
    marginBottom: 4,
  },
  heroAmount: {
    fontSize: Typography.size.xxxl,
    fontWeight: '800',
    marginBottom: 2,
  },
  heroStatusSub: {
    fontSize: 11,
    color: Colors.gray[500],
    marginBottom: Layout.spacing.md,
  },
  positiveText: {
    color: Colors.success[600],
  },
  negativeText: {
    color: Colors.danger[600],
  },
  neutralText: {
    color: Colors.gray[700],
  },
  pillsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: Layout.spacing.sm,
  },
  pill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: Layout.spacing.sm,
    borderRadius: Layout.radius.lg,
    gap: 8,
  },
  pillGreen: {
    backgroundColor: Colors.success[50],
    borderWidth: 1,
    borderColor: Colors.success[100],
  },
  pillRed: {
    backgroundColor: Colors.danger[50],
    borderWidth: 1,
    borderColor: Colors.danger[100],
  },
  pillLabel: {
    fontSize: 10,
    color: Colors.gray[600],
    fontWeight: '600',
  },
  pillVal: {
    fontSize: Typography.size.sm,
    fontWeight: '800',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Layout.spacing.sm,
    gap: 6,
  },
  sectionTitle: {
    fontSize: Typography.size.md,
    fontWeight: '800',
    color: Colors.gray[900],
  },
  sectionCount: {
    fontSize: Typography.size.sm,
    color: Colors.gray[400],
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: Layout.spacing.sm,
  },
  emptyTitle: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: Colors.gray[900],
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
});
