import type {
  ExchangeRates,
  FinancialAccount,
  MonthlyBudget,
  MonthlyBudgetCategory,
  MovementRecord,
  PaymentRecord,
  SavingsGoal,
} from '../types/finance';
import {
  applyQuickMovementToAccount,
  diffDaysBetween,
  fromUsdToCurrency,
  roundCurrency,
  toUsdBalance,
  toUsdWithRates,
} from './debtEngine';

export interface BudgetCategoryTemplate {
  categoryKey: string;
  name: string;
  suggestedUsd: number;
  color: string;
  icon: string;
  includeDebtPayments?: boolean;
}

export const BUDGET_CATEGORY_PRESETS: BudgetCategoryTemplate[] = [
  { categoryKey: 'Comida', name: 'Comida y Mercado', suggestedUsd: 160, color: '#38BDF8', icon: 'utensils' },
  { categoryKey: 'Transporte', name: 'Transporte', suggestedUsd: 45, color: '#2DD4BF', icon: 'car' },
  { categoryKey: 'Servicios', name: 'Servicios y Datos', suggestedUsd: 50, color: '#FACC15', icon: 'bolt' },
  { categoryKey: 'Compras', name: 'Compras / POS', suggestedUsd: 65, color: '#F472B6', icon: 'bag' },
  { categoryKey: 'Salud', name: 'Salud y Farmacia', suggestedUsd: 40, color: '#34D399', icon: 'heart' },
  { categoryKey: 'Entretenimiento', name: 'Salidas / Ocio', suggestedUsd: 35, color: '#A78BFA', icon: 'sparkles' },
  {
    categoryKey: 'Cuotas',
    name: 'Cuotas y Financiamientos',
    suggestedUsd: 150,
    color: '#FB923C',
    icon: 'card',
    includeDebtPayments: true,
  },
];

export function formatMonthKey(year: number, monthIndex: number): string {
  const normalized = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const y = normalized.getFullYear();
  const m = String(normalized.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getPreviousMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return monthKey;
  }
  return formatMonthKey(y, m - 2);
}

export function normalizeCategoryKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export interface ComputedBudgetCategoryRow {
  category: MonthlyBudgetCategory;
  limitUsd: number;
  spentUsd: number;
  remainingUsd: number;
  percentUsed: number;
  status: 'ok' | 'alerta' | 'excedido';
  movementCount: number;
  matchingMovements: MovementRecord[];
  matchingPayments: PaymentRecord[];
}

export interface MonthlyBudgetSummary {
  monthKey: string;
  categories: ComputedBudgetCategoryRow[];
  totalLimitUsd: number;
  totalSpentUsd: number;
  totalRemainingUsd: number;
  overallPercent: number;
  unbudgetedMovements: MovementRecord[];
  unbudgetedSpentUsd: number;
}

