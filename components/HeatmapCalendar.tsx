import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, getDay } from 'date-fns';
import { Colors } from '../constants/Theme';
import { Transaction } from '../services/database';

interface HeatmapCalendarProps {
    month: Date;
    transactions: Transaction[];
    onDayPress: (date: Date) => void;
    selectedDate: Date;
    upcomingBills?: Array<{ due_date: string; amount?: number; name?: string; status?: string }>;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const HeatmapCalendar: React.FC<HeatmapCalendarProps> = ({ 
    month, 
    transactions, 
    onDayPress, 
    selectedDate,
    upcomingBills = [],
}) => {

    // 1. Calculate Daily Totals & Max Spend
    const { dailyMap, maxSpend } = useMemo(() => {
        const map = new Map<string, number>();
        let max = 0;

        transactions.forEach(t => {
            const isExpense = t.type === 'expense'
                || (!t.type && t.category !== 'Income' && t.category !== 'Transfer' && t.category !== 'Debt/Credit');
            if (!isExpense) return;
            const key = format(new Date(t.date), 'yyyy-MM-dd');
            const newTotal = (map.get(key) || 0) + t.amount;
            map.set(key, newTotal);
            if (newTotal > max) max = newTotal;
        });

        return { dailyMap: map, maxSpend: max };
    }, [transactions]);

    // 2. Upcoming Bills Map
    const upcomingMap = useMemo(() => {
        const map = new Map<string, number>();
        if (!upcomingBills) return map;
        upcomingBills.forEach(b => {
            if (!b.due_date) return;
            const key = b.due_date.slice(0, 10);
            map.set(key, (map.get(key) || 0) + 1);
        });
        return map;
    }, [upcomingBills]);

    // 3. Generate Week Rows (7 columns per row)
    const weeks = useMemo(() => {
        const start = startOfMonth(month);
        const end = endOfMonth(month);
        const daysInMonth = eachDayOfInterval({ start, end });
        const startDayIndex = getDay(start); // 0 = Sunday, 1 = Monday, ..., 6 = Saturday

        const cells: (Date | null)[] = [];
        for (let i = 0; i < startDayIndex; i++) {
            cells.push(null);
        }
        for (const day of daysInMonth) {
            cells.push(day);
        }
        const remainder = cells.length % 7;
        if (remainder !== 0) {
            const trailing = 7 - remainder;
            for (let i = 0; i < trailing; i++) {
                cells.push(null);
            }
        }

        const rows: (Date | null)[][] = [];
        for (let i = 0; i < cells.length; i += 7) {
            rows.push(cells.slice(i, i + 7));
        }
        return rows;
    }, [month]);

    // 4. Get Color Intensity
    const getIntensityColor = (date: Date) => {
        const key = format(date, 'yyyy-MM-dd');
        const amount = dailyMap.get(key) || 0;

        if (amount === 0) return Colors.gray[100]; // No spend

        const intensity = maxSpend > 0 ? amount / maxSpend : 0;

        // Interpolate between light and dark brand color
        // Simple distinct levels for better readability on small screens
        if (intensity > 0.8) return Colors.primary[900];
        if (intensity > 0.6) return Colors.primary[700];
        if (intensity > 0.4) return Colors.primary[500];
        if (intensity > 0.2) return Colors.primary[300];
        return Colors.primary[100];
    };

    const isSelected = (date: Date) => isSameDay(date, selectedDate);

    return (
        <View style={styles.container}>
            {/* Weekday Header Row */}
            <View style={styles.weekdayRow}>
                {WEEKDAYS.map((d, i) => (
                    <View key={i} style={styles.colContainer}>
                        <Text style={styles.dayLabel}>{d}</Text>
                    </View>
                ))}
            </View>

            {/* Calendar Weeks */}
            {weeks.map((week, wIdx) => (
                <View key={`week-${wIdx}`} style={styles.weekRow}>
                    {week.map((day, dIdx) => {
                        if (!day) {
                            return <View key={`empty-${wIdx}-${dIdx}`} style={styles.colContainer} />;
                        }

                        const dayKey = format(day, 'yyyy-MM-dd');
                        const hasUpcoming = (upcomingMap.get(dayKey) || 0) > 0;
                        const isDarkCell = ((dailyMap.get(dayKey) || 0) / (maxSpend || 1)) > 0.4;
                        const isDaySelected = isSelected(day);

                        return (
                            <View key={dayKey} style={styles.colContainer}>
                                <TouchableOpacity
                                    style={[
                                        styles.cell,
                                        { backgroundColor: getIntensityColor(day) },
                                        isDaySelected && styles.selectedCell,
                                    ]}
                                    onPress={() => onDayPress(day)}
                                    activeOpacity={0.7}
                                >
                                    <Text
                                        style={[
                                            styles.dayText,
                                            isDaySelected && styles.selectedDayText,
                                            dailyMap.get(dayKey) ? { color: Colors.gray[900] } : { color: Colors.gray[400] },
                                            isDarkCell && { color: 'white' },
                                        ]}
                                    >
                                        {format(day, 'd')}
                                    </Text>

                                    {hasUpcoming && (
                                        <View
                                            style={[
                                                styles.upcomingDot,
                                                isDarkCell && { backgroundColor: '#38BDF8' },
                                            ]}
                                        />
                                    )}
                                </TouchableOpacity>
                            </View>
                        );
                    })}
                </View>
            ))}

            <View style={styles.legend}>
                <View style={styles.upcomingLegendItem}>
                    <View style={styles.upcomingDotSample} />
                    <Text style={styles.legendLabel}>Upcoming</Text>
                </View>

                <Text style={styles.legendLabel}>Less</Text>
                <View style={[styles.legendDot, { backgroundColor: Colors.primary[100] }]} />
                <View style={[styles.legendDot, { backgroundColor: Colors.primary[300] }]} />
                <View style={[styles.legendDot, { backgroundColor: Colors.primary[500] }]} />
                <View style={[styles.legendDot, { backgroundColor: Colors.primary[700] }]} />
                <View style={[styles.legendDot, { backgroundColor: Colors.primary[900] }]} />
                <Text style={styles.legendLabel}>More</Text>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginBottom: 20,
    },
    weekdayRow: {
        flexDirection: 'row',
        marginBottom: 8,
    },
    weekRow: {
        flexDirection: 'row',
        marginBottom: 4,
    },
    colContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 2,
    },
    dayLabel: {
        textAlign: 'center',
        color: Colors.gray[500],
        fontSize: 12,
        fontWeight: '600',
    },
    cell: {
        width: '100%',
        aspectRatio: 1.15,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 8,
        borderWidth: 2,
        borderColor: 'transparent',
    },
    selectedCell: {
        borderColor: Colors.warning[500],
        transform: [{ scale: 1.06 }],
        zIndex: 1,
    },
    dayText: {
        fontSize: 12,
        fontWeight: '600',
    },
    selectedDayText: {
        fontWeight: '800',
    },
    upcomingDot: {
        position: 'absolute',
        bottom: 3,
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: Colors.primary[600],
    },
    legend: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 10,
        paddingHorizontal: 8,
    },
    upcomingLegendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 'auto',
        gap: 5,
    },
    upcomingDotSample: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: Colors.primary[600],
    },
    legendDot: {
        width: 12,
        height: 12,
        borderRadius: 4,
        marginHorizontal: 2,
    },
    legendLabel: {
        fontSize: 10,
        color: Colors.gray[500],
        marginHorizontal: 4,
    },
});
