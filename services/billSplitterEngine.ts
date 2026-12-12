/**
 * services/billSplitterEngine.ts
 * Pure calculation engine for bill splitting with integer paise precision.
 * Zero floating-point drift, zero external dependencies.
 */

/** Convert rupees (float) -> paise (integer) */
export const toPaise = (rupees: number): number => Math.round((Number(rupees) || 0) * 100);

/** Convert paise (integer) -> formatted rupee string (e.g. ₹1,250 or ₹1,250.50) */
export const formatPaise = (paise: number): string => {
  const isNeg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = abs / 100;
  const s = rupees.toLocaleString('en-IN', {
    minimumFractionDigits: abs % 100 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${isNeg ? '-' : ''}₹${s}`;
};

export interface PayerShare {
  memberId: number;
  amount: number; // in paise
}

export interface MemberWeight {
  memberId: number;
  weight: number; // positive integer weight (e.g. 1 = one share)
}

/**
 * Allocate `totalPaise` among members by integer weights.
 * Remainder is distributed to members with largest fractional parts.
 * Guarantees that sum(result) === totalPaise exactly.
 */
export const allocate = (
  totalPaise: number,
  weights: Record<number, number>
): Record<number, number> => {
  const roundedTotal = Math.round(totalPaise);
  if (roundedTotal <= 0) return {};

  const ids = Object.keys(weights)
    .map(Number)
    .filter(k => (weights[k] || 0) > 0);
  const totalWeight = ids.reduce((acc, k) => acc + weights[k], 0);

  if (totalWeight <= 0 || ids.length === 0) return {};

  const raw = ids.map(k => ({
    k,
    v: (roundedTotal * weights[k]) / totalWeight,
  }));

  const out: Record<number, number> = {};
  let used = 0;

  raw.forEach(r => {
    out[r.k] = Math.floor(r.v);
    used += out[r.k];
  });

  // Distribute any remainder (in paise) to members with largest fractional parts
  const remainder = roundedTotal - used;
  if (remainder > 0) {
    raw.sort((a, b) => (b.v % 1) - (a.v % 1));
    for (let i = 0; i < remainder; i++) {
      const targetId = raw[i % raw.length].k;
      out[targetId] = (out[targetId] || 0) + 1;
    }
  }

  return out;
};

export interface BalancePaise {
  memberId: number;
  memberName: string;
  netPaise: number;       // +ve = receives, -ve = owes
  paidPaise: number;
  sharePaise: number;
}

export interface SettlementPaise {
  fromId: number;
  fromName: string;
  toId: number;
  toName: string;
  amountPaise: number;
}

/**
 * Calculate net balances from expenses and settlement payments.
 * All amounts handled in integer paise.
 */
export const calcBalances = (
  members: { id: number; name: string }[],
  expenses: {
    paidPaise: Record<number, number>;   // who paid what
    sharesPaise: Record<number, number>; // who owes what
  }[],
  payments: {
    fromId: number;
    toId: number;
    amountPaise: number;
  }[]
): BalancePaise[] => {
  const paid: Record<number, number> = {};
  const share: Record<number, number> = {};

  members.forEach(m => {
    paid[m.id] = 0;
    share[m.id] = 0;
  });

  expenses.forEach(e => {
    for (const k in e.paidPaise) {
      const id = Number(k);
      paid[id] = (paid[id] || 0) + (e.paidPaise[id] || 0);
    }
    for (const k in e.sharesPaise) {
      const id = Number(k);
      share[id] = (share[id] || 0) + (e.sharesPaise[id] || 0);
    }
  });

  payments.forEach(p => {
    paid[p.fromId] = (paid[p.fromId] || 0) + (p.amountPaise || 0);
    share[p.toId] = (share[p.toId] || 0) + (p.amountPaise || 0);
  });

  return members.map(m => {
    const p = paid[m.id] || 0;
    const s = share[m.id] || 0;
    return {
      memberId: m.id,
      memberName: m.name,
      paidPaise: p,
      sharePaise: s,
      netPaise: p - s,
    };
  });
};

/**
 * Greedy debt simplification algorithm.
 * Computes minimum transactions required to settle all debts.
 */
export const simplifyDebts = (balances: BalancePaise[]): SettlementPaise[] => {
  const creditors = balances.filter(b => b.netPaise > 0).map(b => ({ ...b }));
  const debtors = balances.filter(b => b.netPaise < 0).map(b => ({ ...b }));

  creditors.sort((a, b) => b.netPaise - a.netPaise); // largest creditor first
  debtors.sort((a, b) => a.netPaise - b.netPaise);   // most negative debtor first

  const out: SettlementPaise[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const amount = Math.min(-debtor.netPaise, creditor.netPaise);

    if (amount > 0) {
      out.push({
        fromId: debtor.memberId,
        fromName: debtor.memberName,
        toId: creditor.memberId,
        toName: creditor.memberName,
        amountPaise: amount,
      });
    }

    debtor.netPaise += amount;
    creditor.netPaise -= amount;

    if (Math.abs(debtor.netPaise) === 0) i++;
    if (creditor.netPaise === 0) j++;
  }

  return out;
};

/** Expense categories identical to Panku standard */
export const EXPENSE_CATEGORIES = [
  { id: 'food',   emoji: '🍛', label: 'Food' },
  { id: 'travel', emoji: '⛽', label: 'Travel' },
  { id: 'stay',   emoji: '🏡', label: 'Stay' },
  { id: 'fun',    emoji: '🎟️', label: 'Fun' },
  { id: 'shop',   emoji: '🛒', label: 'Shopping' },
  { id: 'bills',  emoji: '💡', label: 'Bills' },
  { id: 'other',  emoji: '🧾', label: 'Other' },
] as const;

export type ExpenseCategoryId = typeof EXPENSE_CATEGORIES[number]['id'];

export const getCategoryById = (id: string) => {
  const found = EXPENSE_CATEGORIES.find(c => c.id === id);
  return found ?? EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
};

/**
 * Auto-guess category from expense title (smart regex keyword matching).
 */
export const guessCategoryFromTitle = (title: string): ExpenseCategoryId => {
  const d = title.toLowerCase();
  if (/food|lunch|dinner|breakfast|biryani|tea|chai|coffee|snack|meal|hotel|restaurant|juice|fish|beef|pizza|burger|cafe|swiggy|zomato/.test(d)) return 'food';
  if (/fuel|petrol|diesel|taxi|cab|auto|bus|train|flight|toll|parking|ride|uber|ola|rapido/.test(d)) return 'travel';
  if (/stay|homestay|resort|room|rent|airbnb|cottage|hostel|villa|hotel stay/.test(d)) return 'stay';
  if (/ticket|entry|safari|movie|game|trek|park|event|show|bowling|club|pub/.test(d)) return 'fun';
  if (/grocer|shop|market|supermarket|mall|store|clothing|clothes|mart|amazon|flipkart/.test(d)) return 'shop';
  if (/bill|electric|electricity|wifi|water|gas|cylinder|recharge|internet|broadband|maid|maintenance/.test(d)) return 'bills';
  return 'other';
};

/** Curated emojis for group icons */
export const GROUP_EMOJIS = [
  '🏞️','🏖️','🏔️','🏕️','🌍','✈️',
  '🏠','🏡','🎉','🎊','🎭','🎪',
  '🍕','🍻','☕','🎮','🏋️','🚗',
  '💼','👨‍👩‍👧','👫','🤝','💰','🧾',
];
