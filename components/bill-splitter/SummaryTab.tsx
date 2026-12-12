import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Share2, FileText, TrendingUp, Users, Receipt } from 'lucide-react-native';
import { BillGroup, BillGroupMember, BillExpenseDetails } from '../../services/billSplitter';
import { BalancePaise, formatPaise, EXPENSE_CATEGORIES, toPaise } from '../../services/billSplitterEngine';
import { Colors, Layout, Typography } from '../../constants/Theme';

interface SummaryTabProps {
  group: BillGroup;
  members: BillGroupMember[];
  expenses: BillExpenseDetails[];
  balances: BalancePaise[];
  onShareWhatsApp: () => void;
  onExportPdf?: () => void;
}

/**
 * SummaryTab
 * Displays high-level analytics: total spend, per-person average,
 * paid vs fair share comparative progress bars, category breakdown bars,
 * and direct WhatsApp / PDF sharing buttons.
 */
export const SummaryTab: React.FC<SummaryTabProps> = ({
  group,
  members,
  expenses,
  balances,
  onShareWhatsApp,
  onExportPdf,
}) => {
  // Total spend in paise
  const totalSpentPaise = useMemo(() => {
    return expenses.reduce((sum, e) => sum + toPaise(e.amount), 0);
  }, [expenses]);

  const avgPerPersonPaise = useMemo(() => {
    if (members.length === 0) return 0;
    return Math.round(totalSpentPaise / members.length);
  }, [totalSpentPaise, members.length]);

  // Max paid by any single member for normalizing progress bar
  const maxPaidPaise = useMemo(() => {
    let max = 0;
    balances.forEach(b => {
      if (b.paidPaise > max) max = b.paidPaise;
    });
    return max > 0 ? max : 1;
  }, [balances]);

  // Category breakdown
  const categoryStats = useMemo(() => {
    const stats: Record<string, number> = {};
    expenses.forEach(e => {
      const cat = e.category || 'other';
      stats[cat] = (stats[cat] || 0) + toPaise(e.amount);
    });

    return EXPENSE_CATEGORIES.map(cat => ({
      ...cat,
      amountPaise: stats[cat.id] || 0,
      percentage: totalSpentPaise > 0 ? ((stats[cat.id] || 0) / totalSpentPaise) * 100 : 0,
    }))
      .filter(c => c.amountPaise > 0)
      .sort((a, b) => b.amountPaise - a.amountPaise);
  }, [expenses, totalSpentPaise]);

  return (
    <View style={styles.container}>
      {/* 1. Hero Summary Card */}
      <View style={styles.heroCard}>
        <Text style={styles.heroEmoji}>{group.emoji || '🧾'}</Text>
        <Text style={styles.heroGroupName}>{group.name}</Text>
        <Text style={styles.heroTotal}>{formatPaise(totalSpentPaise)}</Text>
        <Text style={styles.heroSubLabel}>Total Group Spend</Text>

        <View style={styles.heroDivider} />

        <View style={styles.heroStatsRow}>
          <View style={styles.heroStatItem}>
            <View style={styles.heroStatIcon}>
              <Receipt size={14} color={Colors.primary[600]} />
            </View>
            <Text style={styles.heroStatValue}>{expenses.length}</Text>
            <Text style={styles.heroStatLabel}>Expenses</Text>
          </View>

          <View style={styles.heroStatItem}>
            <View style={styles.heroStatIcon}>
              <Users size={14} color={Colors.primary[600]} />
            </View>
            <Text style={styles.heroStatValue}>{members.length}</Text>
            <Text style={styles.heroStatLabel}>Members</Text>
          </View>

          <View style={styles.heroStatItem}>
            <View style={styles.heroStatIcon}>
              <TrendingUp size={14} color={Colors.primary[600]} />
            </View>
            <Text style={styles.heroStatValue}>{formatPaise(avgPerPersonPaise)}</Text>
            <Text style={styles.heroStatLabel}>Avg / Person</Text>
          </View>
        </View>
      </View>

      {/* 2. Paid vs Fair Share Comparative Section */}
      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>Paid vs Fair Share</Text>
        <Text style={styles.sectionSubtitle}>Compare who paid vs who consumed</Text>

        <View style={styles.memberBarsList}>
          {balances.map(b => {
            const paidPct = Math.min(100, Math.round((b.paidPaise / maxPaidPaise) * 100));
            const isCreditor = b.netPaise > 50;
            const isDebtor = b.netPaise < -50;

            return (
              <View key={`prog-${b.memberId}`} style={styles.memberBarItem}>
                <View style={styles.memberBarHeader}>
                  <Text style={styles.memberBarName}>{b.memberName}</Text>
                  <Text style={styles.memberBarAmounts}>
                    Paid <Text style={{ fontWeight: '700' }}>{formatPaise(b.paidPaise)}</Text> • Share {formatPaise(b.sharePaise)}
                  </Text>
                </View>

                {/* Progress track */}
                <View style={styles.progressBarTrack}>
                  <View
                    style={[
                      styles.progressBarFill,
                      {
                        width: `${paidPct}%`,
                        backgroundColor: isCreditor ? Colors.success[500] : isDebtor ? Colors.danger[400] : Colors.primary[400],
                      },
                    ]}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* 3. Category Breakdown Section */}
      {categoryStats.length > 0 && (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Spending by Category</Text>
          <Text style={styles.sectionSubtitle}>Where money was spent</Text>

          <View style={styles.categoryList}>
            {categoryStats.map(cat => (
              <View key={`cat-${cat.id}`} style={styles.categoryRow}>
                <View style={styles.categoryInfo}>
                  <Text style={styles.categoryEmoji}>{cat.emoji}</Text>
                  <Text style={styles.categoryName}>{cat.label}</Text>
                  <Text style={styles.categoryAmount}>{formatPaise(cat.amountPaise)}</Text>
                  <Text style={styles.categoryPct}>{cat.percentage.toFixed(0)}%</Text>
                </View>

                <View style={styles.catBarTrack}>
                  <View
                    style={[
                      styles.catBarFill,
                      { width: `${Math.max(5, Math.min(100, cat.percentage))}%` },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* 4. Action Buttons (WhatsApp Share & PDF) */}
      <View style={styles.actionsContainer}>
        <TouchableOpacity
          style={styles.whatsAppBtn}
          onPress={onShareWhatsApp}
          activeOpacity={0.8}
        >
          <Share2 size={18} color="white" />
          <Text style={styles.whatsAppBtnText}>Share on WhatsApp</Text>
        </TouchableOpacity>

        {onExportPdf && (
          <TouchableOpacity
            style={styles.pdfBtn}
            onPress={onExportPdf}
            activeOpacity={0.8}
          >
            <FileText size={18} color={Colors.primary[700]} />
            <Text style={styles.pdfBtnText}>Export PDF Report</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: Layout.spacing.sm,
    gap: Layout.spacing.md,
  },
  heroCard: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.xl,
    padding: Layout.spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.gray[200],
    ...Layout.shadows.sm,
  },
  heroEmoji: {
    fontSize: 40,
    marginBottom: Layout.spacing.xs,
  },
  heroGroupName: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: Colors.gray[700],
    marginBottom: 4,
  },
  heroTotal: {
    fontSize: Typography.size.xxxl,
    fontWeight: '800',
    color: Colors.gray[900],
  },
  heroSubLabel: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  heroDivider: {
    width: '100%',
    height: 1,
    backgroundColor: Colors.gray[100],
    marginVertical: Layout.spacing.md,
  },
  heroStatsRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
  },
  heroStatItem: {
    alignItems: 'center',
  },
  heroStatIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.primary[50],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  heroStatValue: {
    fontSize: Typography.size.sm,
    fontWeight: '800',
    color: Colors.gray[900],
  },
  heroStatLabel: {
    fontSize: 10,
    color: Colors.gray[500],
    marginTop: 1,
  },
  sectionCard: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.xl,
    padding: Layout.spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    ...Layout.shadows.sm,
  },
  sectionTitle: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: Colors.gray[900],
  },
  sectionSubtitle: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
    marginBottom: Layout.spacing.md,
  },
  memberBarsList: {
    gap: Layout.spacing.md,
  },
  memberBarItem: {
    gap: 6,
  },
  memberBarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  memberBarName: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.gray[900],
  },
  memberBarAmounts: {
    fontSize: 11,
    color: Colors.gray[500],
  },
  progressBarTrack: {
    height: 8,
    backgroundColor: Colors.gray[100],
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  categoryList: {
    gap: Layout.spacing.sm,
  },
  categoryRow: {
    gap: 4,
  },
  categoryInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryEmoji: {
    fontSize: 16,
    marginRight: 6,
  },
  categoryName: {
    flex: 1,
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.gray[800],
  },
  categoryAmount: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.gray[900],
    marginRight: 6,
  },
  categoryPct: {
    fontSize: 11,
    color: Colors.gray[400],
    width: 32,
    textAlign: 'right',
  },
  catBarTrack: {
    height: 6,
    backgroundColor: Colors.gray[100],
    borderRadius: 3,
    overflow: 'hidden',
  },
  catBarFill: {
    height: '100%',
    backgroundColor: Colors.primary[500],
    borderRadius: 3,
  },
  actionsContainer: {
    gap: Layout.spacing.sm,
    marginTop: Layout.spacing.xs,
  },
  whatsAppBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#25D366', // WhatsApp green
    paddingVertical: 14,
    borderRadius: Layout.radius.lg,
    gap: 8,
    ...Layout.shadows.sm,
  },
  whatsAppBtnText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: 'white',
  },
  pdfBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary[50],
    borderWidth: 1,
    borderColor: Colors.primary[200],
    paddingVertical: 14,
    borderRadius: Layout.radius.lg,
    gap: 8,
  },
  pdfBtnText: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.primary[700],
  },
});
