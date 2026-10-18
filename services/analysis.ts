import { getDatabase, initDatabase } from './database';
import { startOfMonth, endOfMonth, startOfDay, endOfDay } from 'date-fns';

export interface CategoryTotal {
    category: string;
    total: number;
}

export interface SubcategoryTotal {
    subcategory: string;
    total: number;
    grandTotal?: number;
    monthlyAvg?: number;
    avgPerTx?: number;
}

export interface DailySpending {
    date: string;
    total: number;
}

export interface ExpenseDistribution {
    range: string;
    count: number;
    min: number;
    max: number;
}

const ensureDb = async () => {
    return await initDatabase();
};

export type DateFilter = Date | { start: Date, end: Date } | undefined;

export const getCategoryTotals = async (month?: DateFilter): Promise<CategoryTotal[]> => {
    const db = await ensureDb();
    let query = `SELECT category, SUM(amount) as total FROM transactions WHERE category != 'Income' AND category != 'Transfer' AND category != 'Debt/Credit'`;
    const params: any[] = [];

    if (month) {
        let start, end;
        if (month instanceof Date) {
            start = startOfMonth(month).toISOString();
            end = endOfMonth(month).toISOString();
        } else {
            start = startOfDay(month.start).toISOString();
            end = endOfDay(month.end).toISOString();
        }
        query += ` AND date >= ? AND date <= ?`;
        params.push(start, end);
    }

    query += ` GROUP BY category ORDER BY total DESC`;

    return await db.getAllAsync<CategoryTotal>(query, params);
};

export const getSubcategoryTotals = async (category: string, month?: DateFilter): Promise<SubcategoryTotal[]> => {
    const db = await ensureDb();
    
    // First query: selected period total
    let query1 = `SELECT subcategory, SUM(amount) as total FROM transactions WHERE category = ?`;
    const params1: any[] = [category];
    if (month) {
        let start, end;
        if (month instanceof Date) {
            start = startOfMonth(month).toISOString();
            end = endOfMonth(month).toISOString();
        } else {
            start = startOfDay(month.start).toISOString();
            end = endOfDay(month.end).toISOString();
        }
        query1 += ` AND date >= ? AND date <= ?`;
        params1.push(start, end);
    }
    query1 += ` GROUP BY subcategory`;
    
    const periodTotals = await db.getAllAsync<{subcategory: string, total: number}>(query1, params1);
    
    // Second query: all-time stats
    const allTimeQuery = `
        SELECT 
            subcategory, 
            SUM(amount) as grandTotal, 
            COUNT(*) as txCount,
            COUNT(DISTINCT substr(date, 1, 7)) as monthsActive
        FROM transactions 
        WHERE category = ?
        GROUP BY subcategory
    `;
    const allTimeStats = await db.getAllAsync<{subcategory: string, grandTotal: number, txCount: number, monthsActive: number}>(allTimeQuery, [category]);
    
    const allTimeMap = new Map(allTimeStats.map(s => [s.subcategory, s]));
    
    return periodTotals.map(p => {
        const stats = allTimeMap.get(p.subcategory);
        const grandTotal = stats?.grandTotal || p.total;
        const txCount = stats?.txCount || 1;
        const monthsActive = stats?.monthsActive || 1;
        
        return {
            subcategory: p.subcategory,
            total: p.total,
            grandTotal: grandTotal,
            monthlyAvg: grandTotal / (monthsActive > 0 ? monthsActive : 1),
            avgPerTx: grandTotal / (txCount > 0 ? txCount : 1)
        };
    }).sort((a, b) => b.total - a.total);
};

export const getDailySpendingTrend = async (month: Date): Promise<DailySpending[]> => {
    const db = await ensureDb();
    const start = startOfMonth(month).toISOString();
    const end = endOfMonth(month).toISOString();

    // SQLite substr to get YYYY-MM-DD from ISO string
    const query = `
        SELECT substr(date, 1, 10) as date, SUM(amount) as total 
        FROM transactions 
        WHERE category != 'Income' AND category != 'Transfer' AND category != 'Debt/Credit' AND date >= ? AND date <= ?
        GROUP BY substr(date, 1, 10)
        ORDER BY date ASC
    `;

    return await db.getAllAsync<DailySpending>(query, [start, end]);
};

