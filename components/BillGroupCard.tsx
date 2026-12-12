import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Users, Receipt } from 'lucide-react-native';
import { Colors, Layout, Typography } from '../constants/Theme';
import { BillGroup } from '../services/billSplitter';
import { formatPaise } from '../services/billSplitterEngine';
import { format } from 'date-fns';

interface BillGroupCardProps {
  group: BillGroup & {
    member_count: number;
    expense_count: number;
    total_expenses: number;
    my_net_paise?: number;
  };
  onPress: () => void;
}

export const BillGroupCard: React.FC<BillGroupCardProps> = ({ group, onPress }) => {
  const hasNet = group.my_net_paise !== undefined;
  const isPositive = (group.my_net_paise || 0) > 50;
  const isNegative = (group.my_net_paise || 0) < -50;

  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.7}>
      <View style={styles.header}>
        <View style={styles.iconContainer}>
          <Text style={styles.emojiText}>{group.emoji || '🧾'}</Text>
        </View>

        <View style={styles.headerText}>
          <Text style={styles.title} numberOfLines={1}>
            {group.name}
          </Text>
          {group.description ? (
            <Text style={styles.description} numberOfLines={1}>
              {group.description}
            </Text>
          ) : null}
        </View>

        <View style={styles.dateContainer}>
          <Text style={styles.dateText}>
            {format(new Date(group.last_updated), 'MMM d')}
          </Text>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Users size={13} color={Colors.gray[500]} />
          <Text style={styles.statText}>{group.member_count} Members</Text>
        </View>

        <View style={styles.statItem}>
          <Receipt size={13} color={Colors.gray[500]} />
          <Text style={styles.statText}>{group.expense_count} Expenses</Text>
        </View>

        <View style={[styles.statItem, { flex: 1, justifyContent: 'flex-end' }]}>
          {hasNet && (isPositive || isNegative) ? (
            <View
              style={[
                styles.balancePill,
                isPositive ? styles.balancePillPositive : styles.balancePillNegative,
              ]}
            >
              <Text
                style={[
                  styles.balancePillText,
                  isPositive ? styles.balancePillTextPositive : styles.balancePillTextNegative,
                ]}
              >
                {isPositive
                  ? `you get ${formatPaise(group.my_net_paise || 0)}`
                  : `you owe ${formatPaise(Math.abs(group.my_net_paise || 0))}`}
              </Text>
            </View>
          ) : (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total: </Text>
              <Text style={styles.totalValue}>
                ₹{group.total_expenses.toLocaleString('en-IN')}
              </Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.md,
    marginBottom: Layout.spacing.sm,
    ...Layout.shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray[200],
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Layout.spacing.sm,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: Layout.radius.md,
    backgroundColor: Colors.primary[50],
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Layout.spacing.md,
  },
  emojiText: {
    fontSize: 22,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: Colors.gray[900],
    marginBottom: 2,
  },
  description: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
  },
  dateContainer: {
    backgroundColor: Colors.gray[50],
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Layout.radius.sm,
  },
  dateText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.gray[600],
  },
  divider: {
    height: 1,
    backgroundColor: Colors.gray[100],
    marginBottom: Layout.spacing.sm,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 12,
    gap: 4,
  },
  statText: {
    fontSize: 11,
    color: Colors.gray[500],
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 11,
    color: Colors.gray[400],
  },
  totalValue: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.gray[900],
  },
  balancePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Layout.radius.full,
  },
  balancePillPositive: {
    backgroundColor: Colors.success[50],
  },
  balancePillNegative: {
    backgroundColor: Colors.danger[50],
  },
  balancePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  balancePillTextPositive: {
    color: Colors.success[700],
  },
  balancePillTextNegative: {
    color: Colors.danger[700],
  },
});
