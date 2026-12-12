import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Modal, Linking, Alert } from 'react-native';
import { ArrowRight, CheckCircle2, QrCode, Banknote, Trash2, X } from 'lucide-react-native';
import { BalancePaise, SettlementPaise, formatPaise } from '../../services/billSplitterEngine';
import { BillGroupMember, SettlementPayment } from '../../services/billSplitter';
import { Colors, Layout, Typography } from '../../constants/Theme';

interface BalancesTabProps {
  settlements: SettlementPaise[];
  balances: BalancePaise[];
  members: BillGroupMember[];
  myMemberId: number | null;
  settledPayments?: SettlementPayment[];
  onSettle: (settlement: SettlementPaise, method: 'cash' | 'upi') => void;
  onDeletePayment?: (paymentId: number) => void;
}

/**
 * BalancesTab
 * Displays who owes whom (debt simplification), member net balance overview,
 * and settlement history with UPI payment launch option.
 */
export const BalancesTab: React.FC<BalancesTabProps> = ({
  settlements,
  balances,
  members,
  myMemberId,
  settledPayments = [],
  onSettle,
  onDeletePayment,
}) => {
  const [selectedSettlement, setSelectedSettlement] = useState<SettlementPaise | null>(null);

  const getMemberUpi = (memberId: number): string | undefined => {
    return members.find(m => m.id === memberId)?.upi_id;
  };

  const handleOpenUpiApp = async (settlement: SettlementPaise) => {
    const upiId = getMemberUpi(settlement.toId);
    if (!upiId) {
      Alert.alert(
        'No UPI ID Saved',
        `${settlement.toName} hasn't provided a UPI ID. You can record this settlement as UPI or Cash manually.`
      );
      return;
    }

    const amountRupees = (settlement.amountPaise / 100).toFixed(2);
    const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(settlement.toName)}&am=${amountRupees}&cu=INR&tn=${encodeURIComponent('Bill Settlement')}`;

    try {
      const supported = await Linking.canOpenURL(upiUrl);
      if (supported) {
        await Linking.openURL(upiUrl);
      } else {
        Alert.alert('UPI App Not Found', `UPI link: ${upiId}. Recording payment in app.`);
      }
    } catch (_e) {
      Alert.alert('Notice', `Please pay via your UPI app to ${upiId}.`);
    }
  };

  return (
    <View style={styles.container}>
      {/* 1. Who Owes Whom (Settlement Plan) */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Who Owes Whom</Text>
        <Text style={styles.sectionSubtitle}>Simplified minimal transactions</Text>
      </View>

      {settlements.length > 0 ? (
        <View style={styles.settlementsList}>
          {settlements.map((s, index) => {
            const creditorUpi = getMemberUpi(s.toId);
            const isMeDebtor = myMemberId === s.fromId;
            const isMeCreditor = myMemberId === s.toId;

            return (
              <View key={`settlement-${s.fromId}-${s.toId}-${index}`} style={styles.settlementCard}>
                <View style={styles.settlementRow}>
                  {/* From Member */}
                  <View style={styles.memberCol}>
                    <View style={[styles.avatar, styles.debtorAvatar]}>
                      <Text style={styles.avatarText}>{s.fromName.charAt(0).toUpperCase()}</Text>
                    </View>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {s.fromName} {isMeDebtor ? '(You)' : ''}
                    </Text>
                  </View>

                  {/* Arrow & Amount */}
                  <View style={styles.transferCol}>
                    <Text style={styles.settlementAmount}>{formatPaise(s.amountPaise)}</Text>
                    <View style={styles.arrowRow}>
                      <View style={styles.arrowLine} />
                      <ArrowRight size={16} color={Colors.primary[600]} />
                    </View>
                  </View>

                  {/* To Member */}
                  <View style={styles.memberCol}>
                    <View style={[styles.avatar, styles.creditorAvatar]}>
                      <Text style={styles.avatarText}>{s.toName.charAt(0).toUpperCase()}</Text>
                    </View>
                    <Text style={styles.memberName} numberOfLines={1}>
                      {s.toName} {isMeCreditor ? '(You)' : ''}
                    </Text>
                    {creditorUpi ? (
                      <Text style={styles.upiChip} numberOfLines={1}>
                        UPI: {creditorUpi}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {/* Settle Action Button */}
                <TouchableOpacity
                  style={styles.settleBtn}
                  onPress={() => setSelectedSettlement(s)}
                  activeOpacity={0.8}
                >
                  <CheckCircle2 size={16} color={Colors.primary[600]} />
                  <Text style={styles.settleBtnText}>Settle Up</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      ) : (
        <View style={styles.settledBanner}>
          <CheckCircle2 size={24} color={Colors.success[600]} />
          <Text style={styles.settledBannerText}>All debts are settled! No one owes anything.</Text>
        </View>
      )}

      {/* 2. Individual Net Balances */}
      <View style={[styles.sectionHeader, { marginTop: Layout.spacing.lg }]}>
        <Text style={styles.sectionTitle}>Net Balances</Text>
        <Text style={styles.sectionSubtitle}>Overall standing in this group</Text>
      </View>

      <View style={styles.balancesList}>
        {balances.map(b => {
          const isPositive = b.netPaise > 50;
          const isNegative = b.netPaise < -50;
          const isMe = b.memberId === myMemberId;
          const upi = getMemberUpi(b.memberId);

          return (
            <View key={`balance-${b.memberId}`} style={styles.balanceRow}>
              <View style={[styles.avatar, isPositive ? styles.creditorAvatar : isNegative ? styles.debtorAvatar : styles.neutralAvatar]}>
                <Text style={styles.avatarText}>{b.memberName.charAt(0).toUpperCase()}</Text>
              </View>

              <View style={styles.balanceInfo}>
                <View style={styles.nameRow}>
                  <Text style={styles.balanceName}>{b.memberName}</Text>
                  {isMe && <View style={styles.youBadge}><Text style={styles.youBadgeText}>YOU</Text></View>}
                </View>
                <Text style={styles.balanceBreakdown}>
                  Paid: {formatPaise(b.paidPaise)} • Share: {formatPaise(b.sharePaise)}
                  {upi ? ` • UPI: ${upi}` : ''}
                </Text>
              </View>

              <View style={styles.netAmountContainer}>
                <Text
                  style={[
                    styles.netAmountText,
                    isPositive && styles.positiveText,
                    isNegative && styles.negativeText,
                    !isPositive && !isNegative && styles.neutralText,
                  ]}
                >
                  {isPositive ? `+${formatPaise(b.netPaise)}` : isNegative ? `-${formatPaise(Math.abs(b.netPaise))}` : '₹0'}
                </Text>
                <Text style={styles.netStatusText}>
                  {isPositive ? 'gets back' : isNegative ? 'owes' : 'settled'}
                </Text>
              </View>
            </View>
          );
        })}
      </View>

      {/* 3. Settled Payments History */}
      {settledPayments.length > 0 && (
        <>
          <View style={[styles.sectionHeader, { marginTop: Layout.spacing.lg }]}>
            <Text style={styles.sectionTitle}>Settlement History</Text>
            <Text style={styles.sectionSubtitle}>Past recorded settlements</Text>
          </View>

          <View style={styles.historyList}>
            {settledPayments.map(p => (
              <View key={`payment-${p.id}`} style={styles.historyCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyTitle}>
                    {p.from_member_name || 'Member'} paid {p.to_member_name || 'Member'}
                  </Text>
                  <Text style={styles.historyMeta}>
                    {formatPaise(p.amount_paise)} • via {p.method.toUpperCase()} • {new Date(p.date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                  </Text>
                </View>
                {onDeletePayment && (
                  <TouchableOpacity
                    style={styles.deletePaymentBtn}
                    onPress={() => onDeletePayment(p.id)}
                  >
                    <Trash2 size={16} color={Colors.gray[400]} />
                  </TouchableOpacity>
                )}
              </View>
            ))}
          </View>
        </>
      )}

      {/* Settle Action Modal */}
      {selectedSettlement && (
        <Modal
          visible={!!selectedSettlement}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedSettlement(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Record Settlement</Text>
                <TouchableOpacity onPress={() => setSelectedSettlement(null)}>
                  <X size={20} color={Colors.gray[500]} />
                </TouchableOpacity>
              </View>

              <Text style={styles.modalDescription}>
                Confirm that <Text style={{ fontWeight: '700' }}>{selectedSettlement.fromName}</Text> paid{' '}
                <Text style={{ fontWeight: '700' }}>{selectedSettlement.toName}</Text>{' '}
                <Text style={{ fontWeight: '700', color: Colors.primary[600] }}>
                  {formatPaise(selectedSettlement.amountPaise)}
                </Text>
              </Text>

              {getMemberUpi(selectedSettlement.toId) && (
                <TouchableOpacity
                  style={styles.upiPayActionBtn}
                  onPress={() => handleOpenUpiApp(selectedSettlement)}
                  activeOpacity={0.8}
                >
                  <QrCode size={18} color={Colors.primary[600]} />
                  <Text style={styles.upiPayActionText}>
                    Open UPI App to pay {selectedSettlement.toName}
                  </Text>
                </TouchableOpacity>
              )}

              <View style={styles.methodButtonsRow}>
                <TouchableOpacity
                  style={[styles.methodBtn, styles.cashBtn]}
                  onPress={() => {
                    onSettle(selectedSettlement, 'cash');
                    setSelectedSettlement(null);
                  }}
                >
                  <Banknote size={18} color={Colors.gray[800]} />
                  <Text style={styles.methodBtnText}>Paid in Cash</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.methodBtn, styles.upiBtn]}
                  onPress={() => {
                    onSettle(selectedSettlement, 'upi');
                    setSelectedSettlement(null);
                  }}
                >
                  <QrCode size={18} color="white" />
                  <Text style={[styles.methodBtnText, { color: 'white' }]}>Paid via UPI</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingVertical: Layout.spacing.sm,
  },
  sectionHeader: {
    marginBottom: Layout.spacing.sm,
  },
  sectionTitle: {
    fontSize: Typography.size.md,
    fontWeight: '700',
    color: Colors.gray[900],
  },
  sectionSubtitle: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
    marginTop: 2,
  },
  settlementsList: {
    gap: Layout.spacing.sm,
  },
  settlementCard: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    padding: Layout.spacing.md,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    ...Layout.shadows.sm,
  },
  settlementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Layout.spacing.sm,
  },
  memberCol: {
    flex: 1,
    alignItems: 'center',
  },
  transferCol: {
    alignItems: 'center',
    paddingHorizontal: Layout.spacing.sm,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  debtorAvatar: {
    backgroundColor: Colors.danger[50],
  },
  creditorAvatar: {
    backgroundColor: Colors.success[50],
  },
  neutralAvatar: {
    backgroundColor: Colors.gray[100],
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.gray[800],
  },
  memberName: {
    fontSize: Typography.size.xs,
    fontWeight: '600',
    color: Colors.gray[900],
    textAlign: 'center',
  },
  upiChip: {
    fontSize: 10,
    color: Colors.primary[600],
    marginTop: 2,
    maxWidth: 90,
  },
  settlementAmount: {
    fontSize: Typography.size.md,
    fontWeight: '800',
    color: Colors.gray[900],
    marginBottom: 4,
  },
  arrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  arrowLine: {
    width: 24,
    height: 2,
    backgroundColor: Colors.primary[200],
    marginRight: -2,
  },
  settleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: Layout.radius.md,
    backgroundColor: Colors.primary[50],
    borderWidth: 1,
    borderColor: Colors.primary[200],
    gap: 6,
  },
  settleBtnText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.primary[700],
  },
  settledBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.success[50],
    padding: Layout.spacing.md,
    borderRadius: Layout.radius.lg,
    borderWidth: 1,
    borderColor: Colors.success[200],
    gap: Layout.spacing.sm,
  },
  settledBannerText: {
    flex: 1,
    fontSize: Typography.size.sm,
    fontWeight: '600',
    color: Colors.success[700],
  },
  balancesList: {
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.lg,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    overflow: 'hidden',
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Layout.spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[100],
  },
  balanceInfo: {
    flex: 1,
    marginLeft: Layout.spacing.sm,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  balanceName: {
    fontSize: Typography.size.sm,
    fontWeight: '700',
    color: Colors.gray[900],
  },
  youBadge: {
    backgroundColor: Colors.primary[100],
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  youBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    color: Colors.primary[700],
  },
  balanceBreakdown: {
    fontSize: Typography.size.xs,
    color: Colors.gray[500],
    marginTop: 2,
  },
  netAmountContainer: {
    alignItems: 'flex-end',
  },
  netAmountText: {
    fontSize: Typography.size.sm,
    fontWeight: '800',
  },
  positiveText: {
    color: Colors.success[600],
  },
  negativeText: {
    color: Colors.danger[600],
  },
  neutralText: {
    color: Colors.gray[500],
  },
  netStatusText: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.gray[400],
    marginTop: 1,
  },
  historyList: {
    gap: Layout.spacing.xs,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    padding: Layout.spacing.md,
    borderRadius: Layout.radius.md,
    borderWidth: 1,
    borderColor: Colors.gray[200],
  },
  historyTitle: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.gray[900],
  },
  historyMeta: {
    fontSize: 11,
    color: Colors.gray[500],
    marginTop: 2,
  },
  deletePaymentBtn: {
    padding: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Layout.spacing.md,
  },
  modalContent: {
    width: '100%',
    backgroundColor: Colors.white,
    borderRadius: Layout.radius.xl,
    padding: Layout.spacing.lg,
    ...Layout.shadows.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.sm,
  },
  modalTitle: {
    fontSize: Typography.size.lg,
    fontWeight: '800',
    color: Colors.gray[900],
  },
  modalDescription: {
    fontSize: Typography.size.sm,
    color: Colors.gray[600],
    lineHeight: 20,
    marginBottom: Layout.spacing.md,
  },
  upiPayActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.primary[50],
    borderWidth: 1,
    borderColor: Colors.primary[200],
    paddingVertical: 12,
    borderRadius: Layout.radius.md,
    marginBottom: Layout.spacing.md,
    gap: 8,
  },
  upiPayActionText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.primary[700],
  },
  methodButtonsRow: {
    flexDirection: 'row',
    gap: Layout.spacing.sm,
  },
  methodBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: Layout.radius.md,
    gap: 8,
  },
  cashBtn: {
    backgroundColor: Colors.gray[100],
    borderWidth: 1,
    borderColor: Colors.gray[300],
  },
  upiBtn: {
    backgroundColor: Colors.primary[600],
  },
  methodBtnText: {
    fontSize: Typography.size.xs,
    fontWeight: '700',
    color: Colors.gray[800],
  },
});