export const getWeeklySpendingTrend = async (month: Date): Promise<{ week: string, total: number }[]> => {
    // Reusing the safe daily query and aggregating in JS to avoid platform-specific SQLite date function issues
    const db = await ensureDb();
    const start = startOfMonth(month).toISOString();
    const end = endOfMonth(month).toISOString();

    const query = `
        SELECT substr(date, 1, 10) as date, SUM(amount) as total 
        FROM transactions 
        WHERE category != 'Income' AND category != 'Transfer' AND category != 'Debt/Credit' AND date >= ? AND date <= ?
        GROUP BY substr(date, 1, 10)
        ORDER BY date ASC
    `;

    const dailyData = await db.getAllAsync<DailySpending>(query, [start, end]);

    // Aggregate by week (Simple 7-day blocks relative to start of month for "Week 1, Week 2...")
    const weeklyMap = new Map<string, number>();

    dailyData.forEach(day => {
        const dayOfMonth = parseInt(day.date.substring(8, 10), 10);
        const weekNum = Math.ceil(dayOfMonth / 7);
        // Handle edge case: 5th week usually has few days.
        const weekLabel = `W${weekNum}`;
        const currentTotal = weeklyMap.get(weekLabel) || 0;
        weeklyMap.set(weekLabel, currentTotal + day.total);
    });

    // Ensure we have entries for weeks that might have 0 expense if we want continuous?
    // User requirement: "Week 1, Week 2... "
    // Let's just return what we have, sorted.
    const result: { week: string, total: number }[] = [];
    // Assuming max 5 weeks
    for (let i = 1; i <= 5; i++) {
        const label = `W${i}`;
        if (weeklyMap.has(label)) {
            result.push({ week: label, total: weeklyMap.get(label)! });
        } else if (i <= 4) {
            // Optional: Fill gaps with 0? "Graph specs: X-axis Week labels".
            // It looks better if we fill gaps.
            result.push({ week: label, total: 0 });
        }
    }

    // Filter out Week 5 if empty and it's a short month or just no spend?
    // Actually, simple sorting of map entries is enough, but filling gaps is nicer.
    // Let's stick to the map keys to be safe and accurate to data.

    return result.filter(r => r.total > 0 || r.week !== 'W5');
};

export const getMonthlySpendingTrend = async (year: number): Promise<{ month: string, total: number }[]> => {
    const db = await ensureDb();
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;

    const query = `
        SELECT substr(date, 1, 7) as month, SUM(amount) as total
        FROM transactions
        WHERE category != 'Income' AND category != 'Transfer' AND category != 'Debt/Credit' AND date >= ? AND date <= ?
        GROUP BY substr(date, 1, 7)
        ORDER BY month ASC
    `;

    // Note: This returns YYYY-MM
    return await db.getAllAsync<{ month: string, total: number }>(query, [start, end]);
};



export interface MonthlyComparison {
    month: string;
    income: number;
    expense: number;
}

export const getMonthlyIncomeVsExpense = async (year: number): Promise<MonthlyComparison[]> => {
    const db = await ensureDb();
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;

    const query = `
        SELECT date, amount, category 
        FROM transactions 
        WHERE date >= ? AND date <= ? AND category != 'Transfer' AND category != 'Debt/Credit'
    `;
    const transactions = await db.getAllAsync<{ date: string, amount: number, category: string }>(query, [start, end]);

    const map = new Map<string, { income: number, expense: number }>();

    transactions.forEach(t => {
        const month = t.date.substring(0, 7);
        if (!map.has(month)) map.set(month, { income: 0, expense: 0 });

        const entry = map.get(month)!;
        if (t.category === 'Income') {
            entry.income += t.amount;
        } else {
            entry.expense += t.amount;
        }
    });

    const result: MonthlyComparison[] = [];
    for (let i = 1; i <= 12; i++) {
        const monthStr = `${year}-${i.toString().padStart(2, '0')}`;
        const data = map.get(monthStr) || { income: 0, expense: 0 };
        result.push({
            month: monthStr,
            income: data.income,
            expense: data.expense
        });
    }

    return result;
};

