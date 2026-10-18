import React, { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Layout, Typography } from '../constants/Theme';
import { Brain, ChevronRight } from 'lucide-react-native';
import { PressableScale } from '../components/ui/PressableScale';
import { useSatisfaction } from './useSatisfaction';
import SatisfactionModal from './SatisfactionModal';

export default function SatisfactionCard() {
  const { score, status, loading, metrics, insights, recompute } = useSatisfaction('month');
  const [modalVisible, setModalVisible] = useState(false);

  return (
    <>
      <PressableScale 
        style={styles.proHealthCard} 
        onPress={() => !loading && setModalVisible(true)}
      >
        <View style={styles.iconSquircle}>
          <Brain size={20} color={Colors.primary[600]} />
        </View>

        <View style={{ flex: 1, marginHorizontal: 12 }}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardCapsTitle}>FINANCIAL HEALTH INDEX</Text>
            {status && !loading && (
              <View style={[styles.statusBadge, { backgroundColor: `${status.color}18` }]}>
                <Text style={[styles.statusBadgeText, { color: status.color }]}>
                  {status.label}
                </Text>
              </View>
            )}
          </View>
          
          {loading ? (
            <View style={styles.skeletonContainer}>
              <View style={styles.skeleton} />
            </View>
          ) : (
            <View style={styles.scoreRow}>
              <Text style={styles.scoreValue}>
                {score !== null ? `${score}` : '--'}
              </Text>
              <Text style={styles.scoreMax}> / 100</Text>
              <Text style={styles.healthTagline}> · AI Treasury Rating</Text>
            </View>
          )}
        </View>

        <ChevronRight size={18} color={Colors.gray[300]} />
      </PressableScale>

      <SatisfactionModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        score={score}
        status={status}
        metrics={metrics}
        insights={insights}
        recompute={recompute}
      />
    </>
  );
}

const styles = StyleSheet.create({
  proHealthCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    padding: 16,
    borderRadius: Layout.radius.xl,
    borderWidth: 1,
    borderColor: Colors.gray[100],
    ...Layout.shadows.sm,
  },
  iconSquircle: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#EFF6FF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  cardCapsTitle: {
    fontSize: 10,
    fontFamily: Typography.family.bold,
    color: Colors.gray[400],
    letterSpacing: 0.8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Layout.radius.full,
  },
  statusBadgeText: {
    fontSize: 9,
    fontFamily: Typography.family.bold,
    textTransform: 'uppercase',
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  scoreValue: {
    fontFamily: Typography.family.bold,
    fontSize: Typography.size.xl,
    color: Colors.gray[900],
  },
  scoreMax: {
    fontFamily: Typography.family.bold,
    fontSize: Typography.size.xs,
    color: Colors.gray[400],
  },
  healthTagline: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    color: Colors.primary[600],
  },
  skeletonContainer: {
    height: 24,
    justifyContent: 'center',
  },
  skeleton: {
    height: 16,
    width: 60,
    backgroundColor: Colors.gray[200],
    borderRadius: 8,
  },
});
