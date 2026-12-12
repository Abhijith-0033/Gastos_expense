import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { ErrorBoundary } from 'react-error-boundary';
import { TabErrorFallback } from '../../components/ErrorBoundary';
import { 
  View, Text, StyleSheet, ScrollView, RefreshControl, StatusBar, 
  TouchableOpacity, Dimensions, Modal 
} from 'react-native';
import LottieView from 'lottie-react-native';
import { useRouter } from 'expo-router';
import { useApp } from '../../context/AppContext';
import { 
  TrendingUp, TrendingDown, ArrowRight, BookOpen, Activity, 
  CalendarDays, CalendarRange, Calendar, BarChart3, X, Grid,
  Eye, EyeOff, ShieldCheck, ArrowUpRight, ArrowDownLeft, Plus,
  FileText, CreditCard, Wallet, Building2, Layers, RotateCcw,
  ChevronRight
} from 'lucide-react-native';
import { Colors, Layout, Typography } from '../../constants/Theme';
import { useTheme } from '../../context/ThemeContext';
import { LinearGradient } from 'expo-linear-gradient';
import { formatCurrency } from '../../utils/currency';
import { format, parseISO } from 'date-fns';
import { getBooks } from '../../services/books';
import { getDebtSummary, DebtSummary } from '../../services/debts';
import { getDailyIncomeExpense, getWeeklyIncomeExpense, getMonthlyIncomeExpense, getYearlyIncomeExpense } from '../../services/analysis';
import { getBudgetStatus, BudgetStatus } from '../../services/budgets';
import { getEMISummary } from '../../services/emitracker/EMIEngine';
import { getTransactionsPaginated, Transaction } from '../../services/database';
import { getOnboardingState } from '../../services/onboardingState';
import { UpcomingBillsWidget } from '../../components/UpcomingBillsWidget';
import { MonthlyExpensePieChart } from '../../components/MonthlyExpensePieChart';
import { SavingsRateGauge } from '../../components/SavingsRateGauge';
import { WeeklySpendingChart } from '../../components/WeeklySpendingChart';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { 
  useAnimatedStyle, 
  useSharedValue, 
  withTiming, 
  interpolate, 
  Extrapolate 
} from 'react-native-reanimated';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { PressableScale } from '../../components/ui/PressableScale';
import SatisfactionCard from '../../satisfaction/SatisfactionCard';
import { formatAmount } from '../../utils/formatAmount';
import { SidePanel } from '../../components/SidePanel';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const getGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 18) return 'Good Afternoon';
  return 'Good Evening';
};