export const getDailyIncomeExpense = async (date: Date): Promise<{ income: number, expense: number }> => {
    const db = await ensureDb();
    const start = startOfDay(date).toISOString();
    const end = endOfDay(date).toISOString();

    const query = `
        SELECT category, SUM(amount) as total
        FROM transactions
        WHERE date >= ? AND date <= ? AND category != 'Transfer' AND category != 'Debt/Credit'
        GROUP BY CASE WHEN category = 'Income' THEN 'income' ELSE 'expense' END
    `;
    const _results = await db.getAllAsync<{ category: string, total: number }>(query, [start, end]);
    let income = 0;
    let expense = 0;
    // Note: The GROUP BY produces 'Income' vs original categories, but actually we grouped by the CASE result.
    // However, SQLite might return the original category column if we select it. 
    // To be safe, let's just do a simpler approach or sum manually from the transactions for accuracy without complex CASE.
    
    const safeQuery = `
        SELECT amount, category FROM transactions
        WHERE date >= ? AND date <= ? AND category != 'Transfer' AND category != 'Debt/Credit'
    `;
    const safeResults = await db.getAllAsync<{ amount: number, category: string }>(safeQuery, [start, end]);
    safeResults.forEach(r => {
        if (r.category === 'Income') income += r.amount;
        else expense += r.amount;
    });
    return { income, expense };
};

export const getWeeklyIncomeExpense = async (date: Date): Promise<{ income: number, expense: number }> => {
    const db = await ensureDb();
    // Monday to Sunday logic
    const dt = new Date(date);
    const day = dt.getDay();
    const diff = dt.getDate() - day + (day === 0 ? -6 : 1); // adjust when day is sunday
    const monday = new Date(dt.setDate(diff));
    const sunday = new Date(dt.setDate(diff + 6));
    
    const start = startOfDay(monday).toISOString();
    const end = endOfDay(sunday).toISOString();

    const safeQuery = `
        SELECT amount, category FROM transactions
        WHERE date >= ? AND date <= ? AND category != 'Transfer' AND category != 'Debt/Credit'
    `;
    const safeResults = await db.getAllAsync<{ amount: number, category: string }>(safeQuery, [start, end]);
    let income = 0;
    let expense = 0;
    safeResults.forEach(r => {
        if (r.category === 'Income') income += r.amount;
        else expense += r.amount;
    });
    return { income, expense };
};

export interface WeekDaySpending {
    dayLabel: string;
    dateStr: string;
    amount: number;
    isToday: boolean;
}

export const getWeekDailySpending = async (date: Date = new Date()): Promise<WeekDaySpending[]> => {
    const db = await ensureDb();
    const dt = new Date(date);
    const day = dt.getDay();
    const diff = dt.getDate() - day + (day === 0 ? -6 : 1); // Monday
    const monday = new Date(dt.setDate(diff));

    const start = startOfDay(monday).toISOString();
    const sunday = new Date(new Date(monday).setDate(monday.getDate() + 6));
    const end = endOfDay(sunday).toISOString();

    const query = `
        SELECT date, amount FROM transactions
        WHERE date >= ? AND date <= ? AND category != 'Income' AND category != 'Transfer' AND category != 'Debt/Credit'
    `;
    const results = await db.getAllAsync<{ date: string, amount: number }>(query, [start, end]);

    const dayTotals: Record<string, number> = {};
    results.forEach(r => {
        const dStr = typeof r.date === 'string' ? r.date.substring(0, 10) : new Date(r.date).toISOString().substring(0, 10);
        dayTotals[dStr] = (dayTotals[dStr] || 0) + r.amount;
    });

    const todayStr = new Date().toISOString().substring(0, 10);
    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const days: WeekDaySpending[] = [];

    for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        const dStr = d.toISOString().substring(0, 10);
        days.push({
            dayLabel: dayLabels[i],
            dateStr: dStr,
            amount: dayTotals[dStr] || 0,
            isToday: dStr === todayStr,
        });
    }

    return days;
};

