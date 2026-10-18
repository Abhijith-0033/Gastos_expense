import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Dimensions, ActivityIndicator } from 'react-native';
import { BarChart } from 'react-native-gifted-charts';
import { BarChart3, TrendingUp, Calendar, Zap } from 'lucide-react-native';
import { Colors, Layout, Typography } from '../constants/Theme';
import { useTheme } from '../context/ThemeContext';
import { formatCurrency } from '../utils/currency';
import { getWeekDailySpending, WeekDaySpending } from '../services/analysis';
import { useApp } from '../context/AppContext';
import { PressableScale } from './ui/PressableScale';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/**
 * WeeklySpendingChartProps
 */
interface WeeklySpendingChartProps {
  onPress?: () => void;
}

/**
 * WeeklySpendingChart
 * 7-day executive bar chart displaying daily expense volume for the current week (Mon-Sun).
 * Highlights today, indicates peak spend day, and computes daily averages.
 */
export const WeeklySpendingChart: React.FC<WeeklySpendingChartProps> = ({ onPress }) => {
  const { colors, radius } = useTheme();
  const { dataVersion } = useApp();

  const [days, setDays] = useState<WeekDaySpending[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDayIndex, setSelectedDayIndex] = useState<number | null>(null);

  const loadWeekData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getWeekDailySpending(new Date());
      setDays(data);
    } catch (e) {
      console.error('Failed to load weekly spending:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWeekData();
  }, [loadWeekData, dataVersion]);

  const { totalWeekSpend, dailyAverage, maxSpend } = useMemo(() => {
    const total = days.reduce((sum, d) => sum + d.amount, 0);
    const avg = Math.round(total / 7);
    const max = Math.max(...days.map(d => d.amount), 0);
    return { totalWeekSpend: total, dailyAverage: avg, maxSpend: max };
  }, [days]);

  // Chart data mapping
  const chartData = useMemo(() => {
    return days.map((day, idx) => {
      const isSelected = selectedDayIndex === idx;
      const isPeak = day.amount > 0 && day.amount === maxSpend;

      let barColor = colors.gray[200];
      if (day.isToday) {
        barColor = colors.primary[500];
      } else if (isPeak) {
        barColor = colors.danger[400];
      } else if (day.amount > 0) {
        barColor = colors.primary[200];
      }

      return {
        value: day.amount,
        label: day.dayLabel,
        frontColor: isSelected ? colors.primary[600] : barColor,
        onPress: () => {
          setSelectedDayIndex(prev => (prev === idx ? null : idx));
        },
      };
    });
  }, [days, selectedDayIndex, maxSpend, colors]);

  const selectedDay = selectedDayIndex !== null ? days[selectedDayIndex] : null;

  // Responsive chart width
  const chartCardWidth = SCREEN_WIDTH - 64;

  return (
    <View style={styles.sectionContainer}>
      {/* Section Header */}
      <View style={styles.sectionHeaderRow}>
        <View style={styles.titleRow}>
          <BarChart3 size={15} color={colors.primary[500]} />
          <Text style={[styles.sectionTitleCaps, { color: colors.gray[400] }]}>
            WEEKLY SPENDING VELOCITY
          </Text>
        </View>
        <View style={[styles.avgBadge, { backgroundColor: colors.gray[100] }]}>
          <Text style={[styles.avgBadgeText, { color: colors.gray[600] }]}>
            Avg: {formatCurrency(dailyAverage)}/day
          </Text>
        </View>
      </View>

      <PressableScale
        style={[styles.card, { backgroundColor: colors.white, borderRadius: radius.xl }]}
        onPress={onPress}
        disabled={!onPress}
      >
        {/* Top Summary Banner */}
        <View style={styles.summaryRow}>
          <View>
            <Text style={[styles.summaryLabel, { color: colors.gray[400] }]}>
              {selectedDay ? `${selectedDay.dayLabel} (${selectedDay.dateStr})` : 'Current Week Total'}
            </Text>
            <Text style={[styles.summaryAmount, { color: colors.gray[900] }]} numberOfLines={1}>
              {formatCurrency(selectedDay ? selectedDay.amount : totalWeekSpend)}
            </Text>
          </View>

          <View style={styles.legendPills}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: colors.primary[500] }]} />
              <Text style={[styles.legendText, { color: colors.gray[500] }]}>Today</Text>
            </View>
            {maxSpend > 0 && (
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.danger[400] }]} />
                <Text style={[styles.legendText, { color: colors.gray[500] }]}>Peak</Text>
              </View>
            )}
          </View>
        </View>

        {/* Bar Chart Area */}
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color={colors.primary[500]} />
          </View>
        ) : (
          <View style={styles.chartWrapper}>
            <BarChart
              data={chartData}
              maxValue={maxSpend > 0 ? maxSpend * 1.25 : 100}
              width={chartCardWidth - 24}
              height={130}
              barWidth={24}
              spacing={16}
              initialSpacing={10}
              roundedTop
              hideRules
              xAxisThickness={1}
              yAxisThickness={0}
              yAxisTextStyle={{ color: colors.gray[400], fontSize: 9 }}
              xAxisLabelTextStyle={{
                color: colors.gray[500],
                fontSize: 11,
                fontFamily: Typography.family.medium,
              }}
              xAxisColor={colors.gray[200]}
              noOfSections={3}
              isAnimated
            />
          </View>
        )}

        {/* Footer Note */}
        <View style={[styles.footerRow, { borderTopColor: colors.gray[100] }]}>
          <Text style={[styles.footerNote, { color: colors.gray[400] }]}>
            {totalWeekSpend === 0
              ? 'No outflows recorded this week'
              : `Tap any bar to inspect daily breakdown`}
          </Text>
          {selectedDayIndex !== null && (
            <PressableScale onPress={() => setSelectedDayIndex(null)}>
              <Text style={[styles.resetText, { color: colors.primary[600] }]}>Reset</Text>
            </PressableScale>
          )}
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
  avgBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Layout.radius.full,
  },
  avgBadgeText: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
  },
  card: {
    padding: 16,
    ...Layout.shadows.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  summaryLabel: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    marginBottom: 2,
  },
  summaryAmount: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    letterSpacing: -0.4,
  },
  legendPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 10,
    fontFamily: Typography.family.medium,
  },
  loadingContainer: {
    height: 140,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chartWrapper: {
    alignItems: 'center',
    paddingTop: 8,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 10,
    marginTop: 10,
  },
  footerNote: {
    fontSize: 10,
    fontFamily: Typography.family.regular,
  },
  resetText: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
  },
});
