import React, { useState, useEffect, useMemo } from 'react';
import { getTransactionsForMonth, getTransactionsForDay, Transaction } from '../../services/database';
import { getAllUpcomingBills, UpcomingBill } from '../../services/upcomingBills';
import { ErrorBoundary } from 'react-error-boundary';
import { TabErrorFallback } from '../../components/ErrorBoundary';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, StatusBar } from 'react-native';
import { useApp } from '../../context/AppContext';
import { useRouter } from 'expo-router';
import { TransactionList } from '../../components/TransactionList';
import { HeatmapCalendar } from '../../components/HeatmapCalendar';
import { format, addMonths, subMonths, isSameMonth, startOfMonth } from 'date-fns';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, TrendingUp, Clock } from 'lucide-react-native';
import { Colors, Layout, Typography } from '../../constants/Theme';
import { formatCurrency } from '../../utils/currency';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

function CalendarContent() {
    const _insets = useSafeAreaInsets();
    const router = useRouter();
    const { dataVersion } = useApp();
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState(new Date());
    const [txsForMonth, setTxsForMonth] = useState<Transaction[]>([]);
    const [txsForSelectedDate, setTxsForSelectedDate] = useState<Transaction[]>([]);
    const [upcomingBills, setUpcomingBills] = useState<UpcomingBill[]>([]);

    useEffect(() => {
        getTransactionsForMonth(currentMonth).then(setTxsForMonth).catch(console.error);
    }, [currentMonth, dataVersion]);

    useEffect(() => {
        getTransactionsForDay(selectedDate).then(setTxsForSelectedDate).catch(console.error);
    }, [selectedDate, dataVersion]);

    useEffect(() => {
        getAllUpcomingBills().then(setUpcomingBills).catch(console.error);
    }, [dataVersion]);

    const selectedDateKey = format(selectedDate, 'yyyy-MM-dd');
    const billsForSelectedDate = useMemo(() => {
        return upcomingBills.filter(b => b.due_date === selectedDateKey);
    }, [upcomingBills, selectedDateKey]);

    const dailyIncome = txsForSelectedDate.filter(t => t.type === 'income' || (t.category === 'Income' && !t.type)).reduce((sum, t) => sum + t.amount, 0);
    const dailyExpense = txsForSelectedDate.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);
    const _dailyTotal = dailyExpense - dailyIncome;

    const monthlyTotal = txsForMonth.filter(t => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0);

    const navigateMonth = (dir: number) => {
        const nextMonth = dir > 0 ? addMonths(currentMonth, 1) : subMonths(currentMonth, 1);
        setCurrentMonth(nextMonth);
        const today = new Date();
        if (isSameMonth(nextMonth, today)) {
            setSelectedDate(today);
        } else {
            setSelectedDate(startOfMonth(nextMonth));
        }
    };

    const handleDayPress = (date: Date) => {
        setSelectedDate(date);
    };

    return (
        <SafeAreaView style={styles.mainContainer} edges={['top']}>
            <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
            <ScrollView
                style={styles.container}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 100 }}
            >
                <View style={styles.headerCard}>
                    <LinearGradient
                        colors={[Colors.white, Colors.gray[50]]}
                        style={styles.headerGradient}
                    >
                        <View style={styles.headerTop}>
                            <View>
                                <Text style={styles.headerSubtitle}>Expense Timeline</Text>
                                <Text style={styles.headerTitle}>Financial Calendar</Text>
                            </View>
                            <View style={styles.calendarCircle}>
                                <CalendarIcon size={22} color={Colors.primary[600]} />
                            </View>
                        </View>

                        <View style={styles.monthSelector}>
                            <TouchableOpacity
                                onPress={() => navigateMonth(-1)}
                                style={styles.selectorBtn}
                                activeOpacity={0.7}
                            >
                                <ChevronLeft size={22} color={Colors.gray[800]} />
                            </TouchableOpacity>
                            <View style={styles.monthDisplay}>
                                <Text style={styles.monthText}>{format(currentMonth, 'MMMM yyyy')}</Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => navigateMonth(1)}
                                style={styles.selectorBtn}
                                activeOpacity={0.7}
                            >
                                <ChevronRight size={22} color={Colors.gray[800]} />
                            </TouchableOpacity>
                        </View>
                    </LinearGradient>
                </View>

                <View style={styles.calendarWrapper}>
                    <HeatmapCalendar
                        month={currentMonth}
                        transactions={txsForMonth}
                        onDayPress={handleDayPress}
                        selectedDate={selectedDate}
                        upcomingBills={upcomingBills}
                    />
                </View>

                <View style={styles.summaryRow}>
                    <View style={styles.summaryCard}>
                        <View style={[styles.summaryIndicator, { backgroundColor: Colors.danger[400] }]} />
                        <Text style={styles.summaryLabel}>Daily Spent</Text>
                        <Text style={styles.summaryValue}>{formatCurrency(dailyExpense)}</Text>
                    </View>
                    <View style={styles.summaryCard}>
                        <View style={[styles.summaryIndicator, { backgroundColor: Colors.primary[400] }]} />
                        <Text style={styles.summaryLabel}>Monthly Total</Text>
                        <Text style={styles.summaryValue}>{formatCurrency(monthlyTotal)}</Text>
                    </View>
                </View>

                <View style={styles.listSection}>
                    <View style={styles.listHeader}>
                        <View>
                            <Text style={styles.selectedDateText}>{format(selectedDate, 'EEEE, MMM do')}</Text>
                            <Text style={styles.txCountText}>
                                {txsForSelectedDate.length} {txsForSelectedDate.length === 1 ? 'Transaction' : 'Transactions'}
                                {billsForSelectedDate.length > 0 ? ` · ${billsForSelectedDate.length} Due` : ''}
                            </Text>
                        </View>
                        {dailyIncome > 0 && (
                            <View style={styles.incomePill}>
                                <TrendingUp size={12} color={Colors.success[600]} />
                                <Text style={styles.incomePillText}>+{formatCurrency(dailyIncome)}</Text>
                            </View>
                        )}
                    </View>

                    <View style={styles.txListWrapper}>
                        {/* Upcoming Obligations for Selected Day */}
                        {billsForSelectedDate.length > 0 && (
                            <View style={styles.upcomingObligationsCard}>
                                <View style={styles.upcomingObligationsHeader}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                                        <Clock size={14} color={Colors.primary[600]} />
                                        <Text style={styles.upcomingObligationsTitle}>
                                            UPCOMING OBLIGATIONS ({billsForSelectedDate.length})
                                        </Text>
                                    </View>
                                    <TouchableOpacity onPress={() => router.push('/upcoming-bills')}>
                                        <Text style={styles.upcomingObligationsLink}>Manage →</Text>
                                    </TouchableOpacity>
                                </View>

                                {billsForSelectedDate.map(bill => (
                                    <View key={bill.id} style={styles.upcomingBillItem}>
                                        <View style={styles.upcomingBillIconBox}>
                                            <Text style={{ fontSize: 16 }}>{bill.icon || '📄'}</Text>
                                        </View>
                                        <View style={{ flex: 1, marginHorizontal: 10 }}>
                                            <Text style={styles.upcomingBillTitle} numberOfLines={1}>{bill.name}</Text>
                                            <Text style={styles.upcomingBillSub}>
                                                {bill.category} · {bill.recurrence ? bill.recurrence.toUpperCase() : 'ONCE'}
                                            </Text>
                                        </View>
                                        <View style={{ alignItems: 'flex-end' }}>
                                            <Text style={styles.upcomingBillAmount}>{formatCurrency(bill.amount)}</Text>
                                            <View style={[styles.upcomingStatusBadge, { backgroundColor: bill.status === 'overdue' ? '#FEE2E2' : '#EFF6FF' }]}>
                                                <Text style={[styles.upcomingStatusText, { color: bill.status === 'overdue' ? '#DC2626' : '#2563EB' }]}>
                                                    {bill.status === 'overdue' ? 'Overdue' : 'Due Today'}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        )}

                        {txsForSelectedDate.length > 0 ? (
                            <TransactionList
                                transactions={txsForSelectedDate}
                                showTitle={false}
                                limit={0}
                            />
                        ) : billsForSelectedDate.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Text style={styles.emptyText}>No transactions or obligations recorded for this day</Text>
                            </View>
                        ) : null}
                    </View>
                </View>
            </ScrollView>
        </SafeAreaView>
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
    headerCard: {
        margin: 16,
        borderRadius: 24,
        overflow: 'hidden',
        backgroundColor: Colors.white,
        ...Layout.shadows.md,
    },
    headerGradient: {
        padding: 24,
    },
    headerTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
    },
    headerSubtitle: {
        fontSize: Typography.size.xs,
        color: Colors.gray[500],
        fontFamily: Typography.family.medium,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    headerTitle: {
        fontSize: Typography.size.xl,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    calendarCircle: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: Colors.primary[50],
        justifyContent: 'center',
        alignItems: 'center',
    },
    monthSelector: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: Colors.gray[100],
        borderRadius: 16,
        padding: 4,
    },
    selectorBtn: {
        width: 36,
        height: 36,
        borderRadius: 12,
        backgroundColor: Colors.white,
        justifyContent: 'center',
        alignItems: 'center',
        ...Layout.shadows.sm,
    },
    monthDisplay: {
        paddingHorizontal: 12,
    },
    monthText: {
        fontSize: Typography.size.md,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    calendarWrapper: {
        marginHorizontal: 16,
        marginBottom: 16,
        backgroundColor: Colors.white,
        borderRadius: 24,
        padding: 16,
        ...Layout.shadows.sm,
    },
    summaryRow: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        gap: 12,
        marginBottom: 20,
    },
    summaryCard: {
        flex: 1,
        backgroundColor: Colors.white,
        borderRadius: 20,
        padding: 16,
        ...Layout.shadows.sm,
        borderWidth: 1,
        borderColor: Colors.gray[50],
    },
    summaryIndicator: {
        width: 24,
        height: 4,
        borderRadius: 2,
        marginBottom: 12,
    },
    summaryLabel: {
        fontSize: Typography.size.xs,
        color: Colors.gray[500],
        fontFamily: Typography.family.medium,
        marginBottom: 4,
    },
    summaryValue: {
        fontSize: Typography.size.lg,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    listSection: {
        paddingHorizontal: 16,
    },
    listHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    selectedDateText: {
        fontSize: Typography.size.lg,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    txCountText: {
        fontSize: Typography.size.sm,
        color: Colors.gray[500],
        fontFamily: Typography.family.medium,
        marginTop: 2,
    },
    incomePill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: Colors.success[50],
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 20,
        gap: 6,
    },
    incomePillText: {
        fontSize: Typography.size.xs,
        fontFamily: Typography.family.bold,
        color: Colors.success[600],
    },
    txListWrapper: {
        backgroundColor: Colors.gray[50],
        borderRadius: 24,
        padding: 4,
    },
    emptyState: {
        padding: 40,
        alignItems: 'center',
    },
    emptyText: {
        color: Colors.gray[400],
        fontStyle: 'italic',
        fontFamily: Typography.family.regular,
        fontSize: Typography.size.sm,
    },
    upcomingObligationsCard: {
        backgroundColor: Colors.white,
        borderRadius: Layout.radius.xl,
        padding: 14,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: Colors.gray[200],
        ...Layout.shadows.sm,
    },
    upcomingObligationsHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: Colors.gray[100],
    },
    upcomingObligationsTitle: {
        fontSize: 11,
        fontFamily: Typography.family.bold,
        color: Colors.gray[500],
        letterSpacing: 0.5,
    },
    upcomingObligationsLink: {
        fontSize: 11,
        fontFamily: Typography.family.bold,
        color: Colors.primary[600],
    },
    upcomingBillItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
    },
    upcomingBillIconBox: {
        width: 32,
        height: 32,
        borderRadius: 10,
        backgroundColor: Colors.gray[50],
        justifyContent: 'center',
        alignItems: 'center',
    },
    upcomingBillTitle: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    upcomingBillSub: {
        fontSize: 11,
        fontFamily: Typography.family.regular,
        color: Colors.gray[400],
        marginTop: 1,
    },
    upcomingBillAmount: {
        fontSize: Typography.size.sm,
        fontFamily: Typography.family.bold,
        color: Colors.gray[900],
    },
    upcomingStatusBadge: {
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
        marginTop: 2,
    },
    upcomingStatusText: {
        fontSize: 9,
        fontFamily: Typography.family.bold,
        textTransform: 'uppercase',
    },
});

export default function CalendarScreen() {
    return (
        <ErrorBoundary FallbackComponent={TabErrorFallback}>
            <CalendarContent />
        </ErrorBoundary>
    );
}
