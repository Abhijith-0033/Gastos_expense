import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { format } from 'date-fns';
import { BillExpenseDetails, BillGroupMember, MultiPayerEntry } from '../../services/billSplitter';
import { getCategoryById, formatPaise, toPaise } from '../../services/billSplitterEngine';
import { Colors, Layout, Typography } from '../../constants/Theme';

interface ExpenseListItemProps {
  expense: BillExpenseDetails;
  myMemberId: number | null;
  members: BillGroupMember[];
  onPress: () => void;
}

/**
 * ExpenseListItem
 * Displays expense card with category icon, payer info, total amount,
 * and personal perspective (you lent / you owe / not involved).
 */
export const ExpenseListItem: React.FC<ExpenseListItemProps> = ({
  expense,
  myMemberId,
  members,
  onPress,
}) => {
  const category = getCategoryById(expense.category || 'other');

  // Compute payer display name(s)
  const payerDisplay = useMemo(() => {
    if (expense.multi_payer) {
      try {
        const parsed: MultiPayerEntry[] = JSON.parse(expense.multi_payer);
        if (parsed.length > 1) {
          const payerNames = parsed
            .map(p => members.find(m => m.id === p.memberId)?.name || 'Someone')
            .filter(Boolean);
          if (payerNames.length === 2) {
            return `${payerNames[0]} & ${payerNames[1]} paid`;
          }
          return `${payerNames[0]} + ${payerNames.length - 1} others paid`;
        } else if (parsed.length === 1) {
          const name = members.find(m => m.id === parsed[0].memberId)?.name || 'Someone';
          return `${name} paid`;
        }
      } catch (_e) {}
    }
    return `${expense.paid_by_name || 'Someone'} paid`;
  }, [expense.multi_payer, expense.paid_by_name, members]);

  // Compute "You lent / You owe / Not involved" perspective
  const perspective = useMemo(() => {
    if (!myMemberId) return null;

    let myPaidPaise = 0;
    if (expense.multi_payer) {
      try {
        const parsed: MultiPayerEntry[] = JSON.parse(expense.multi_payer);
        const myEntry = parsed.find(p => p.memberId === myMemberId);
        if (myEntry) myPaidPaise = myEntry.amountPaise;
      } catch (_e) {
        if (expense.paid_by_member_id === myMemberId) {
          myPaidPaise = toPaise(expense.amount);
        }
      }
    } else if (expense.paid_by_member_id === myMemberId) {
      myPaidPaise = toPaise(expense.amount);
    }

    const mySplit = expense.splits?.find(s => s.member_id === myMemberId);
    const mySharePaise = mySplit ? toPaise(mySplit.amount) : 0;

    const diffPaise = myPaidPaise - mySharePaise;
    const wasInvolved = myPaidPaise > 0 || mySplit !== undefined;

    if (!wasInvolved) {
      return { label: 'not involved', color: Colors.gray[400], isNeutral: true };
    }

    if (diffPaise > 50) { // more than 50 paise
      return {
        label: `you lent ${formatPaise(diffPaise)}`,
        color: Colors.success[600],
        isPositive: true,
      };
    } else if (diffPaise < -50) {
      return {
        label: `you owe ${formatPaise(Math.abs(diffPaise))}`,
        color: Colors.danger[600],
        isNegative: true,
      };
    } else {
      return { label: 'no balance', color: Colors.gray[500], isNeutral: true };
    }
  }, [expense, myMemberId]);

  const dateText = format(new Date(expense.date), 'MMM d');

  return (
    <TouchableOpacity
      style={styles.card}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <View style={styles.iconContainer}>
        <Text style={styles.iconText}>{category.emoji}</Text>
      </View>

      <View style={styles.detailsContainer}>
        <Text style={styles.title} numberOfLines={1}>
          {expense.title}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {payerDisplay} • {dateText}
        </Text>
      </View>

      <View style={styles.amountContainer}>
        <Text style={styles.amountText}>
          ₹{expense.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
        </Text>
        {perspective && (
          <Text
            style={[styles.perspectiveText, { color: perspective.color }]}
            numberOfLines={1}
          >
            {perspective.label}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    paddingVertical: Layout.spacing.md,
    paddingHorizontal: Layout.spacing.md,
    borderRadius: Layout.radius.lg,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    marginBottom: Layout.spacing.sm,
    ...Layout.shadows.sm,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: Layout.radius.md,
    backgroundColor: Colors.gray[100],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Layout.spacing.md,
  },
  iconText: {
    fontSize: 22,
  },
  detailsContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: Colors.gray[900],
    marginBottom: 2,
  },
  subtitle: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
  },
  amountContainer: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    marginLeft: Layout.spacing.sm,
  },
  amountText: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: Colors.gray[900],
    marginBottom: 2,
  },
  perspectiveText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