export function computeMonthlyBudgetSummary(params: {
  budget: MonthlyBudget | null;
  movements: MovementRecord[];
  payments: PaymentRecord[];
  monthKey: string;
  exchangeRate?: number;
  rates?: Partial<ExchangeRates>;
}): MonthlyBudgetSummary {
  const { budget, movements, payments, monthKey, exchangeRate = 52, rates } = params;

  const monthExpenses = movements.filter(
    (m) => m.type === 'gasto' && m.date.startsWith(monthKey)
  );
  const monthPayments = payments.filter((p) => p.paidDate.startsWith(monthKey));

  if (!budget || budget.categories.length === 0) {
    const unbudgetedSpentUsd = roundCurrency(
      monthExpenses.reduce(
        (sum, m) => sum + toUsdWithRates(m.amount, m.currency, exchangeRate, rates),
        0
      )
    );
    return {
      monthKey,
      categories: [],
      totalLimitUsd: 0,
      totalSpentUsd: 0,
      totalRemainingUsd: 0,
      overallPercent: 0,
      unbudgetedMovements: monthExpenses,
      unbudgetedSpentUsd,
    };
  }

  const matchedMovementIds = new Set<string>();

  const rows: ComputedBudgetCategoryRow[] = budget.categories.map((cat) => {
    const catKeyNorm = normalizeCategoryKey(cat.categoryKey || cat.name);
    const catNameNorm = normalizeCategoryKey(cat.name);

    const matchingMovements = monthExpenses.filter((m) => {
      const mNorm = normalizeCategoryKey(m.category);
      const isMatch =
        mNorm === catKeyNorm ||
        mNorm === catNameNorm ||
        catNameNorm.includes(mNorm) ||
        mNorm.includes(catKeyNorm);
      if (isMatch) matchedMovementIds.add(m.id);
      return isMatch;
    });

    const matchingPayments = cat.includeDebtPayments ? monthPayments : [];

    const movUsd = matchingMovements.reduce(
      (sum, m) => sum + toUsdWithRates(m.amount, m.currency, exchangeRate, rates),
      0
    );
    const payUsd = matchingPayments.reduce(
      (sum, p) =>
        sum + toUsdBalance(p.amount, p.currency === 'VES' ? 'VES' : 'USD', exchangeRate),
      0
    );

    const spentUsd = roundCurrency(movUsd + payUsd);
    const limitUsd = toUsdBalance(cat.limitAmount, cat.currency, exchangeRate);
    const remainingUsd = roundCurrency(limitUsd - spentUsd);
    const percentUsed =
      limitUsd > 0 ? Math.min(999, Math.round((spentUsd / limitUsd) * 100)) : spentUsd > 0 ? 100 : 0;

    const status: 'ok' | 'alerta' | 'excedido' =
      spentUsd > limitUsd + 0.01 && limitUsd >= 0
        ? 'excedido'
        : percentUsed >= 80
          ? 'alerta'
          : 'ok';

    return {
      category: cat,
      limitUsd,
      spentUsd,
      remainingUsd,
      percentUsed,
      status,
      movementCount: matchingMovements.length + matchingPayments.length,
      matchingMovements,
      matchingPayments,
    };
  });

  const totalLimitUsd = roundCurrency(rows.reduce((sum, r) => sum + r.limitUsd, 0));
  const totalSpentUsd = roundCurrency(rows.reduce((sum, r) => sum + r.spentUsd, 0));
  const totalRemainingUsd = roundCurrency(totalLimitUsd - totalSpentUsd);
  const overallPercent =
    totalLimitUsd > 0 ? Math.min(999, Math.round((totalSpentUsd / totalLimitUsd) * 100)) : 0;

  const unbudgetedMovements = monthExpenses.filter((m) => !matchedMovementIds.has(m.id));
  const unbudgetedSpentUsd = roundCurrency(
    unbudgetedMovements.reduce(
      (sum, m) => sum + toUsdWithRates(m.amount, m.currency, exchangeRate, rates),
      0
    )
  );

  return {
    monthKey,
    categories: rows,
    totalLimitUsd,
    totalSpentUsd,
    totalRemainingUsd,
    overallPercent,
    unbudgetedMovements,
    unbudgetedSpentUsd,
  };
}

export function copyBudgetFromMonth(params: {
  sourceBudget: MonthlyBudget;
  targetMonthKey: string;
  userId: string;
  idGenerator?: (prefix: string) => string;
}): MonthlyBudget {
  const { sourceBudget, targetMonthKey, userId, idGenerator } = params;
  const makeId = idGenerator ?? ((prefix: string) => `${prefix}-${Date.now()}`);
  return {
    id: `budget-${targetMonthKey}`,
    userId,
    monthKey: targetMonthKey,
    categories: sourceBudget.categories.map((cat, idx) => ({
      ...cat,
      id: makeId(`bcat-${idx}`),
    })),
  };
}

export function findPreviousMonthBudget(
  budgets: MonthlyBudget[],
  targetMonthKey: string
): MonthlyBudget | null {
  const prevKey = getPreviousMonthKey(targetMonthKey);
  const exactPrev = budgets.find(
    (b) => b.monthKey === prevKey && b.categories.length > 0
  );
  if (exactPrev) return exactPrev;

  const priorBudgets = budgets
    .filter((b) => b.monthKey < targetMonthKey && b.categories.length > 0)
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  return priorBudgets[0] ?? null;
}

