import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { PiggyBank, ArrowUpRight, TrendingUp, AlertTriangle } from 'lucide-react-native';
import { Colors, Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { formatCurrency } from '../utils/currency';
import { PressableScale } from './ui/PressableScale';

/**
 * SavingsRateGaugeProps
 */
interface SavingsRateGaugeProps {
  income: number;
  expense: number;
  onPress?: () => void;
}

/**
 * SavingsRateGauge
 * Executive circular gauge visualizing current month's savings efficiency
 * against financial benchmarks (50/30/20 rule).
 */
export const SavingsRateGauge: React.FC<SavingsRateGaugeProps> = ({
  income,
  expense,
  onPress,
}) => {
  const { colors, radius } = useTheme();

  const netSavings = income - expense;

  const { rate, clampedPercentage, colorTone, statusText, subText, badgeBg, badgeText } = useMemo(() => {
    if (income <= 0) {
      return {
        rate: 0,
        clampedPercentage: 0,
        colorTone: colors.gray[400],
        statusText: 'No Inflow',
        subText: 'Add income to calculate efficiency',
        badgeBg: colors.gray[100],
        badgeText: colors.gray[600],
      };
    }

    const calculatedRate = Math.round((netSavings / income) * 100);
    const clamped = Math.max(0, Math.min(100, calculatedRate));

    if (calculatedRate >= 30) {
      return {
        rate: calculatedRate,
        clampedPercentage: clamped,
        colorTone: colors.success[500],
        statusText: 'Excellent',
        subText: 'Exceeds the 20% wealth target',
        badgeBg: '#DCFCE7',
        badgeText: '#15803D',
      };
    }

    if (calculatedRate >= 20) {
      return {
        rate: calculatedRate,
        clampedPercentage: clamped,
        colorTone: colors.primary[500],
        statusText: 'Healthy',
        subText: 'Meets 50/30/20 savings rule',
        badgeBg: '#EFF6FF',
        badgeText: '#1D4ED8',
      };
    }

    if (calculatedRate >= 10) {
      return {
        rate: calculatedRate,
        clampedPercentage: clamped,
        colorTone: colors.warning[500],
        statusText: 'Moderate',
        subText: 'Consider trimming non-essentials',
        badgeBg: '#FEF3C7',
        badgeText: '#B45309',
      };
    }

    if (calculatedRate > 0) {
      return {
        rate: calculatedRate,
        clampedPercentage: clamped,
        colorTone: '#F97316',
        statusText: 'Tight',
        subText: 'High outflow relative to income',
        badgeBg: '#FFEDD5',
        badgeText: '#C2410C',
      };
    }

    return {
      rate: calculatedRate,
      clampedPercentage: 0,
      colorTone: colors.danger[500],
      statusText: 'Deficit',
      subText: 'Spending exceeds income this month',
      badgeBg: '#FEE2E2',
      badgeText: '#B91C1C',
    };
  }, [income, netSavings, colors]);

  // SVG Geometry constants
  const size = 104;
  const strokeWidth = 9;
  const radiusCircle = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radiusCircle;
  const strokeDashoffset = circumference - (circumference * clampedPercentage) / 100;

  return (
    <View style={styles.sectionContainer}>
      <View style={styles.sectionHeaderRow}>
        <View style={styles.titleRow}>
          <PiggyBank size={15} color={colors.primary[500]} />
          <Text style={[styles.sectionTitleCaps, { color: colors.gray[400] }]}>
            SAVINGS RATE EFFICIENCY
          </Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: badgeBg }]}>
          <Text style={[styles.statusBadgeText, { color: badgeText }]}>{statusText}</Text>
        </View>
      </View>

      <PressableScale
        style={[styles.card, { backgroundColor: colors.white, borderRadius: radius.xl }]}
        onPress={onPress}
        disabled={!onPress}
      >
        <View style={styles.bodyRow}>
          {/* Circular Progress Gauge */}
          <View style={styles.gaugeWrapper}>
            <Svg width={size} height={size}>
              <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
                {/* Background Ring */}
                <Circle
                  cx={size / 2}
                  cy={size / 2}
                  r={radiusCircle}
                  stroke={colors.gray[100]}
                  strokeWidth={strokeWidth}
                  fill="none"
                />
                {/* Active Progress Ring */}
                {clampedPercentage > 0 && (
                  <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radiusCircle}
                    stroke={colorTone}
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${circumference} ${circumference}`}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    fill="none"
                  />
                )}
              </G>
            </Svg>

            {/* Inner Center Label */}
            <View style={styles.centerTextContainer}>
              <Text style={[styles.centerRateText, { color: colors.gray[900] }]}>
                {rate > 0 ? `${rate}%` : `${rate}%`}
              </Text>
              <Text style={[styles.centerSubLabel, { color: colors.gray[400] }]}>
                RETAINED
              </Text>
            </View>
          </View>

          {/* Right Metrics & Guidance */}
          <View style={styles.metricsCol}>
            <View style={styles.metricItem}>
              <Text style={[styles.metricLabel, { color: colors.gray[400] }]}>Retained Wealth</Text>
              <Text
                style={[
                  styles.metricValue,
                  { color: netSavings >= 0 ? colors.success[600] : colors.danger[600] },
                ]}
                numberOfLines={1}
              >
                {netSavings >= 0 ? '+' : ''}{formatCurrency(netSavings)}
              </Text>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.gray[100] }]} />

            <View style={styles.flowRow}>
              <View style={styles.flowCol}>
                <Text style={[styles.flowSubLabel, { color: colors.gray[400] }]}>Target</Text>
                <Text style={[styles.flowSubVal, { color: colors.primary[600] }]}>20%</Text>
              </View>
              <View style={styles.flowCol}>
                <Text style={[styles.flowSubLabel, { color: colors.gray[400] }]}>Burn Rate</Text>
                <Text style={[styles.flowSubVal, { color: colors.gray[700] }]}>
                  {income > 0 ? `${Math.round((expense / income) * 100)}%` : '0%'}
                </Text>
              </View>
            </View>

            <Text style={[styles.guidanceText, { color: colors.gray[500] }]} numberOfLines={2}>
              {subText}
            </Text>
          </View>
        </View>
      </PressableScale>
    </View>
  );
};

const styles = StyleSheet.create({
  sectionContainer: {
    marginBottom: Layout.spacing.lg,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.sm,
    paddingHorizontal: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionTitleCaps: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Layout.radius.full,
  },
  statusBadgeText: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
  },
  card: {
    padding: 16,
    ...Layout.shadows.sm,
  },
  bodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  gaugeWrapper: {
    width: 104,
    height: 104,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  centerTextContainer: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerRateText: {
    fontSize: 20,
    fontFamily: Typography.family.bold,
    lineHeight: 24,
  },
  centerSubLabel: {
    fontSize: 9,
    fontFamily: Typography.family.medium,
    letterSpacing: 0.5,
    marginTop: -2,
  },
  metricsCol: {
    flex: 1,
    gap: 6,
  },
  metricItem: {
    gap: 2,
  },
  metricLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
  },
  metricValue: {
    fontSize: Typography.size.lg,
    fontFamily: Typography.family.bold,
    letterSpacing: -0.3,
  },
  divider: {
    height: 1,
    width: '100%',
  },
  flowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  flowCol: {
    gap: 1,
  },
  flowSubLabel: {
    fontSize: 10,
    fontFamily: Typography.family.regular,
  },
  flowSubVal: {
    fontSize: 12,
    fontFamily: Typography.family.bold,
  },
  guidanceText: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
    marginTop: 2,
  },
});
