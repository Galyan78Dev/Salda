import type {
  DebtItem,
  ExchangeRates,
  FinancialAccount,
  MovementRecord,
  PaydaySchedule,
  PaymentRecord,
  RecurringExpense,
} from '../types/finance';
import {
  daysInMonth,
  generatePendingInstallments,
  roundCurrency,
  toUsdBalance,
  toUsdWithRates,
  type PaydayOccurrence,
} from './debtEngine';
import { generatePaydaysForMonth } from './calendarEngine';
import { generateRecurringForMonth } from './recurringEngine';
import {
  buildCollectedOccurrenceIdSet,
  type EarlyPaydayCollection,
} from './earlyPayday';

export type MonthCoverageStatus = 'sobra' | 'justo' | 'falta';

export interface MonthlyBalanceSummary {
  /** Real liquid money across non-credit-card accounts right now (USD). */
  liquidTodayUsd: number;
  /** Scheduled paydays still remaining this month (excluding past & early-collected). */
  pendingIncomeMonthUsd: number;
  pendingIncomeCount: number;
  nextPendingPayday: PaydayOccurrence | null;
  /** Unpaid debt installments due by end of current month (including overdue). */
  pendingDebtsMonthUsd: number;
  pendingDebtsCount: number;
  /** Unpaid recurring expenses due in current month. */
  pendingRecurringsMonthUsd: number;
  pendingRecurringsCount: number;
  /** pendingDebtsMonthUsd + pendingRecurringsMonthUsd */
  pendingObligationsMonthUsd: number;
  /** liquidTodayUsd + pendingIncomeMonthUsd - pendingObligationsMonthUsd (no double counting). */
  projectedMonthEndUsd: number;
  monthStatus: MonthCoverageStatus;
  /** Informational only: real income movements logged this month (includes extra $30 & early paydays). */
  receivedThisMonthUsd: number;
  /** Informational only: real expense movements + debt payments logged this month. */
  spentThisMonthUsd: number;
  /** Informational only: total active debt remaining across ALL months. */
  totalDebtRemainingUsd: number;
  activeDebtsCount: number;
  monthNameLabel: string;
}

const SPANISH_MONTHS_LOWER = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export function computeMonthlyBalanceSummary(params: {
  accounts: FinancialAccount[];
  debts: DebtItem[];
  paydays: PaydaySchedule[];
  movements: MovementRecord[];
  payments: PaymentRecord[];
  recurrings: RecurringExpense[];
  earlyCollections?: EarlyPaydayCollection[];
  todayStr: string;
  exchangeRate: number;
  rates?: Partial<ExchangeRates>;
}): MonthlyBalanceSummary {
  const {
    accounts,
    debts,
    paydays,
    movements,
    payments,
    recurrings,
    earlyCollections = [],
    todayStr,
    exchangeRate,
    rates,
  } = params;

  const [yStr, mStr] = todayStr.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthIndex = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}-`;
  const monthEndStr = `${monthPrefix}${String(daysInMonth(year, monthIndex)).padStart(2, '0')}`;
  const monthNameLabel = SPANISH_MONTHS_LOWER[monthIndex] ?? 'mes';

  // 1) Real liquid money across non-credit-card accounts right now
  const liquidTodayUsd = roundCurrency(
    accounts
      .filter((a) => a.kind !== 'tarjeta_credito')
      .reduce((sum, a) => sum + toUsdBalance(a.balance, a.currency, exchangeRate), 0)
  );

  // 2) Remaining scheduled paydays in current month (exclude past & early-collected)
  const collectedIds = buildCollectedOccurrenceIdSet(earlyCollections);
  const monthPaydays = generatePaydaysForMonth(paydays, year, monthIndex);
  const pendingPaydays = monthPaydays.filter(
    (occ) => occ.date >= todayStr && !collectedIds.has(occ.id)
  );
  const pendingIncomeMonthUsd = roundCurrency(
    pendingPaydays.reduce((sum, p) => sum + Math.max(0, p.amount), 0)
  );

  // 3) Unpaid debt installments due by end of current month (includes overdue)
  const activeDebts = debts.filter((d) => d.status === 'activa' && d.remainingAmount > 0);
  const allInstallments = generatePendingInstallments(
    activeDebts,
    todayStr,
    3,
    accounts,
    exchangeRate
  );
  const monthInstallments = allInstallments.filter((inst) => inst.dueDate <= monthEndStr);
  const pendingDebtsMonthUsd = roundCurrency(
    monthInstallments.reduce((sum, i) => sum + Math.max(0, i.amount), 0)
  );

  // 4) Unpaid recurring expenses due in current month
  const monthRecurrings = generateRecurringForMonth(
    recurrings,
    year,
    monthIndex,
    todayStr,
    exchangeRate,
    rates
  );
  const unpaidRecurrings = monthRecurrings.filter((r) => !r.isPaid);
  const pendingRecurringsMonthUsd = roundCurrency(
    unpaidRecurrings.reduce((sum, r) => sum + Math.max(0, r.amountUsd), 0)
  );

  const pendingObligationsMonthUsd = roundCurrency(
    pendingDebtsMonthUsd + pendingRecurringsMonthUsd
  );

  // 5) Month-end projection without double counting
  const projectedMonthEndUsd = roundCurrency(
    liquidTodayUsd + pendingIncomeMonthUsd - pendingObligationsMonthUsd
  );

  const cushionThreshold = Math.max(25, pendingObligationsMonthUsd * 0.1);
  const monthStatus: MonthCoverageStatus =
    projectedMonthEndUsd < 0
      ? 'falta'
      : projectedMonthEndUsd >= cushionThreshold
        ? 'sobra'
        : 'justo';

  // 6) Informational month-to-date inflows & outflows (never double-counted into projection)
  const receivedThisMonthUsd = roundCurrency(
    movements
      .filter((m) => m.type === 'ingreso' && m.date.startsWith(monthPrefix))
      .reduce((sum, m) => sum + toUsdWithRates(m.amount, m.currency, exchangeRate, rates), 0)
  );

  const expenseMovementsUsd = movements
    .filter((m) => m.type === 'gasto' && m.date.startsWith(monthPrefix))
    .reduce((sum, m) => sum + toUsdWithRates(m.amount, m.currency, exchangeRate, rates), 0);
  const debtPaymentsUsd = payments
    .filter((p) => p.paidDate.startsWith(monthPrefix))
    .reduce(
      (sum, p) => sum + toUsdBalance(p.amount, p.currency === 'VES' ? 'VES' : 'USD', exchangeRate),
      0
    );
  const spentThisMonthUsd = roundCurrency(expenseMovementsUsd + debtPaymentsUsd);

  // 7) Total long-term remaining debt (reference only)
  const totalDebtRemainingUsd = roundCurrency(
    activeDebts.reduce(
      (sum, d) => sum + toUsdBalance(d.remainingAmount, d.currency === 'VES' ? 'VES' : 'USD', exchangeRate),
      0
    )
  );

  return {
    liquidTodayUsd,
    pendingIncomeMonthUsd,
    pendingIncomeCount: pendingPaydays.length,
    nextPendingPayday: pendingPaydays[0] ?? null,
    pendingDebtsMonthUsd,
    pendingDebtsCount: monthInstallments.length,
    pendingRecurringsMonthUsd,
    pendingRecurringsCount: unpaidRecurrings.length,
    pendingObligationsMonthUsd,
    projectedMonthEndUsd,
    monthStatus,
    receivedThisMonthUsd,
    spentThisMonthUsd,
    totalDebtRemainingUsd,
    activeDebtsCount: activeDebts.length,
    monthNameLabel,
  };
}