export interface GoalProgressInfo {
  savedUsd: number;
  targetUsd: number;
  remainingUsd: number;
  percent: number;
  daysLeft: number | null;
  suggestedMonthlyUsd: number | null;
  derivedStatus: 'activa' | 'completada' | 'cumplida';
}

export function computeGoalProgress(
  goal: SavingsGoal,
  todayStr: string,
  exchangeRate = 52
): GoalProgressInfo {
  const savedUsd = toUsdBalance(Math.max(0, goal.savedAmount), goal.currency, exchangeRate);
  const targetUsd = toUsdBalance(Math.max(0.01, goal.targetAmount), goal.currency, exchangeRate);
  const remainingUsd = roundCurrency(Math.max(0, targetUsd - savedUsd));
  const rawPercent = targetUsd > 0 ? (savedUsd / targetUsd) * 100 : 0;
  const percent = Math.min(100, Math.max(0, Math.round(rawPercent)));

  let daysLeft: number | null = null;
  let suggestedMonthlyUsd: number | null = null;

  if (goal.deadlineDate && /^\d{4}-\d{2}-\d{2}$/.test(goal.deadlineDate)) {
    daysLeft = diffDaysBetween(todayStr, goal.deadlineDate);
    if (remainingUsd > 0) {
      const monthsApprox = Math.max(1, daysLeft / 30);
      suggestedMonthlyUsd = roundCurrency(remainingUsd / monthsApprox);
    } else {
      suggestedMonthlyUsd = 0;
    }
  }

  const derivedStatus: 'activa' | 'completada' | 'cumplida' =
    goal.status === 'cumplida'
      ? 'cumplida'
      : savedUsd >= targetUsd - 0.01
        ? 'completada'
        : 'activa';

  return {
    savedUsd,
    targetUsd,
    remainingUsd,
    percent,
    daysLeft,
    suggestedMonthlyUsd,
    derivedStatus,
  };
}

export function applyGoalContribution(params: {
  goal: SavingsGoal;
  deltaAmount: number;
  deltaCurrency: 'USD' | 'VES';
  operation: 'deposito' | 'retiro';
  account?: FinancialAccount;
  exchangeRate?: number;
}): {
  updatedGoal: SavingsGoal;
  updatedAccount?: FinancialAccount;
  appliedInGoalCurrency: number;
} {
  const { goal, deltaAmount, deltaCurrency, operation, account, exchangeRate = 52 } = params;
  const usdVal = toUsdBalance(Math.max(0, deltaAmount), deltaCurrency, exchangeRate);
  const inGoalCurr = fromUsdToCurrency(usdVal, goal.currency, exchangeRate);

  const nextSaved =
    operation === 'deposito'
      ? roundCurrency(Math.max(0, goal.savedAmount + inGoalCurr))
      : roundCurrency(Math.max(0, goal.savedAmount - inGoalCurr));

  const nextStatus: SavingsGoal['status'] =
    goal.status === 'cumplida'
      ? nextSaved >= goal.targetAmount - 0.01
        ? 'cumplida'
        : 'activa'
      : nextSaved >= goal.targetAmount - 0.01
        ? 'completada'
        : 'activa';

  const updatedGoal: SavingsGoal = {
    ...goal,
    savedAmount: nextSaved,
    status: nextStatus,
  };

  let updatedAccount: FinancialAccount | undefined;
  if (account && deltaAmount > 0) {
    updatedAccount = applyQuickMovementToAccount(
      account,
      {
        type: operation === 'deposito' ? 'gasto' : 'ingreso',
        amount: deltaAmount,
        currency: deltaCurrency,
      },
      exchangeRate
    );
  }

  return {
    updatedGoal,
    updatedAccount,
    appliedInGoalCurrency: inGoalCurr,
  };
}