export const getMonthlyIncomeExpense = async (date: Date): Promise<{ income: number, expense: number }> => {
    const db = await ensureDb();
    const start = startOfMonth(date).toISOString();
    const end = endOfMonth(date).toISOString();

    const safeQuery = `
        SELECT amount, category FROM transactions
        WHERE date >= ? AND date <= ? AND category != 'Transfer' AND category != 'Debt/Credit'
    `;
    const safeResults = await db.getAllAsync<{ amount: number, category: string }>(safeQuery, [start, end]);
    let income = 0;
    let expense = 0;
    safeResults.forEach(r => {
        if (r.category === 'Income') income += r.amount;
        else expense += r.amount;
    });
    return { income, expense };
};

export const getYearlyIncomeExpense = async (year: number): Promise<{ income: number, expense: number }> => {
    const db = await ensureDb();
    const start = `${year}-01-01T00:00:00.000Z`;
    const end = `${year}-12-31T23:59:59.999Z`;

    const safeQuery = `
        SELECT amount, category FROM transactions
        WHERE date >= ? AND date <= ? AND category != 'Transfer' AND category != 'Debt/Credit'
    `;
    const safeResults = await db.getAllAsync<{ amount: number, category: string }>(safeQuery, [start, end]);
    let income = 0;
    let expense = 0;
    safeResults.forEach(r => {
        if (r.category === 'Income') income += r.amount;
        else expense += r.amount;
    });
    return { income, expense };
};

export interface MonthlyCategoryTotal {
    month: string;
    category: string;
    total: number;
}

export const getExpenseDistribution = async (month?: DateFilter): Promise<ExpenseDistribution[]> => {
    const db = await ensureDb();
    let query = `SELECT amount FROM transactions WHERE category != 'Income' AND category != 'Transfer' AND category != 'Debt/Credit'`;
    const params: any[] = [];

    if (month) {
        let start, end;
        if (month instanceof Date) {
            start = startOfMonth(month).toISOString();
            end = endOfMonth(month).toISOString();
        } else {
            start = startOfDay(month.start).toISOString();
            end = endOfDay(month.end).toISOString();
        }
        query += ` AND date >= ? AND date <= ?`;
        params.push(start, end);
    }

    const txs = await db.getAllAsync<{ amount: number }>(query, params);

    const buckets = [
        { range: '₹0-500', min: 0, max: 500, count: 0 },
        { range: '₹500-1K', min: 501, max: 1000, count: 0 },
        { range: '₹1K-5K', min: 1001, max: 5000, count: 0 },
        { range: '₹5K-10K', min: 5001, max: 10000, count: 0 },
        { range: '₹10K+', min: 10001, max: Infinity, count: 0 },
    ];

    txs.forEach(tx => {
        for (const bucket of buckets) {
            if (tx.amount >= bucket.min && tx.amount <= bucket.max) {
                bucket.count++;
                break;
            }
        }
    });

    return buckets.filter(b => b.count > 0);
};

export const getMonthlyCategoryTrend = async (year: number): Promise<MonthlyCategoryTotal[]> => {
    const db = await ensureDb();
    const start = `${year}-01-01`;
    const end = `${year}-12-31`;

    const query = `
        SELECT substr(date, 1, 7) as month, category, SUM(amount) as total
        FROM transactions
        WHERE category != 'Income' AND category != 'Transfer' AND category != 'Debt/Credit' AND date >= ? AND date <= ?
        GROUP BY substr(date, 1, 7), category
        ORDER BY month ASC
    `;

    return await db.getAllAsync<MonthlyCategoryTotal>(query, [start, end]);
};

export const getMonthlyTrendInRange = async (start: Date, end: Date): Promise<{ month: string, total: number }[]> => {
    const db = await ensureDb();
    const query = `
        SELECT substr(date, 1, 7) as month, SUM(amount) as total
        FROM transactions
        WHERE category != 'Income' AND category != 'Transfer' AND category != 'Debt/Credit' AND date >= ? AND date <= ?
        GROUP BY substr(date, 1, 7)
        ORDER BY month ASC
    `;

    return await db.getAllAsync<{ month: string, total: number }>(query, [start.toISOString(), end.toISOString()]);
};