function DashboardContent() {
  const router = useRouter();
  const _insets = useSafeAreaInsets();
  const { accounts, refreshData, dataVersion } = useApp();
  const { colors, typography, radius, isDark, themeConfig, dashboardWidgets } = useTheme();
  const [refreshing, setRefreshing] = useState(false);

  // Privacy & Presentation State (balances hidden by default on app launch)
  const [hideBalance, setHideBalance] = useState(true);
  const [userName, setUserName] = useState('');

  // 3D Obsidian Flip State
  const [isFlipped, setIsFlipped] = useState(false);
  const rotateY = useSharedValue(0);

  const flipCard = () => {
    const next = !isFlipped;
    setIsFlipped(next);
    rotateY.value = withTiming(next ? 180 : 0, { duration: 550 });
  };

  const frontAnimatedStyle = useAnimatedStyle(() => {
    const rotateValue = interpolate(rotateY.value, [0, 180], [0, 180], Extrapolate.CLAMP);
    return {
      transform: [{ rotateY: `${rotateValue}deg` }],
      zIndex: isFlipped ? 0 : 1,
      opacity: rotateValue > 90 ? 0 : 1,
    };
  });

  const backAnimatedStyle = useAnimatedStyle(() => {
    const rotateValue = interpolate(rotateY.value, [0, 180], [-180, 0], Extrapolate.CLAMP);
    return {
      transform: [{ rotateY: `${rotateValue}deg` }],
      zIndex: isFlipped ? 1 : 0,
      opacity: rotateValue < -90 ? 0 : 1,
    };
  });

  // Dashboard Summaries State
  const [bookSummary, setBookSummary] = useState({ count: 0, total: 0 });
  const [debtSummary, setDebtSummary] = useState<DebtSummary>({ totalDebt: 0, totalReceivable: 0, netPosition: 0 });
  const [emiSummary, setEMISummary] = useState({ 
    total_active: 0, total_paid: 0, total_pending: 0, 
    total_overdue: 0, total_emi_amount: 0, total_paid_amount: 0 
  });
  
  // Metrics states
  const [dailyStats, setDailyStats] = useState({ income: 0, expense: 0 });
  const [weeklyStats, setWeeklyStats] = useState({ income: 0, expense: 0 });
  const [monthlyStats, setMonthlyStats] = useState({ income: 0, expense: 0 });
  const [yearlyStats, setYearlyStats] = useState({ income: 0, expense: 0 });
  const [showPieModal, setShowPieModal] = useState(false);
  const [showSidePanel, setShowSidePanel] = useState(false);
  const [budgetStatuses, setBudgetStatuses] = useState<BudgetStatus[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);

  // Executive Cash Intelligence Period
  const [metricPeriod, setMetricPeriod] = useState<'today' | 'week' | 'month' | 'year'>('month');

  const activeMetricStats = useMemo(() => {
    if (metricPeriod === 'week') {
      return {
        income: weeklyStats.income,
        expense: weeklyStats.expense,
        label: 'This Week',
      };
    }
    if (metricPeriod === 'month') {
      return {
        income: monthlyStats.income,
        expense: monthlyStats.expense,
        label: 'This Month',
      };
    }
    if (metricPeriod === 'year') {
      return {
        income: yearlyStats.income,
        expense: yearlyStats.expense,
        label: 'This Year',
      };
    }
    return {
      income: dailyStats.income,
      expense: dailyStats.expense,
      label: 'Today',
    };
  }, [metricPeriod, dailyStats, weeklyStats, monthlyStats, yearlyStats]);

  const fetchSummaries = async () => {
    try {
      const now = new Date();
      const [books, debts, emiSum, dStats, wStats, mStats, yStats, bStatus, recentTxs, onboarding] = await Promise.all([
        getBooks().catch(() => []),
        getDebtSummary().catch(() => ({ totalDebt: 0, totalReceivable: 0, netPosition: 0 })),
        getEMISummary().catch(() => ({ total_active: 0, total_paid: 0, total_pending: 0, total_overdue: 0, total_emi_amount: 0, total_paid_amount: 0 })),
        getDailyIncomeExpense(now).catch(() => ({ income: 0, expense: 0 })),
        getWeeklyIncomeExpense(now).catch(() => ({ income: 0, expense: 0 })),
        getMonthlyIncomeExpense(now).catch(() => ({ income: 0, expense: 0 })),
        getYearlyIncomeExpense(now.getFullYear()).catch(() => ({ income: 0, expense: 0 })),
        getBudgetStatus(now).catch(() => []),
        getTransactionsPaginated(5, 0).catch(() => []),
        getOnboardingState().catch(() => null),
      ]);

      const booksTotal = books.reduce((sum, b) => sum + (b.total_spent || 0), 0);
      setBookSummary({ count: books.length, total: booksTotal });
      setDebtSummary(debts);
      setEMISummary(emiSum);
      setDailyStats(dStats);
      setWeeklyStats(wStats);
      setMonthlyStats(mStats);
      setYearlyStats(yStats);
      
      bStatus.sort((a, b) => b.percentage - a.percentage);
      setBudgetStatuses(bStatus.slice(0, 6));
      setRecentTransactions(recentTxs);

      if (onboarding?.user_name) {
        setUserName(onboarding.user_name);
      }
    } catch (e) {
      console.error("Failed to fetch dashboard summaries", e);
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refreshData(), fetchSummaries()]);
    setRefreshing(false);
  }, [refreshData]);

  useEffect(() => {
    fetchSummaries();
  }, [dataVersion]);

  const totalBalance = useMemo(() => accounts.reduce((sum, acc) => sum + acc.balance, 0), [accounts]);

  const userInitials = useMemo(() => {
    if (!userName || !userName.trim()) return 'ME';
    const parts = userName.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return userName.slice(0, 2).toUpperCase();
  }, [userName]);

  // Obsidian 3D Flippable Bank Card
  const renderObsidianBankCard = () => (
    <View style={styles.obsidianFlipContainer}>
      {/* Front Face: Obsidian Premier Wealth Card */}
      <Animated.View style={[styles.obsidianCardWrapper, frontAnimatedStyle]}>
        <LinearGradient
          colors={['#0F172A', '#1E293B', '#090D16']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.obsidianCard, { borderRadius: radius.xl }]}
        >
          <View style={styles.cardGlowTop} />
          <View style={styles.cardGlowBottom} />

          <View style={styles.obsidianCardHeader}>
            <View style={styles.cardBrandBadge}>
              <Building2 size={15} color="#38BDF8" style={{ marginRight: 6 }} />
              <Text style={styles.cardBrandText}>PREMIER WEALTH</Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity 
                style={styles.cardSwitchViewBtn} 
                onPress={flipCard}
                hitSlop={8}
                activeOpacity={0.7}
              >
                <Layers size={13} color="#38BDF8" />
                <Text style={[styles.cardSwitchViewText, { color: '#38BDF8' }]}>Breakdown</Text>
              </TouchableOpacity>

              <View style={styles.cardSecurityPill}>
                <View style={styles.liveIndicatorDot} />
                <Text style={styles.cardSecurityText}>SECURE</Text>
                <ShieldCheck size={12} color="#4ADE80" style={{ marginLeft: 3 }} />
              </View>
            </View>
          </View>

          <View style={styles.chipRow}>
            <View style={styles.emvChip}>
              <View style={styles.emvLineH} />
              <View style={styles.emvLineV} />
            </View>
            <TouchableOpacity 
              onPress={() => setHideBalance(prev => !prev)}
              hitSlop={12}
              style={styles.privacyToggleBtn}
              activeOpacity={0.7}
            >
              {hideBalance ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <EyeOff size={16} color="rgba(255,255,255,0.75)" />
                  <Text style={styles.privacyToggleText}>Show</Text>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Eye size={16} color="rgba(255,255,255,0.75)" />
                  <Text style={styles.privacyToggleText}>Hide</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity activeOpacity={0.9} onPress={flipCard} style={styles.balanceContainer}>
            <Text style={styles.balanceSubhead}>TOTAL NET WORTH</Text>
            <Text style={styles.balanceMainValue} numberOfLines={1}>
              {hideBalance ? '••••••••' : formatCurrency(totalBalance)}
            </Text>
          </TouchableOpacity>

          <View style={styles.cardFooterMetrics}>
            <View style={styles.flowPillIncome}>
              <ArrowDownLeft size={13} color="#4ADE80" />
              <Text style={styles.flowPillLabel}>Inflow</Text>
              <Text style={styles.flowPillIncomeValue}>
                {formatCurrency(monthlyStats.income)}
              </Text>
            </View>

            <View style={styles.flowPillExpense}>
              <ArrowUpRight size={13} color="#F87171" />
              <Text style={styles.flowPillLabel}>Outflow</Text>
              <Text style={styles.flowPillExpenseValue}>
                {formatCurrency(monthlyStats.expense)}
              </Text>
            </View>
          </View>
        </LinearGradient>
      </Animated.View>

      {/* Back Face: Obsidian Accounts Breakdown */}
      <Animated.View style={[styles.obsidianCardWrapper, styles.cardBackFace, backAnimatedStyle]}>
        <LinearGradient
          colors={['#0F172A', '#1E293B', '#090D16']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.obsidianCard, styles.obsidianCardBack, { borderRadius: radius.xl }]}
        >
          <View style={styles.cardGlowTop} />
          
          <View style={styles.obsidianBackHeader}>
            <View>
              <Text style={styles.obsidianBackTitle}>Accounts Breakdown</Text>
              <Text style={styles.obsidianBackSubtitle}>{accounts.length} Accounts Connected</Text>
            </View>

            <TouchableOpacity 
              onPress={flipCard} 
              style={styles.flipBackCircleBtn}
              hitSlop={10}
              activeOpacity={0.7}
            >
              <RotateCcw size={15} color="#38BDF8" />
            </TouchableOpacity>
          </View>

          <ScrollView 
            style={styles.backAccountList}
            contentContainerStyle={styles.backAccountListContent}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled={true}
          >
            {accounts.map((acc, idx) => (
              <TouchableOpacity
                key={acc.id || idx}
                style={[
                  styles.backAccountRow,
                  idx !== accounts.length - 1 && styles.backAccountRowBorder
                ]}
                activeOpacity={0.7}
                onPress={() => router.push({ pathname: '/account-detail', params: { id: acc.id } })}
              >
                <View style={styles.backAccountIcon}>
                  <Wallet size={14} color="#38BDF8" />
                </View>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={styles.backAccountName} numberOfLines={1}>{acc.name}</Text>
                  <Text style={styles.backAccountType}>{acc.type ? acc.type.toUpperCase() : 'SAVINGS'}</Text>
                </View>
                <Text style={styles.backAccountBalance}>
                  {formatCurrency(acc.balance)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <TouchableOpacity style={styles.backFooterHint} onPress={flipCard} activeOpacity={0.7}>
            <Text style={styles.backFooterHintText}>Tap card to return</Text>
          </TouchableOpacity>
        </LinearGradient>
      </Animated.View>
    </View>
  );

  // Quick Banking Actions Bar
  const renderQuickBankingBar = () => (
    <View style={styles.quickBankingContainer}>
      <TouchableOpacity 
        style={styles.quickActionItem}
        activeOpacity={0.7}
        onPress={() => router.push('/add-transfer')}
      >
        <View style={[styles.quickActionIconCircle, { backgroundColor: '#EFF6FF' }]}>
          <ArrowUpRight size={22} color="#2563EB" />
        </View>
        <Text style={[styles.quickActionLabel, { color: colors.gray[800] }]}>Transfer</Text>
      </TouchableOpacity>

      <TouchableOpacity 
        style={styles.quickActionItem}
        activeOpacity={0.7}
        onPress={() => router.push('/(tabs)/add')}
      >
        <View style={[styles.quickActionIconCircle, { backgroundColor: '#FEF2F2' }]}>
          <Plus size={22} color="#DC2626" />
        </View>
        <Text style={[styles.quickActionLabel, { color: colors.gray[800] }]}>Expense</Text>
      </TouchableOpacity>

      <TouchableOpacity 
        style={styles.quickActionItem}
        activeOpacity={0.7}
        onPress={() => router.push('/add-income')}
      >
        <View style={[styles.quickActionIconCircle, { backgroundColor: '#ECFDF5' }]}>
          <ArrowDownLeft size={22} color="#059669" />
        </View>
        <Text style={[styles.quickActionLabel, { color: colors.gray[800] }]}>Income</Text>
      </TouchableOpacity>

      <TouchableOpacity 
        style={styles.quickActionItem}
        activeOpacity={0.7}
        onPress={() => router.push('/(tabs)/calendar')}
      >
        <View style={[styles.quickActionIconCircle, { backgroundColor: '#F5F3FF' }]}>
          <FileText size={22} color="#7C3AED" />
        </View>
        <Text style={[styles.quickActionLabel, { color: colors.gray[800] }]}>Statement</Text>
      </TouchableOpacity>

      <TouchableOpacity 
        style={styles.quickActionItem}
        activeOpacity={0.7}
        onPress={() => router.push('/emi-tracker' as any)}
      >
        <View style={[styles.quickActionIconCircle, { backgroundColor: '#FFFBEB' }]}>
          <CreditCard size={22} color="#D97706" />
        </View>
        <Text style={[styles.quickActionLabel, { color: colors.gray[800] }]}>EMIs</Text>
      </TouchableOpacity>
    </View>
  );

  // Accounts Carousel
  const renderAccountsCarousel = () => {
    if (!accounts || accounts.length === 0) return null;
    return (
      <View style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitleCaps, { color: colors.gray[400] }]}>ACCOUNTS & ASSETS</Text>
          <TouchableOpacity onPress={() => router.push('/account-detail' as any)}>
            <Text style={[styles.sectionActionText, { color: colors.primary[600] }]}>Manage ({accounts.length}) →</Text>
          </TouchableOpacity>
        </View>
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false} 
          contentContainerStyle={styles.accountsScrollContent}
        >
          {accounts.map((acc, index) => {
            const isNegative = acc.balance < 0;
            return (
              <PressableScale
                key={acc.id || index}
                style={[styles.accountCard, { backgroundColor: colors.white, borderRadius: radius.lg }]}
                onPress={() => router.push({ pathname: '/account-detail', params: { id: acc.id } })}
              >
                <View style={styles.accountCardTop}>
                  <View style={[styles.accountTypePill, { backgroundColor: colors.gray[100] }]}>
                    <Text style={[styles.accountTypeText, { color: colors.gray[600] }]}>
                      {acc.type ? acc.type.toUpperCase() : 'SAVINGS'}
                    </Text>
                  </View>
                  <Wallet size={16} color={colors.primary[500]} />
                </View>
                <Text style={[styles.accountNameText, { color: colors.gray[900] }]} numberOfLines={1}>
                  {acc.name}
                </Text>
                <Text 
                  style={[
                    styles.accountBalanceText, 
                    { color: isNegative ? colors.danger[600] : colors.gray[900] }
                  ]}
                  numberOfLines={1}
                >
                  {formatCurrency(acc.balance)}
                </Text>
              </PressableScale>
            );
          })}
        </ScrollView>
      </View>
    );
  };

  // Recent Statement Feed
  const renderStatementFeed = () => (
    <View style={styles.sectionContainer}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionTitleCaps, { color: colors.gray[400] }]}>STATEMENT FEED</Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/calendar')}>
          <Text style={[styles.sectionActionText, { color: colors.primary[600] }]}>Full Passbook →</Text>
        </TouchableOpacity>
      </View>

      {recentTransactions.length === 0 ? (
        <View style={[styles.emptyStatementCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
          <Text style={[styles.emptyStatementText, { color: colors.gray[500] }]}>
            No recent transactions found. Tap + to record an expense.
          </Text>
        </View>
      ) : (
        <View style={[styles.statementListCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
          {recentTransactions.map((tx, idx) => {
            const isIncome = tx.type === 'income' || tx.category === 'Income';
            const isTransfer = tx.type === 'transfer' || tx.category === 'Transfer';
            const matchedAccount = accounts.find(a => a.id === tx.account_id);
            const accountLabel = matchedAccount ? matchedAccount.name : '';
            const txDate = tx.date ? format(parseISO(tx.date), 'dd MMM · hh:mm a') : '';

            let amountColor = colors.danger[600];
            let sign = '-';
            let iconBg = '#FEE2E2';
            let iconColor = '#DC2626';

            if (isIncome) {
              amountColor = colors.success[600];
              sign = '+';
              iconBg = '#DCFCE7';
              iconColor = '#16A34A';
            } else if (isTransfer) {
              amountColor = colors.primary[600];
              sign = '';
              iconBg = '#DBEAFE';
              iconColor = '#2563EB';
            }

            return (
              <TouchableOpacity
                key={tx.id || idx}
                style={[
                  styles.statementRow,
                  idx !== recentTransactions.length - 1 && styles.statementRowBorder
                ]}
                activeOpacity={0.7}
                onPress={() => router.push({ pathname: '/transaction-detail' as any, params: { id: tx.id } })}
              >
                <View style={[styles.statementIconCircle, { backgroundColor: iconBg }]}>
                  {isIncome ? (
                    <TrendingUp size={18} color={iconColor} />
                  ) : isTransfer ? (
                    <ArrowRight size={18} color={iconColor} />
                  ) : (
                    <TrendingDown size={18} color={iconColor} />
                  )}
                </View>

                <View style={styles.statementDetails}>
                  <Text style={[styles.statementTitle, { color: colors.gray[900] }]} numberOfLines={1}>
                    {tx.description && tx.description.trim() ? tx.description : tx.category}
                  </Text>
                  <Text style={[styles.statementSubtitle, { color: colors.gray[500] }]} numberOfLines={1}>
                    {tx.category}{accountLabel ? ` · ${accountLabel}` : ''}{txDate ? ` · ${txDate}` : ''}
                  </Text>
                </View>

                <Text style={[styles.statementAmount, { color: amountColor }]} numberOfLines={1}>
                  {sign}{formatCurrency(tx.amount)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );

  // Widget Renderers Map
  const renderers: Record<string, () => React.ReactNode> = {
    balance_card: () => (
      <View key="balance_card" style={{ marginBottom: 20 }}>
        {renderObsidianBankCard()}
        {renderQuickBankingBar()}
        {renderAccountsCarousel()}
      </View>
    ),
    metrics_grid: () => {
      const currentInflow = activeMetricStats.income;
      const currentOutflow = activeMetricStats.expense;
      const netFlow = currentInflow - currentOutflow;
      const isNetPositive = netFlow >= 0;
      const totalVolume = currentInflow + currentOutflow;
      const inflowPercent = totalVolume > 0 ? Math.round((currentInflow / totalVolume) * 100) : 50;

      return (
        <View key="metrics_grid" style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitleCaps, { color: colors.gray[400] }]}>CASH FLOW RADAR</Text>
            <View style={styles.periodSelector}>
              {(['today', 'week', 'month', 'year'] as const).map((period) => {
                const isActive = metricPeriod === period;
                const periodLabel =
                  period === 'today' ? 'Today'
                  : period === 'week' ? 'Week'
                  : period === 'month' ? 'Month'
                  : 'Year';
                return (
                  <TouchableOpacity
                    key={period}
                    style={[styles.periodTab, isActive && styles.periodTabActive]}
                    onPress={() => setMetricPeriod(period)}
                    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  >
                    <Text style={[styles.periodTabText, isActive && styles.periodTabTextActive]}>
                      {periodLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.executiveMetricsCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}>
            <View style={styles.metricColumnsRow}>
              {/* Inflow Col */}
              <View style={styles.metricCol}>
                <View style={styles.metricLabelRow}>
                  <View style={[styles.dotIndicator, { backgroundColor: colors.success[500] }]} />
                  <Text style={[styles.proMetricLabel, { color: colors.gray[500] }]}>INFLOW</Text>
                </View>
                <Text style={[styles.proMetricAmount, { color: colors.success[600] }]} numberOfLines={1}>
                  {formatCurrency(currentInflow)}
                </Text>
              </View>

              <View style={[styles.verticalDivider, { backgroundColor: colors.gray[100] }]} />

              {/* Outflow Col */}
              <View style={styles.metricCol}>
                <View style={styles.metricLabelRow}>
                  <View style={[styles.dotIndicator, { backgroundColor: colors.danger[500] }]} />
                  <Text style={[styles.proMetricLabel, { color: colors.gray[500] }]}>OUTFLOW</Text>
                </View>
                <Text style={[styles.proMetricAmount, { color: colors.danger[600] }]} numberOfLines={1}>
                  {formatCurrency(currentOutflow)}
                </Text>
              </View>

              <View style={[styles.verticalDivider, { backgroundColor: colors.gray[100] }]} />

              {/* Net Position Col */}
              <View style={styles.metricCol}>
                <View style={styles.metricLabelRow}>
                  <View style={[styles.dotIndicator, { backgroundColor: isNetPositive ? colors.primary[500] : colors.warning[500] }]} />
                  <Text style={[styles.proMetricLabel, { color: colors.gray[500] }]}>NET POSITION</Text>
                </View>
                <Text 
                  style={[
                    styles.proMetricAmount, 
                    { color: isNetPositive ? colors.gray[900] : colors.danger[600] }
                  ]} 
                  numberOfLines={1}
                >
                  {`${isNetPositive ? '+' : ''}${formatCurrency(netFlow)}`}
                </Text>
              </View>
            </View>

            {/* Treasury Ratio Strip */}
            <View style={[styles.treasuryRatioTrack, { backgroundColor: colors.gray[100] }]}>
              <View 
                style={[
                  styles.treasuryRatioInflow, 
                  { width: `${inflowPercent}%`, backgroundColor: colors.success[500] }
                ]} 
              />
              <View 
                style={[
                  styles.treasuryRatioOutflow, 
                  { width: `${100 - inflowPercent}%`, backgroundColor: colors.danger[400] }
                ]} 
              />
            </View>

            <View style={styles.treasuryRatioFooter}>
              <Text style={[styles.ratioNote, { color: colors.gray[400] }]}>
                {totalVolume === 0 
                  ? 'No cash movements in this period' 
                  : `Liquidity retained: ${inflowPercent}%`}
              </Text>
              <View style={[styles.netPill, { backgroundColor: isNetPositive ? '#DCFCE7' : '#FEE2E2' }]}>
                <Text style={[styles.netPillText, { color: isNetPositive ? '#15803D' : '#B91C1C' }]}>
                  {isNetPositive ? 'Surplus' : 'Deficit'}
                </Text>
              </View>
            </View>
          </View>
        </View>
      );
    },
    savings_rate_gauge: () => (
      <SavingsRateGauge
        key="savings_rate_gauge"
        income={monthlyStats.income}
        expense={monthlyStats.expense}
        onPress={() => router.push('/reports/weekly' as any)}
      />
    ),
    monthly_spending: () => {
      const monthName = format(new Date(), 'MMMM yyyy');
      const monthlyNet = monthlyStats.income - monthlyStats.expense;
      const isNetSaved = monthlyNet >= 0;

      return (
        <View key="monthly_spending" style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitleCaps, { color: colors.gray[400] }]}>MONTHLY SPENDING ANALYSIS</Text>
            <TouchableOpacity onPress={() => setShowPieModal(true)}>
              <Text style={[styles.sectionActionText, { color: colors.primary[600] }]}>Full Audit →</Text>
            </TouchableOpacity>
          </View>

          <PressableScale 
            style={[styles.proSpendingCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}
            onPress={() => setShowPieModal(true)}
          >
            <View style={{ flex: 1, paddingRight: 12 }}>
              <View style={styles.spendingPeriodPill}>
                <Text style={styles.spendingPeriodText}>{monthName.toUpperCase()}</Text>
              </View>

              <Text style={[styles.spendingLabel, { color: colors.gray[500] }]}>Total Outflows</Text>
              <Text style={[styles.spendingMainValue, { color: colors.gray[900] }]} numberOfLines={1}>
                {formatAmount(monthlyStats.expense, 'expense').text}
              </Text>

              <View style={styles.spendingFlowRow}>
                <View style={styles.spendingFlowItem}>
                  <Text style={[styles.spendingFlowSubLabel, { color: colors.gray[400] }]}>Inflow</Text>
                  <Text style={[styles.spendingFlowSubVal, { color: colors.success[600] }]} numberOfLines={1}>
                    {formatCurrency(monthlyStats.income)}
                  </Text>
                </View>
                <View style={[styles.spendingMiniDivider, { backgroundColor: colors.gray[200] }]} />
                <View style={styles.spendingFlowItem}>
                  <Text style={[styles.spendingFlowSubLabel, { color: colors.gray[400] }]}>Net Savings</Text>
                  <Text 
                    style={[
                      styles.spendingFlowSubVal, 
                      { color: isNetSaved ? colors.primary[600] : colors.danger[600] }
                    ]} 
                    numberOfLines={1}
                  >
                    {`${isNetSaved ? '+' : ''}${formatCurrency(monthlyNet)}`}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.pieContainerMini}>
              <MonthlyExpensePieChart initialMonth={new Date()} variant="mini" />
            </View>
          </PressableScale>
        </View>
      );
    },
    weekly_chart: () => (
      <WeeklySpendingChart
        key="weekly_chart"
        onPress={() => router.push('/reports/weekly' as any)}
      />
    ),
    satisfaction_card: () => (
      <View key="satisfaction_card" style={styles.sectionContainer}>
        <SatisfactionCard />
      </View>
    ),
    cashflow_emi: () => (
      <View key="cashflow_emi" style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitleCaps, { color: colors.gray[400] }]}>LIQUIDITY & COMMITMENTS</Text>
          <TouchableOpacity onPress={() => router.push('/emi-tracker' as any)}>
            <Text style={[styles.sectionActionText, { color: colors.primary[600] }]}>All EMIs →</Text>
          </TouchableOpacity>
        </View>

        <View style={{ gap: 12 }}>
          {/* Net Cash Flow Card */}
          <PressableScale 
            style={[styles.proFeatureCard, { backgroundColor: colors.white, borderRadius: radius.xl }]} 
            onPress={() => router.push('/(tabs)/calendar')}
          >
            <View style={[styles.proFeatureIconBox, { backgroundColor: '#EFF6FF' }]}>
              <Activity size={20} color={colors.primary[600]} />
            </View>
            <View style={{ flex: 1, marginHorizontal: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[styles.proFeatureTitle, { color: colors.gray[700] }]}>Net Cash Flow</Text>
                <View style={[styles.periodBadgePill, { backgroundColor: colors.gray[100] }]}>
                  <Text style={[styles.periodBadgeText, { color: colors.gray[600] }]}>Monthly</Text>
                </View>
              </View>
              <Text style={[styles.proFeatureValue, { color: colors.gray[900] }]} numberOfLines={1}>
                {formatCurrency(monthlyStats.income - monthlyStats.expense)}
              </Text>
              <Text style={[styles.proFeatureSubtitle, { color: colors.gray[400] }]}>
                Real-time operational cash surplus
              </Text>
            </View>
            <ChevronRight size={18} color={colors.gray[300]} />
          </PressableScale>

          {/* Loan & EMI Facilities Card */}
          <PressableScale 
            style={[styles.proFeatureCard, { backgroundColor: colors.white, borderRadius: radius.xl }]} 
            onPress={() => router.push('/emi-tracker' as any)}
          >
            <View style={[styles.proFeatureIconBox, { backgroundColor: '#F0FDF4' }]}>
              <Calendar size={20} color={colors.success[600]} />
            </View>
            <View style={{ flex: 1, marginHorizontal: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[styles.proFeatureTitle, { color: colors.gray[700] }]}>Loan & EMI Facilities</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {emiSummary.total_overdue > 0 && (
                    <View style={[styles.alertPill, { backgroundColor: '#FEE2E2' }]}>
                      <Text style={[styles.alertPillText, { color: '#DC2626' }]}>
                        {emiSummary.total_overdue} OVERDUE
                      </Text>
                    </View>
                  )}
                  <View style={[styles.periodBadgePill, { backgroundColor: colors.gray[100] }]}>
                    <Text style={[styles.periodBadgeText, { color: colors.gray[600] }]}>
                      {emiSummary.total_active} ACTIVE
                    </Text>
                  </View>
                </View>
              </View>

              <Text style={[styles.proFeatureValue, { color: colors.gray[900] }]} numberOfLines={1}>
                {`${formatCurrency(emiSummary.total_emi_amount)} / mo`}
              </Text>
              <Text style={[styles.proFeatureSubtitle, { color: colors.gray[400] }]}>
                {emiSummary.total_pending} instalments remaining
              </Text>
            </View>
            <ChevronRight size={18} color={colors.gray[300]} />
          </PressableScale>
        </View>
      </View>
    ),
    budget_progress: () => (
      budgetStatuses.length > 0 ? (
        <View key="budget_progress" style={styles.sectionContainer}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitleCaps, { color: colors.gray[400] }]}>BUDGET ALLOCATIONS</Text>
            <TouchableOpacity onPress={() => router.push('/budgets')}>
              <Text style={[styles.sectionActionText, { color: colors.primary[600] }]}>Manage ({budgetStatuses.length}) →</Text>
            </TouchableOpacity>
          </View>
          
          <ScrollView 
            horizontal 
            showsHorizontalScrollIndicator={false} 
            contentContainerStyle={styles.accountsScrollContent}
          >
            {budgetStatuses.map((budget, idx) => {
              let progressColor = colors.success[500];
              let statusBg = '#DCFCE7';
              let statusTextColor = '#15803D';
              let statusText = "On Track";
              
              if (budget.percentage >= 100) { 
                progressColor = colors.danger[500]; 
                statusBg = '#FEE2E2'; 
                statusTextColor = '#B91C1C';
                statusText = "Exceeded"; 
              } else if (budget.percentage >= 85) { 
                progressColor = colors.danger[400]; 
                statusBg = '#FEF3C7'; 
                statusTextColor = '#B45309';
                statusText = "Warning"; 
              } else if (budget.percentage >= 60) { 
                progressColor = '#F59E0B'; 
                statusBg = '#FEF3C7'; 
                statusTextColor = '#B45309';
                statusText = "Watch"; 
              }

              return (
                <PressableScale 
                  key={`budget-${idx}`} 
                  style={[styles.proBudgetCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}
                  onPress={() => router.push({ pathname: '/category-detail', params: { category_name: budget.category } })}
                >
                  <View style={styles.budgetCardHeader}>
                    <Text style={[styles.proBudgetCategory, { color: colors.gray[900] }]} numberOfLines={1}>
                      {budget.category}
                    </Text>
                    <View style={[styles.proBudgetStatusBadge, { backgroundColor: statusBg }]}>
                      <Text style={[styles.proBudgetStatusText, { color: statusTextColor }]}>
                        {statusText}
                      </Text>
                    </View>
                  </View>
                  
                  <View style={styles.budgetCardFigures}>
                    <Text style={[styles.proBudgetSpent, { color: colors.gray[900] }]} numberOfLines={1}>
                      {formatCurrency(budget.spent)}
                    </Text>
                    <Text style={[styles.proBudgetLimit, { color: colors.gray[400] }]} numberOfLines={1}>
                      of {formatCurrency(budget.budget)}
                    </Text>
                  </View>

                  <View style={[styles.proBudgetTrack, { backgroundColor: colors.gray[100] }]}>
                    <View 
                      style={[
                        styles.proBudgetFill, 
                        { width: `${Math.min(budget.percentage, 100)}%`, backgroundColor: progressColor }
                      ]} 
                    />
                  </View>
                  
                  <View style={styles.proBudgetFooter}>
                    <Text style={[styles.proBudgetPercent, { color: colors.gray[500] }]}>
                      {Math.round(budget.percentage)}% consumed
                    </Text>
                  </View>
                </PressableScale>
              );
            })}
          </ScrollView>
        </View>
      ) : null
    ),
    financial_modules: () => (
      <View key="financial_modules" style={styles.sectionContainer}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitleCaps, { color: colors.gray[400] }]}>PORTFOLIO LEDGERS & CREDIT</Text>
        </View>

        {/* Expense Books Card */}
        <PressableScale
          style={[styles.proBookCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}
          onPress={() => router.push('/books' as any)}
        >
          <View style={[styles.proFeatureIconBox, { backgroundColor: '#EEF2FF' }]}>
            <BookOpen size={20} color="#4F46E5" />
          </View>
          <View style={{ flex: 1, marginHorizontal: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.proFeatureTitle, { color: colors.gray[900] }]}>Expense Books</Text>
              <View style={[styles.periodBadgePill, { backgroundColor: colors.gray[100] }]}>
                <Text style={[styles.periodBadgeText, { color: colors.gray[600] }]}>
                  {bookSummary.count} Projects
                </Text>
              </View>
            </View>
            <Text style={[styles.proFeatureValue, { color: colors.gray[900] }]} numberOfLines={1}>
              {formatCurrency(bookSummary.total)}
            </Text>
            <Text style={[styles.proFeatureSubtitle, { color: colors.gray[400] }]}>
              Dedicated budgets & multi-currency projects
            </Text>
          </View>
          <ChevronRight size={18} color={colors.gray[300]} />
        </PressableScale>

        {/* Debt & Receivable Dual Cards */}
        <View style={styles.proDebtRow}>
          {/* I Owe */}
          <PressableScale
            style={[styles.proDebtCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}
            onPress={() => router.push('/debts?type=debt' as any)}
          >
            <View style={styles.debtCardHeader}>
              <View style={[styles.debtIconBox, { backgroundColor: '#FEF2F2' }]}>
                <TrendingDown size={18} color="#DC2626" />
              </View>
              <ArrowRight size={14} color={colors.gray[300]} />
            </View>
            <View style={styles.debtCardBody}>
              <Text style={[styles.debtTypeCaps, { color: colors.gray[400] }]}>I OWE (LIABILITIES)</Text>
              <Text style={[styles.debtAmountValue, { color: colors.danger[600] }]} numberOfLines={1}>
                {formatCurrency(debtSummary.totalDebt)}
              </Text>
              <Text style={[styles.debtStatusSub, { color: colors.gray[400] }]}>Payables Outstanding</Text>
            </View>
          </PressableScale>

          {/* They Owe */}
          <PressableScale
            style={[styles.proDebtCard, { backgroundColor: colors.white, borderRadius: radius.xl }]}
            onPress={() => router.push('/debts?type=receivable' as any)}
          >
            <View style={styles.debtCardHeader}>
              <View style={[styles.debtIconBox, { backgroundColor: '#F0FDF4' }]}>
                <TrendingUp size={18} color="#16A34A" />
              </View>
              <ArrowRight size={14} color={colors.gray[300]} />
            </View>
            <View style={styles.debtCardBody}>
              <Text style={[styles.debtTypeCaps, { color: colors.gray[400] }]}>THEY OWE (ASSETS)</Text>
              <Text style={[styles.debtAmountValue, { color: colors.success[600] }]} numberOfLines={1}>
                {formatCurrency(debtSummary.totalReceivable)}
              </Text>
              <Text style={[styles.debtStatusSub, { color: colors.gray[400] }]}>Receivables Expected</Text>
            </View>
          </PressableScale>
        </View>
      </View>
    ),
  };

  const visibleWidgets = dashboardWidgets
    .filter(w => w.visible)
    .sort((a, b) => a.order - b.order);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.gray[50] }}>
      <SafeAreaView style={[styles.mainContainer, { backgroundColor: colors.gray[50] }]} edges={['top']}>
        <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />

        <ScrollView
          style={styles.container}
          contentContainerStyle={[styles.contentContainer, { paddingBottom: 110 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary[500]} />}
        >
          {/* Executive Top Bar */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {(themeConfig.showRupeeCoin !== false) && (
                <View style={{ width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }}>
                  <LottieView
                    source={require('../../assets/animations/rupee-coin.json')}
                    autoPlay
                    loop
                    style={{ width: 44, height: 44 }}
                    resizeMode="contain"
                  />
                </View>
              )}
              <View>
                {themeConfig.showGreeting && (
                  <Text style={[styles.greeting, { color: colors.gray[900] }]}>
                    {userName ? `Hello, ${userName}` : getGreeting()}
                  </Text>
                )}
                {themeConfig.showDate && (
                  <Text style={[styles.date, { color: colors.gray[500] }]}>
                    {format(new Date(), 'EEEE, do MMMM')}
                  </Text>
                )}
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <TouchableOpacity
                activeOpacity={0.7}
                style={[styles.profilePlaceholder, { backgroundColor: colors.primary[50], borderColor: colors.primary[100] }]}
                onPress={() => router.push('/user-name' as any)}
              >
                <Text style={[styles.profileInitials, { color: colors.primary[600] }]}>
                  {userInitials}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                activeOpacity={0.7}
                style={[styles.gridBtn, { backgroundColor: colors.gray[100] }]}
                onPress={() => setShowSidePanel(true)}
              >
                <Grid size={20} color={colors.primary[600]} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Dynamically Rendered Widget Sections */}
          {visibleWidgets.map(widget => renderers[widget.id]?.())}

          {/* Upcoming Obligations Radar */}
          <UpcomingBillsWidget hideBalance={hideBalance} />

          {/* Bank Statement Feed */}
          {renderStatementFeed()}
        </ScrollView>

        {/* Pie Chart Detailed Modal */}
        <Modal visible={showPieModal} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Analysis Breakdown</Text>
                <TouchableOpacity onPress={() => setShowPieModal(false)} style={styles.closeBtn}>
                  <X size={24} color={Colors.gray[500]} />
                </TouchableOpacity>
              </View>
              
              <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
                <MonthlyExpensePieChart initialMonth={new Date()} />
              </ScrollView>
            </View>
          </View>
        </Modal>

        <SidePanel 
          visible={showSidePanel} 
          onClose={() => setShowSidePanel(false)} 
          onNavigate={(route) => router.push(`/${route}` as any)}
        />
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: Colors.gray[50],
  },
  container: {
    flex: 1,
  },
  contentContainer: {
    padding: Layout.spacing.lg,
    paddingTop: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Layout.spacing.lg,
  },
  greeting: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
    letterSpacing: -0.3,
  },
  date: {
    fontSize: Typography.size.xs,
    fontFamily: Typography.family.medium,
    color: Colors.gray[500],
    marginTop: 2,
  },
  profilePlaceholder: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.primary[50],
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.primary[100],
  },
  gridBtn: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: Colors.gray[100],
    justifyContent: 'center',
    alignItems: 'center',
    ...Layout.shadows.sm,
  },
  profileInitials: {
    color: Colors.primary[600],
    fontFamily: Typography.family.bold,
    fontSize: Typography.size.sm,
  },

  // Obsidian Executive Card Styles
  obsidianFlipContainer: {
    height: 236,
    marginBottom: 16,
    position: 'relative',
  },
  obsidianCardWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backfaceVisibility: 'hidden',
  },
  cardBackFace: {
    backfaceVisibility: 'hidden',
  },
  obsidianCard: {
    flex: 1,
    padding: 20,
    position: 'relative',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    ...Layout.shadows.xl,
    justifyContent: 'space-between',
  },
  obsidianCardBack: {
    padding: 16,
    justifyContent: 'space-between',
  },
  obsidianBackHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    paddingHorizontal: 2,
  },
  obsidianBackTitle: {
    color: '#FFF',
    fontSize: 14,
    fontFamily: Typography.family.bold,
  },
  obsidianBackSubtitle: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 10,
    fontFamily: Typography.family.regular,
    marginTop: 1,
  },
  flipBackCircleBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  backAccountList: {
    flex: 1,
    marginVertical: 4,
  },
  backAccountListContent: {
    gap: 6,
    paddingBottom: 2,
  },
  backAccountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  backAccountRowBorder: {},
  backAccountIcon: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  backAccountName: {
    color: '#FFF',
    fontSize: 12,
    fontFamily: Typography.family.medium,
  },
  backAccountType: {
    color: 'rgba(255, 255, 255, 0.4)',
    fontSize: 9,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.5,
  },
  backAccountBalance: {
    color: '#38BDF8',
    fontSize: 13,
    fontFamily: Typography.family.bold,
  },
  backFooterHint: {
    alignItems: 'center',
    paddingTop: 2,
  },
  backFooterHintText: {
    color: 'rgba(255, 255, 255, 0.4)',
    fontSize: 10,
    fontFamily: Typography.family.medium,
  },
  cardGlowTop: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
  },
  cardGlowBottom: {
    position: 'absolute',
    bottom: -60,
    left: -20,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
  },
  obsidianCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  cardBrandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardBrandText: {
    color: '#38BDF8',
    fontSize: 11,
    fontFamily: Typography.family.bold,
    letterSpacing: 1.2,
  },
  cardSecurityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  liveIndicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4ADE80',
    marginRight: 5,
  },
  cardSecurityText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 9,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.8,
  },
  cardSwitchViewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  cardSwitchViewText: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 10,
    fontFamily: Typography.family.medium,
  },
  cardSwitchViewBtnLight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.gray[200],
    ...Layout.shadows.sm,
  },
  cardSwitchViewTextLight: {
    fontSize: 11,
    fontFamily: Typography.family.bold,
  },
  chipRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  emvChip: {
    width: 36,
    height: 26,
    borderRadius: 5,
    backgroundColor: '#D97706',
    borderWidth: 1,
    borderColor: '#FDE68A',
    position: 'relative',
    overflow: 'hidden',
  },
  emvLineH: {
    position: 'absolute',
    top: 12,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  emvLineV: {
    position: 'absolute',
    left: 17,
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  privacyToggleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  privacyToggleText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 11,
    fontFamily: Typography.family.medium,
  },
  balanceContainer: {
    marginBottom: 20,
  },
  balanceSubhead: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 11,
    fontFamily: Typography.family.bold,
    letterSpacing: 1,
    marginBottom: 4,
  },
  balanceMainValue: {
    color: Colors.white,
    fontSize: 32,
    fontFamily: Typography.family.bold,
    letterSpacing: -0.5,
  },
  cardFooterMetrics: {
    flexDirection: 'row',
    gap: 12,
  },
  flowPillIncome: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(74, 222, 128, 0.12)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(74, 222, 128, 0.25)',
    gap: 6,
  },
  flowPillExpense: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.25)',
    gap: 6,
  },
  flowPillLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 11,
    fontFamily: Typography.family.medium,
  },
  flowPillIncomeValue: {
    color: '#4ADE80',
    fontSize: 12,
    fontFamily: Typography.family.bold,
    marginLeft: 'auto',
  },
  flowPillExpenseValue: {
    color: '#F87171',
    fontSize: 12,
    fontFamily: Typography.family.bold,
    marginLeft: 'auto',
  },

  // Quick Banking Actions Bar
  quickBankingContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: Colors.white,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 12,
    marginBottom: 20,
    ...Layout.shadows.sm,
  },
  quickActionItem: {
    alignItems: 'center',
    flex: 1,
  },
  quickActionIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  quickActionLabel: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
  },

  // Section Styles
  sectionContainer: {
    marginBottom: 24,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 2,
  },
  sectionTitleCaps: {
    fontSize: 12,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.8,
  },
  sectionActionText: {
    fontSize: 12,
    fontFamily: Typography.family.bold,
  },

  // Accounts Carousel
  accountsScrollContent: {
    gap: 12,
    paddingRight: 10,
  },
  accountCard: {
    width: 148,
    padding: 14,
    ...Layout.shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray[100],
    justifyContent: 'space-between',
    height: 102,
  },
  accountCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  accountTypePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  accountTypeText: {
    fontSize: 9,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.5,
  },
  accountNameText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    marginTop: 4,
  },
  accountBalanceText: {
    fontSize: Typography.size.md,
    fontFamily: Typography.family.bold,
  },

  // Statement Feed
  statementListCard: {
    ...Layout.shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray[100],
    overflow: 'hidden',
  },
  statementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  statementRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray[100],
  },
  statementIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  statementDetails: {
    flex: 1,
    marginRight: 10,
  },
  statementTitle: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    marginBottom: 2,
  },
  statementSubtitle: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
  },
  statementAmount: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
  },
  emptyStatementCard: {
    padding: 20,
    alignItems: 'center',
    ...Layout.shadows.sm,
  },
  emptyStatementText: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.regular,
    textAlign: 'center',
  },

  // Metric Grids & Cash Flow Radar
  periodSelector: {
    flexDirection: 'row',
    backgroundColor: Colors.gray[100],
    borderRadius: 14,
    padding: 2,
    gap: 2,
  },
  periodTab: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  periodTabActive: {
    backgroundColor: Colors.gray[900],
  },
  periodTabText: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    color: Colors.gray[500],
  },
  periodTabTextActive: {
    color: Colors.white,
    fontFamily: Typography.family.bold,
  },
  executiveMetricsCard: {
    padding: 16,
    ...Layout.shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray[100],
  },
  metricColumnsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  metricCol: {
    flex: 1,
  },
  metricLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  dotIndicator: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  proMetricLabel: {
    fontSize: 9,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.5,
  },
  proMetricAmount: {
    fontSize: 14,
    fontFamily: Typography.family.bold,
    letterSpacing: -0.3,
  },
  verticalDivider: {
    width: 1,
    height: 32,
    marginHorizontal: 8,
  },
  treasuryRatioTrack: {
    height: 5,
    borderRadius: 3,
    flexDirection: 'row',
    overflow: 'hidden',
    marginBottom: 10,
  },
  treasuryRatioInflow: {
    height: '100%',
  },
  treasuryRatioOutflow: {
    height: '100%',
  },
  treasuryRatioFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ratioNote: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
  },
  netPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  netPillText: {
    fontSize: 10,
    fontFamily: Typography.family.bold,
    textTransform: 'uppercase',
  },

  // Monthly Spending Card
  proSpendingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    ...Layout.shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray[100],
  },
  spendingPeriodPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: '#EFF6FF',
    marginBottom: 8,
  },
  spendingPeriodText: {
    fontSize: 9,
    fontFamily: Typography.family.bold,
    color: '#2563EB',
    letterSpacing: 0.5,
  },
  spendingLabel: {
    fontSize: 11,
    fontFamily: Typography.family.medium,
    marginBottom: 2,
  },
  spendingMainValue: {
    fontSize: 22,
    fontFamily: Typography.family.bold,
    letterSpacing: -0.5,
    marginBottom: 10,
  },
  spendingFlowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  spendingFlowItem: {
    flex: 1,
  },
  spendingFlowSubLabel: {
    fontSize: 10,
    fontFamily: Typography.family.regular,
    marginBottom: 1,
  },
  spendingFlowSubVal: {
    fontSize: 12,
    fontFamily: Typography.family.bold,
  },
  spendingMiniDivider: {
    width: 1,
    height: 20,
  },
  pieContainerMini: {
    width: 84,
    height: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Feature Cards (Net Cash Flow & EMI)
  proFeatureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    ...Layout.shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray[100],
  },
  proFeatureIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  proFeatureTitle: {
    fontSize: 12,
    fontFamily: Typography.family.bold,
  },
  periodBadgePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  periodBadgeText: {
    fontSize: 9,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.3,
  },
  proFeatureValue: {
    fontSize: 16,
    fontFamily: Typography.family.bold,
    marginVertical: 2,
  },
  proFeatureSubtitle: {
    fontSize: 11,
    fontFamily: Typography.family.regular,
  },
  alertPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  alertPillText: {
    fontSize: 9,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.3,
  },

  // Budget Cards
  proBudgetCard: {
    width: 168,
    padding: 14,
    ...Layout.shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray[100],
    justifyContent: 'space-between',
  },
  budgetCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  proBudgetCategory: {
    fontSize: Typography.size.sm,
    fontFamily: Typography.family.bold,
    flex: 1,
    marginRight: 6,
  },
  proBudgetStatusBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  proBudgetStatusText: {
    fontSize: 9,
    fontFamily: Typography.family.bold,
    textTransform: 'uppercase',
  },
  budgetCardFigures: {
    marginBottom: 8,
  },
  proBudgetSpent: {
    fontSize: 15,
    fontFamily: Typography.family.bold,
  },
  proBudgetLimit: {
    fontSize: 10,
    fontFamily: Typography.family.medium,
    marginTop: 1,
  },
  proBudgetTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 6,
  },
  proBudgetFill: {
    height: '100%',
    borderRadius: 3,
  },
  proBudgetFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  proBudgetPercent: {
    fontSize: 10,
    fontFamily: Typography.family.medium,
  },

  // Book & Debt Cards
  proBookCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    marginBottom: 12,
    ...Layout.shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray[100],
  },
  proDebtRow: {
    flexDirection: 'row',
    gap: 12,
  },
  proDebtCard: {
    flex: 1,
    padding: 14,
    ...Layout.shadows.sm,
    borderWidth: 1,
    borderColor: Colors.gray[100],
    justifyContent: 'space-between',
    height: 110,
  },
  debtCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  debtIconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  debtCardBody: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  debtTypeCaps: {
    fontSize: 9,
    fontFamily: Typography.family.bold,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  debtAmountValue: {
    fontSize: 15,
    fontFamily: Typography.family.bold,
    marginBottom: 1,
  },
  debtStatusSub: {
    fontSize: 10,
    fontFamily: Typography.family.regular,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: Colors.white,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 24,
    paddingHorizontal: 0,
    maxHeight: '90%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingHorizontal: 24,
  },
  modalTitle: {
    fontSize: Typography.size.xl,
    fontFamily: Typography.family.bold,
    color: Colors.gray[900],
  },
  closeBtn: {
    padding: 8,
    marginRight: -8,
  },
});

export default function Dashboard() {
  return (
    <ErrorBoundary FallbackComponent={TabErrorFallback}>
      <DashboardContent />
    </ErrorBoundary>
  );
}
