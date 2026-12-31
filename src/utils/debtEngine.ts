import type {
  AiAnalysisReminder,
  CurrencyCode,
  CustomAppIcon,
  CustomFinancingApp,
  DebtItem,
  DebtProvider,
  ExchangeRates,
  FinancialAccount,
  MovementRecord,
  PaydaySchedule,
  PaymentFrequency,
  PaymentRecord,
  PayoffStrategy,
} from '../types/finance';

export interface ProviderPreset {
  provider: DebtProvider;
  label: string;
  defaultInitialPercent: number;
  defaultInstallments: number;
  defaultFrequency: PaymentFrequency;
  defaultApr: number;
  description: string;
}

export const PROVIDER_PRESETS: Record<DebtProvider, ProviderPreset> = {
  cashea: {
    provider: 'cashea',
    label: 'Cashea',
    defaultInitialPercent: 40,
    defaultInstallments: 3,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    description: 'Inicial típica 40% + 3 cuotas quincenales sin interés',
  },
  krece: {
    provider: 'krece',
    label: 'Krece',
    defaultInitialPercent: 35,
    defaultInstallments: 6,
    defaultFrequency: 'quincenal',
    defaultApr: 12,
    description: 'Inicial 35% + cuotas quincenales programadas',
  },
  ubii: {
    provider: 'ubii',
    label: 'UBII Crédito',
    defaultInitialPercent: 0,
    defaultInstallments: 6,
    defaultFrequency: 'quincenal',
    defaultApr: 18,
    description: 'Línea de crédito UBII en cuotas fijas',
  },
  tarjeta_credito: {
    provider: 'tarjeta_credito',
    label: 'Tarjeta de Crédito',
    defaultInitialPercent: 0,
    defaultInstallments: 6,
    defaultFrequency: 'mensual',
    defaultApr: 36,
    description: 'Saldo rotativo mensual con fecha de corte y pago',
  },
  prestamo: {
    provider: 'prestamo',
    label: 'Préstamo Personal',
    defaultInitialPercent: 0,
    defaultInstallments: 12,
    defaultFrequency: 'mensual',
    defaultApr: 15,
    description: 'Cuotas mensuales fijas',
  },
  otro: {
    provider: 'otro',
    label: 'Otro Financiamiento',
    defaultInitialPercent: 0,
    defaultInstallments: 4,
    defaultFrequency: 'mensual',
    defaultApr: 0,
    description: 'Acuerdo personalizado sin o con interés',
  },
};

export function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function parseLocalDate(dateStr: string): Date {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
}

export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function daysInMonth(year: number, monthIndex: number): number {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function clampDateToMonth(year: number, monthIndex: number, day: number): Date {
  const normalized = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const normYear = normalized.getFullYear();
  const normMonth = normalized.getMonth();
  const maxDay = daysInMonth(normYear, normMonth);
  const clampedDay = Math.min(Math.max(1, Math.round(day)), maxDay);
  return new Date(normYear, normMonth, clampedDay, 12, 0, 0, 0);
}

export function addPeriodToDate(dateStr: string, frequency: PaymentFrequency, steps = 1): string {
  const date = parseLocalDate(dateStr);
  if (frequency === 'semanal') {
    date.setDate(date.getDate() + 7 * steps);
  } else if (frequency === 'quincenal') {
    date.setDate(date.getDate() + 14 * steps);
  } else {
    const targetDay = date.getDate();
    date.setMonth(date.getMonth() + steps);
    // Clamp month-end overflow (e.g., Jan 31 -> Feb 28)
    if (date.getDate() < targetDay) {
      date.setDate(0);
    }
  }
  return formatLocalDate(date);
}

export function addBillingCycleDueDate(baseDateStr: string, dueDay: number, steps = 1): string {
  const base = parseLocalDate(baseDateStr);
  return formatLocalDate(clampDateToMonth(base.getFullYear(), base.getMonth() + steps, dueDay));
}

export interface BillingCycleInfo {
  statementCloseDate: string;
  firstDueDate: string;
  rolledToNextCycle: boolean;
  gracePeriodDays: number;
}

export function calculateCreditCardCycle(
  purchaseDateStr: string,
  cutoffDay: number,
  dueDay: number
): BillingCycleInfo {
  const purchase = parseLocalDate(purchaseDateStr);
  const y = purchase.getFullYear();
  const m = purchase.getMonth();
  const d = purchase.getDate();

  const safeCutoff = Math.min(31, Math.max(1, Math.round(cutoffDay || 18)));
  const safeDue = Math.min(31, Math.max(1, Math.round(dueDay || 28)));

  const cutoffThisMonth = Math.min(safeCutoff, daysInMonth(y, m));
  const rolledToNextCycle = d > cutoffThisMonth;

  const closeDate = rolledToNextCycle
    ? clampDateToMonth(y, m + 1, safeCutoff)
    : clampDateToMonth(y, m, safeCutoff);

  // If dueDay > cutoffDay (e.g., cut 18, due 28), payment falls in the same month as statement close.
  // If dueDay <= cutoffDay (e.g., cut 25, due 10), payment falls in the following month.
  const dueMonthOffset = safeDue > safeCutoff ? 0 : 1;
  const firstDue = clampDateToMonth(
    closeDate.getFullYear(),
    closeDate.getMonth() + dueMonthOffset,
    safeDue
  );

  const statementCloseDate = formatLocalDate(closeDate);
  const firstDueDate = formatLocalDate(firstDue);

  return {
    statementCloseDate,
    firstDueDate,
    rolledToNextCycle,
    gracePeriodDays: diffDaysBetween(purchaseDateStr, firstDueDate),
  };
}

export function diffDaysBetween(fromDateStr: string, toDateStr: string): number {
  const from = parseLocalDate(fromDateStr);
  const to = parseLocalDate(toDateStr);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

export function getPeriodicRate(interestRateApr: number, frequency: PaymentFrequency): number {
  if (interestRateApr <= 0) return 0;
  const annualRate = interestRateApr / 100;
  if (frequency === 'semanal') return annualRate / 52;
  if (frequency === 'quincenal') return annualRate / 26;
  return annualRate / 12;
}

export interface AmortizationRow {
  installmentNumber: number;
  dueDate: string;
  paymentAmount: number;
  principalAmount: number;
  interestAmount: number;
  remainingBalance: number;
}

export function buildAmortizationSchedule(params: {
  financedPrincipal: number;
  totalInstallments: number;
  interestRateApr: number;
  frequency: PaymentFrequency;
  firstDueDate: string;
  dueDay?: number;
}): {
  installmentAmount: number;
  totalWithInterest: number;
  totalInterest: number;
  rows: AmortizationRow[];
} {
  const principal = Math.max(0, roundCurrency(params.financedPrincipal));
  const n = Math.max(1, Math.round(params.totalInstallments));
  const r = getPeriodicRate(Math.max(0, params.interestRateApr), params.frequency);
  const useBillingDay = typeof params.dueDay === 'number' && params.dueDay > 0;

  if (principal <= 0) {
    return {
      installmentAmount: 0,
      totalWithInterest: 0,
      totalInterest: 0,
      rows: [],
    };
  }

  const rows: AmortizationRow[] = [];
  let balance = principal;
  let totalInterest = 0;
  let totalWithInterest = 0;

  const basePmt =
    r === 0
      ? roundCurrency(principal / n)
      : roundCurrency((principal * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1));

  for (let i = 1; i <= n; i++) {
    const step = i - 1;
    const dueDate =
      step === 0
        ? params.firstDueDate
        : useBillingDay
          ? addBillingCycleDueDate(params.firstDueDate, params.dueDay!, step)
          : addPeriodToDate(params.firstDueDate, params.frequency, step);

    const interestAmount = r === 0 ? 0 : roundCurrency(balance * r);
    const principalAmount =
      i === n ? roundCurrency(balance) : roundCurrency(Math.min(balance, Math.max(0, basePmt - interestAmount)));
    const paymentAmount =
      i === n ? roundCurrency(principalAmount + interestAmount) : basePmt;

    balance = Math.max(0, roundCurrency(balance - principalAmount));
    totalInterest = roundCurrency(totalInterest + interestAmount);
    totalWithInterest = roundCurrency(totalWithInterest + paymentAmount);

    rows.push({
      installmentNumber: i,
      dueDate,
      paymentAmount,
      principalAmount,
      interestAmount,
      remainingBalance: balance,
    });
  }

  return {
    installmentAmount: basePmt,
    totalWithInterest,
    totalInterest,
    rows,
  };
}

export function calculateFinancingTerms(params: {
  provider: DebtProvider;
  totalAmount: number;
  initialPercent?: number;
  initialPaid?: number;
  totalInstallments?: number;
  paidInstallments?: number;
  interestRateApr?: number;
  frequency?: PaymentFrequency;
  purchaseDate?: string;
  cutoffDay?: number;
  dueDay?: number;
  firstDueDate?: string;
}): {
  initialPaid: number;
  financedPrincipal: number;
  remainingAmount: number;
  totalInstallments: number;
  installmentAmount: number;
  totalInterest: number;
  totalWithInterest: number;
  frequency: PaymentFrequency;
  interestRateApr: number;
  nextDueDate: string;
  billingCycle: BillingCycleInfo | null;
  schedule: AmortizationRow[];
} {
  const preset = PROVIDER_PRESETS[params.provider];
  const totalAmount = Math.max(0, params.totalAmount);
  const totalInstallments = Math.max(
    1,
    Math.round(params.totalInstallments ?? preset.defaultInstallments)
  );
  const paidInstallments = Math.min(
    totalInstallments,
    Math.max(0, Math.round(params.paidInstallments ?? 0))
  );
  const frequency = params.frequency ?? preset.defaultFrequency;
  const interestRateApr = Math.max(0, params.interestRateApr ?? preset.defaultApr);

  const initialPaid =
    params.initialPaid !== undefined
      ? Math.min(totalAmount, Math.max(0, roundCurrency(params.initialPaid)))
      : roundCurrency(
          totalAmount * ((params.initialPercent ?? preset.defaultInitialPercent) / 100)
        );

  const financedPrincipal = Math.max(0, roundCurrency(totalAmount - initialPaid));

  const anchorPurchaseDate =
    params.purchaseDate && /^\d{4}-\d{2}-\d{2}$/.test(params.purchaseDate)
      ? params.purchaseDate
      : formatLocalDate(new Date());

  const hasBillingCycle =
    (params.provider === 'tarjeta_credito' ||
      (typeof params.cutoffDay === 'number' &&
        params.cutoffDay > 0 &&
        typeof params.dueDay === 'number' &&
        params.dueDay > 0)) &&
    (params.cutoffDay ?? 0) > 0 &&
    (params.dueDay ?? 0) > 0;

  const billingCycle = hasBillingCycle
    ? calculateCreditCardCycle(anchorPurchaseDate, params.cutoffDay!, params.dueDay!)
    : null;

  const firstDueDate =
    params.firstDueDate && /^\d{4}-\d{2}-\d{2}$/.test(params.firstDueDate)
      ? params.firstDueDate
      : billingCycle
        ? billingCycle.firstDueDate
        : addPeriodToDate(anchorPurchaseDate, frequency, 1);

  const amortization = buildAmortizationSchedule({
    financedPrincipal,
    totalInstallments,
    interestRateApr,
    frequency,
    firstDueDate,
    dueDay: hasBillingCycle ? params.dueDay : undefined,
  });

  const remainingAmount =
    paidInstallments === 0
      ? financedPrincipal
      : paidInstallments >= totalInstallments || amortization.rows.length === 0
        ? 0
        : amortization.rows[paidInstallments - 1].remainingBalance;

  const nextDueDate =
    amortization.rows[Math.min(paidInstallments, Math.max(0, amortization.rows.length - 1))]
      ?.dueDate ?? firstDueDate;

  return {
    initialPaid,
    financedPrincipal,
    remainingAmount,
    totalInstallments,
    installmentAmount: amortization.installmentAmount,
    totalInterest: amortization.totalInterest,
    totalWithInterest: amortization.totalWithInterest,
    frequency,
    interestRateApr,
    nextDueDate,
    billingCycle,
    schedule: amortization.rows,
  };
}

export function reconcileDebtWithPaymentDates(params: {
  debt: DebtItem;
  payments?: PaymentRecord[];
  todayStr: string;
  cardAccount?: FinancialAccount;
}): {
  remainingAmount: number;
  paidInstallments: number;
  nextDueDate: string;
  status: 'activa' | 'saldada';
  accruedInterestTotal: number;
  totalPaidFromRecords: number;
  schedule: AmortizationRow[];
} {
  const { debt, cardAccount } = params;
  const effectiveCutoff =
    debt.cutoffDay ||
    (debt.provider === 'tarjeta_credito' || cardAccount?.kind === 'tarjeta_credito'
      ? cardAccount?.cutoffDay
      : 0) ||
    0;
  const effectiveDueDay =
    debt.dueDay ||
    (debt.provider === 'tarjeta_credito' || cardAccount?.kind === 'tarjeta_credito'
      ? cardAccount?.dueDay
      : 0) ||
    0;

  const financedPrincipal = Math.max(0, roundCurrency(debt.totalAmount - debt.initialPaid));
  const useBillingCycle = effectiveCutoff > 0 && effectiveDueDay > 0;

  let firstDueDate = debt.nextDueDate;
  if (debt.purchaseDate && /^\d{4}-\d{2}-\d{2}$/.test(debt.purchaseDate)) {
    firstDueDate = useBillingCycle
      ? calculateCreditCardCycle(debt.purchaseDate, effectiveCutoff, effectiveDueDay).firstDueDate
      : addPeriodToDate(debt.purchaseDate, debt.frequency, 1);
  } else if (debt.paidInstallments > 0) {
    // Back-project first due date from current nextDueDate when purchaseDate was not recorded
    firstDueDate = useBillingCycle
      ? addBillingCycleDueDate(debt.nextDueDate, effectiveDueDay, -debt.paidInstallments)
      : addPeriodToDate(debt.nextDueDate, debt.frequency, -debt.paidInstallments);
  }

  const amortization = buildAmortizationSchedule({
    financedPrincipal,
    totalInstallments: debt.totalInstallments,
    interestRateApr: debt.interestRateApr,
    frequency: debt.frequency,
    firstDueDate,
    dueDay: useBillingCycle ? effectiveDueDay : undefined,
  });

  const debtPayments = (params.payments ?? [])
    .filter((p) => p.debtId === debt.id && p.amount > 0)
    .slice()
    .sort((a, b) => a.paidDate.localeCompare(b.paidDate));

  if (debtPayments.length === 0) {
    const clampedPaid = Math.min(debt.totalInstallments, Math.max(0, debt.paidInstallments));
    const remainingAmount =
      clampedPaid === 0
        ? financedPrincipal
        : clampedPaid >= debt.totalInstallments || amortization.rows.length === 0
          ? 0
          : amortization.rows[clampedPaid - 1].remainingBalance;
    const nextDueDate =
      amortization.rows[Math.min(clampedPaid, Math.max(0, amortization.rows.length - 1))]
        ?.dueDate ?? firstDueDate;
    return {
      remainingAmount,
      paidInstallments: clampedPaid,
      nextDueDate,
      status: remainingAmount <= 0.01 ? 'saldada' : 'activa',
      accruedInterestTotal: 0,
      totalPaidFromRecords: 0,
      schedule: amortization.rows,
    };
  }

  let balance = financedPrincipal;
  let accruedInterestTotal = 0;
  let totalPaidFromRecords = 0;
  let prevDate =
    debt.purchaseDate && /^\d{4}-\d{2}-\d{2}$/.test(debt.purchaseDate)
      ? debt.purchaseDate
      : addPeriodToDate(firstDueDate, debt.frequency, -1);

  for (const p of debtPayments) {
    const elapsedDays = Math.max(0, diffDaysBetween(prevDate, p.paidDate));
    if (debt.interestRateApr > 0 && elapsedDays > 0 && balance > 0) {
      const dailyInterest = roundCurrency(balance * (debt.interestRateApr / 100 / 365) * elapsedDays);
      balance = roundCurrency(balance + dailyInterest);
      accruedInterestTotal = roundCurrency(accruedInterestTotal + dailyInterest);
    }
    const applied = Math.min(balance, Math.max(0, p.amount));
    balance = Math.max(0, roundCurrency(balance - applied));
    totalPaidFromRecords = roundCurrency(totalPaidFromRecords + applied);
    if (p.paidDate > prevDate) {
      prevDate = p.paidDate;
    }
  }

  const isSettled = balance <= 0.01;
  // Determine how many installments are covered by remaining balance vs payment count
  let coveredByBalance = 0;
  for (const row of amortization.rows) {
    if (balance <= row.remainingBalance + 0.05) {
      coveredByBalance = row.installmentNumber;
    }
  }
  const paidInstallments = isSettled
    ? debt.totalInstallments
    : Math.min(debt.totalInstallments, Math.max(debtPayments.length, coveredByBalance));

  const nextRowIndex = Math.min(paidInstallments, Math.max(0, amortization.rows.length - 1));
  const nextDueDate = amortization.rows[nextRowIndex]?.dueDate ?? debt.nextDueDate;

  return {
    remainingAmount: isSettled ? 0 : balance,
    paidInstallments,
    nextDueDate,
    status: isSettled ? 'saldada' : 'activa',
    accruedInterestTotal,
    totalPaidFromRecords,
    schedule: amortization.rows,
  };
}

export type DueAlertLevel = 'vencida' | 'hoy' | 'urgente' | 'pronto' | 'programada';

export interface DueAlertInfo {
  level: DueAlertLevel;
  daysUntil: number;
  label: string;
}

export function getDueAlertInfo(
  dueDateStr: string,
  todayStr: string,
  alertDaysBefore = 3
): DueAlertInfo {
  const daysUntil = diffDaysBetween(todayStr, dueDateStr);
  if (daysUntil < 0) {
    const overdueDays = Math.abs(daysUntil);
    return {
      level: 'vencida',
      daysUntil,
      label: `Atrasada ${overdueDays} ${overdueDays === 1 ? 'día' : 'días'}`,
    };
  }
  if (daysUntil === 0) {
    return { level: 'hoy', daysUntil: 0, label: 'Vence hoy' };
  }
  if (daysUntil <= alertDaysBefore) {
    return {
      level: 'urgente',
      daysUntil,
      label: `Vence en ${daysUntil} ${daysUntil === 1 ? 'día' : 'días'}`,
    };
  }
  if (daysUntil <= 7) {
    return {
      level: 'pronto',
      daysUntil,
      label: `En ${daysUntil} días`,
    };
  }
  return {
    level: 'programada',
    daysUntil,
    label: `En ${daysUntil} días`,
  };
}

export interface ScheduledInstallment {
  id: string;
  debtId: string;
  debtTitle: string;
  provider: DebtProvider;
  customProviderId?: string;
  customProviderName?: string;
  customProviderColor?: string;
  customProviderIcon?: CustomAppIcon;
  currency: 'USD' | 'VES';
  nativeAmount: number;
  installmentNumber: number;
  totalInstallments: number;
  dueDate: string;
  amount: number; // Always USD-equivalent for cross-debt totals & cashflow matching
  principalPortion: number;
  interestPortion: number;
  remainingBalanceAfter: number;
  linkedAccountId: string;
  alert: DueAlertInfo;
}

export function getDebtCurrency(debt: Pick<DebtItem, 'currency'>): 'USD' | 'VES' {
  return debt.currency === 'VES' ? 'VES' : 'USD';
}

export function generatePendingInstallments(
  debts: DebtItem[],
  todayStr: string,
  alertDaysBefore = 3,
  accounts?: FinancialAccount[],
  exchangeRate = 52
): ScheduledInstallment[] {
  const items: ScheduledInstallment[] = [];

  for (const debt of debts) {
    if (debt.status === 'saldada' || debt.remainingAmount <= 0) continue;
    const debtCurrency = getDebtCurrency(debt);
    const pendingCount = Math.max(1, debt.totalInstallments - debt.paidInstallments);
    const linkedAcc = accounts?.find((a) => a.id === debt.linkedAccountId);
    const effectiveDueDay =
      debt.dueDay ||
      (debt.provider === 'tarjeta_credito' || linkedAcc?.kind === 'tarjeta_credito'
        ? linkedAcc?.dueDay
        : 0) ||
      0;
    const useBillingDueDay = effectiveDueDay > 0 && (debt.provider === 'tarjeta_credito' || Boolean(debt.dueDay));

    const schedule = buildAmortizationSchedule({
      financedPrincipal: debt.remainingAmount,
      totalInstallments: pendingCount,
      interestRateApr: debt.interestRateApr,
      frequency: debt.frequency,
      firstDueDate: debt.nextDueDate,
      dueDay: useBillingDueDay ? effectiveDueDay : undefined,
    });

    for (let i = 0; i < schedule.rows.length; i++) {
      const row = schedule.rows[i];
      const installmentNumber = debt.paidInstallments + i + 1;
      const nativeAmount =
        debt.interestRateApr === 0 && debt.installmentAmount > 0 && i < schedule.rows.length - 1
          ? roundCurrency(Math.min(debt.remainingAmount, debt.installmentAmount))
          : row.paymentAmount;

      if (nativeAmount <= 0) break;

      const usdAmount = toUsdBalance(nativeAmount, debtCurrency, exchangeRate);

      items.push({
        id: `${debt.id}-cuota-${installmentNumber}`,
        debtId: debt.id,
        debtTitle: debt.title,
        provider: debt.provider,
        customProviderId: debt.customProviderId,
        customProviderName: debt.customProviderName,
        customProviderColor: debt.customProviderColor,
        customProviderIcon: debt.customProviderIcon,
        currency: debtCurrency,
        nativeAmount,
        installmentNumber,
        totalInstallments: debt.totalInstallments,
        dueDate: row.dueDate,
        amount: usdAmount,
        principalPortion: toUsdBalance(row.principalAmount, debtCurrency, exchangeRate),
        interestPortion: toUsdBalance(row.interestAmount, debtCurrency, exchangeRate),
        remainingBalanceAfter: toUsdBalance(row.remainingBalance, debtCurrency, exchangeRate),
        linkedAccountId: debt.linkedAccountId,
        alert: getDueAlertInfo(row.dueDate, todayStr, alertDaysBefore),
      });
    }
  }

  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export interface PaydayOccurrence {
  id: string;
  paydayId: string;
  label: string;
  date: string;
  amount: number;
  accountId: string;
}

export function generateUpcomingPaydays(
  paydays: PaydaySchedule[],
  todayStr: string,
  horizonDays = 60
): PaydayOccurrence[] {
  const start = parseLocalDate(todayStr);
  const end = new Date(start);
  end.setDate(end.getDate() + horizonDays);
  const results: PaydayOccurrence[] = [];

  for (const payday of paydays) {
    if (payday.frequency === 'semanal') {
      // dayOne is day of week 1..7 (Mon=1 .. Sun=7)
      const cursor = new Date(start);
      const targetJsDay = payday.dayOne % 7; // 7 -> 0 (Sun)
      while (cursor <= end) {
        if (cursor.getDay() === targetJsDay) {
          const dateStr = formatLocalDate(cursor);
          results.push({
            id: `${payday.id}-${dateStr}`,
            paydayId: payday.id,
            label: payday.label,
            date: dateStr,
            amount: payday.amount,
            accountId: payday.accountId,
          });
        }
        cursor.setDate(cursor.getDate() + 1);
      }
      continue;
    }

    // Monthly or Biweekly across months in horizon
    const startMonth = start.getFullYear() * 12 + start.getMonth();
    const endMonth = end.getFullYear() * 12 + end.getMonth();

    for (let m = startMonth; m <= endMonth; m++) {
      const year = Math.floor(m / 12);
      const month = m % 12;
      const daysInMonth = new Date(year, month + 1, 0).getDate();

      const candidateDays =
        payday.frequency === 'quincenal'
          ? [payday.dayOne, payday.dayTwo > 0 ? payday.dayTwo : 30]
          : [payday.dayOne];

      for (const rawDay of candidateDays) {
        const clampedDay = Math.min(Math.max(1, rawDay), daysInMonth);
        const occDate = new Date(year, month, clampedDay, 12, 0, 0, 0);
        if (occDate >= start && occDate <= end) {
          const dateStr = formatLocalDate(occDate);
          results.push({
            id: `${payday.id}-${dateStr}`,
            paydayId: payday.id,
            label: payday.label,
            date: dateStr,
            amount: payday.amount,
            accountId: payday.accountId,
          });
        }
      }
    }
  }

  return results.sort((a, b) => a.date.localeCompare(b.date));
}

export interface PayoffTimelinePoint {
  monthIndex: number;
  monthLabel: string;
  remainingTotal: number;
  baselineRemaining: number;
  paidCumulative: number;
  interestCumulative: number;
}

export interface PayoffSimulationResult {
  totalCurrentDebt: number;
  monthsToDebtFree: number;
  baselineMonthsToDebtFree: number;
  monthsSaved: number;
  debtFreeDate: string;
  totalInterestProjected: number;
  interestSaved: number;
  monthlyCommitted: number;
  timeline: PayoffTimelinePoint[];
}

function getMonthlyPaymentFactor(frequency: PaymentFrequency): number {
  if (frequency === 'semanal') return 4;
  if (frequency === 'quincenal') return 2;
  return 1;
}

function runSimulationPass(
  debts: DebtItem[],
  monthlyExtraBudget: number,
  strategy: PayoffStrategy,
  exchangeRate = 52
): {
  months: number;
  totalInterest: number;
  balancesByMonth: number[];
  paidCumulativeByMonth: number[];
  interestCumulativeByMonth: number[];
} {
  const active = debts
    .filter((d) => d.status === 'activa' && d.remainingAmount > 0)
    .map((d) => {
      const debtCurrency = getDebtCurrency(d);
      const balanceUsd = toUsdBalance(d.remainingAmount, debtCurrency, exchangeRate);
      const instUsd = toUsdBalance(d.installmentAmount, debtCurrency, exchangeRate);
      return {
        id: d.id,
        balance: balanceUsd,
        apr: d.interestRateApr,
        monthlyScheduled: Math.max(1, instUsd * getMonthlyPaymentFactor(d.frequency)),
      };
    });

  // Order target priority according to strategy
  active.sort((a, b) => {
    if (strategy === 'avalancha') {
      if (b.apr !== a.apr) return b.apr - a.apr;
      return a.balance - b.balance;
    }
    if (a.balance !== b.balance) return a.balance - b.balance;
    return b.apr - a.apr;
  });

  const initialTotal = roundCurrency(active.reduce((sum, d) => sum + d.balance, 0));
  const balancesByMonth: number[] = [initialTotal];
  const paidCumulativeByMonth: number[] = [0];
  const interestCumulativeByMonth: number[] = [0];

  if (initialTotal <= 0) {
    return {
      months: 0,
      totalInterest: 0,
      balancesByMonth,
      paidCumulativeByMonth,
      interestCumulativeByMonth,
    };
  }

  let totalInterest = 0;
  let totalPaid = 0;
  let months = 0;
  const maxMonths = 120;

  while (months < maxMonths && active.some((d) => d.balance > 0.01)) {
    months += 1;
    let freedScheduledPool = monthlyExtraBudget;

    // 1. Accrue monthly interest
    for (const d of active) {
      if (d.balance <= 0) continue;
      const monthlyInterest = roundCurrency(d.balance * (d.apr / 100 / 12));
      d.balance = roundCurrency(d.balance + monthlyInterest);
      totalInterest = roundCurrency(totalInterest + monthlyInterest);
    }

    // 2. Apply scheduled minimum/installment payments; freed slots roll into extra pool
    for (const d of active) {
      if (d.balance <= 0) {
        freedScheduledPool = roundCurrency(freedScheduledPool + d.monthlyScheduled);
        continue;
      }
      const pay = Math.min(d.balance, d.monthlyScheduled);
      d.balance = roundCurrency(d.balance - pay);
      totalPaid = roundCurrency(totalPaid + pay);
      if (pay < d.monthlyScheduled) {
        freedScheduledPool = roundCurrency(freedScheduledPool + (d.monthlyScheduled - pay));
      }
    }

    // 3. Cascade extra + snowball/avalanche pool onto prioritized debts
    let pool = freedScheduledPool;
    for (const d of active) {
      if (pool <= 0) break;
      if (d.balance <= 0) continue;
      const extraPay = Math.min(d.balance, pool);
      d.balance = roundCurrency(d.balance - extraPay);
      pool = roundCurrency(pool - extraPay);
      totalPaid = roundCurrency(totalPaid + extraPay);
    }

    const remainingSum = roundCurrency(active.reduce((sum, d) => sum + d.balance, 0));
    balancesByMonth.push(remainingSum);
    paidCumulativeByMonth.push(totalPaid);
    interestCumulativeByMonth.push(totalInterest);

    if (remainingSum <= 0.01) break;
  }

  return {
    months,
    totalInterest,
    balancesByMonth,
    paidCumulativeByMonth,
    interestCumulativeByMonth,
  };
}

const SPANISH_MONTHS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

export function simulateDebtPayoff(
  debts: DebtItem[],
  monthlyExtraBudget: number,
  strategy: PayoffStrategy,
  todayStr: string,
  exchangeRate = 52
): PayoffSimulationResult {
  const activeDebts = debts.filter((d) => d.status === 'activa' && d.remainingAmount > 0);
  const totalCurrentDebt = roundCurrency(
    activeDebts.reduce(
      (sum, d) => sum + toUsdBalance(d.remainingAmount, getDebtCurrency(d), exchangeRate),
      0
    )
  );
  const monthlyCommitted = roundCurrency(
    activeDebts.reduce(
      (sum, d) =>
        sum +
        toUsdBalance(d.installmentAmount, getDebtCurrency(d), exchangeRate) *
          getMonthlyPaymentFactor(d.frequency),
      0
    )
  );

  const accelerated = runSimulationPass(
    activeDebts,
    Math.max(0, monthlyExtraBudget),
    strategy,
    exchangeRate
  );
  const baseline = runSimulationPass(activeDebts, 0, strategy, exchangeRate);

  const today = parseLocalDate(todayStr);
  const debtFree = new Date(today);
  debtFree.setMonth(debtFree.getMonth() + accelerated.months);

  const maxLen = Math.max(accelerated.balancesByMonth.length, baseline.balancesByMonth.length);
  const timeline: PayoffTimelinePoint[] = [];

  for (let i = 0; i < maxLen; i++) {
    const pointDate = new Date(today);
    pointDate.setMonth(pointDate.getMonth() + i);
    const label =
      i === 0
        ? 'Hoy'
        : `${SPANISH_MONTHS[pointDate.getMonth()]} ${String(pointDate.getFullYear()).slice(2)}`;

    timeline.push({
      monthIndex: i,
      monthLabel: label,
      remainingTotal: accelerated.balancesByMonth[i] ?? 0,
      baselineRemaining: baseline.balancesByMonth[i] ?? 0,
      paidCumulative:
        accelerated.paidCumulativeByMonth[i] ??
        accelerated.paidCumulativeByMonth[accelerated.paidCumulativeByMonth.length - 1] ??
        0,
      interestCumulative:
        accelerated.interestCumulativeByMonth[i] ??
        accelerated.interestCumulativeByMonth[accelerated.interestCumulativeByMonth.length - 1] ??
        0,
    });
  }

  return {
    totalCurrentDebt,
    monthsToDebtFree: accelerated.months,
    baselineMonthsToDebtFree: baseline.months,
    monthsSaved: Math.max(0, baseline.months - accelerated.months),
    debtFreeDate: formatLocalDate(debtFree),
    totalInterestProjected: accelerated.totalInterest,
    interestSaved: Math.max(0, roundCurrency(baseline.totalInterest - accelerated.totalInterest)),
    monthlyCommitted,
    timeline,
  };
}

export interface InstallmentPaydayCoverage {
  installmentId: string;
  coveringPayday: PaydayOccurrence | null;
  coveredInFull: boolean;
  paydayRemainingAfter: number;
  needsPriorReserve: boolean;
}

export function analyzePaydayCashflow(
  installments: ScheduledInstallment[],
  paydays: PaydaySchedule[],
  todayStr: string,
  startingLiquidBalance = 0
): Record<string, InstallmentPaydayCoverage> {
  const upcomingPaydays = generateUpcomingPaydays(paydays, todayStr, 90);
  const remainingByPayday = new Map<string, number>();
  for (const p of upcomingPaydays) {
    remainingByPayday.set(p.id, p.amount);
  }

  let reservePool = Math.max(0, roundCurrency(startingLiquidBalance));
  const coverageMap: Record<string, InstallmentPaydayCoverage> = {};

  const sorted = installments.slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  for (const inst of sorted) {
    const eligible = upcomingPaydays.filter((p) => p.date <= inst.dueDate);
    const coveringPayday = eligible.length > 0 ? eligible[eligible.length - 1] : null;

    if (!coveringPayday) {
      const covered = reservePool >= inst.amount - 0.01;
      reservePool = Math.max(0, roundCurrency(reservePool - inst.amount));
      coverageMap[inst.id] = {
        installmentId: inst.id,
        coveringPayday: null,
        coveredInFull: covered,
        paydayRemainingAfter: reservePool,
        needsPriorReserve: true,
      };
      continue;
    }

    const available = remainingByPayday.get(coveringPayday.id) ?? 0;
    const after = roundCurrency(available - inst.amount);
    remainingByPayday.set(coveringPayday.id, Math.max(0, after));

    coverageMap[inst.id] = {
      installmentId: inst.id,
      coveringPayday,
      coveredInFull: after >= -0.01,
      paydayRemainingAfter: Math.max(0, after),
      needsPriorReserve: false,
    };
  }

  return coverageMap;
}

export function applyInstallmentPayment(
  debt: DebtItem,
  paymentAmount: number,
  options?: {
    paymentDate?: string;
    lastPaymentDate?: string;
    cardDueDay?: number;
  }
): {
  updatedDebt: DebtItem;
  appliedAmount: number;
  principalPaid: number;
  interestPaid: number;
  installmentNumber: number;
} {
  let interestDue = 0;
  if (debt.interestRateApr > 0 && debt.remainingAmount > 0) {
    if (options?.paymentDate && options?.lastPaymentDate) {
      const days = Math.max(0, diffDaysBetween(options.lastPaymentDate, options.paymentDate));
      interestDue = roundCurrency(debt.remainingAmount * (debt.interestRateApr / 100 / 365) * days);
    } else {
      interestDue = roundCurrency(
        debt.remainingAmount * getPeriodicRate(debt.interestRateApr, debt.frequency)
      );
    }
  }

  const totalPayoffNeeded = roundCurrency(debt.remainingAmount + interestDue);
  const appliedAmount = roundCurrency(Math.min(totalPayoffNeeded, Math.max(0, paymentAmount)));
  const interestPaid = roundCurrency(Math.min(appliedAmount, interestDue));
  const principalPaid = roundCurrency(Math.max(0, appliedAmount - interestPaid));
  const newRemaining = roundCurrency(Math.max(0, debt.remainingAmount - principalPaid));
  const installmentNumber = Math.min(debt.totalInstallments, debt.paidInstallments + 1);
  const isSettled =
    newRemaining <= 0.01 ||
    (installmentNumber >= debt.totalInstallments && newRemaining <= 0.5);

  const effectiveDueDay = options?.cardDueDay || debt.dueDay || 0;
  const useBillingCycleDue =
    effectiveDueDay > 0 && (debt.provider === 'tarjeta_credito' || Boolean(debt.dueDay));

  const nextDueDate = isSettled
    ? debt.nextDueDate
    : useBillingCycleDue
      ? addBillingCycleDueDate(debt.nextDueDate, effectiveDueDay, 1)
      : addPeriodToDate(debt.nextDueDate, debt.frequency, 1);

  const updatedDebt: DebtItem = {
    ...debt,
    remainingAmount: isSettled ? 0 : newRemaining,
    paidInstallments: isSettled ? debt.totalInstallments : installmentNumber,
    nextDueDate,
    status: isSettled ? 'saldada' : 'activa',
  };

  return { updatedDebt, appliedAmount, principalPaid, interestPaid, installmentNumber };
}

export function toUsdBalance(
  amount: number,
  currency: 'USD' | 'VES',
  exchangeRate = 52
): number {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (currency === 'USD') return roundCurrency(safeAmount);
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 52;
  return roundCurrency(safeAmount / safeRate);
}

export function fromUsdToCurrency(
  amountUsd: number,
  currency: 'USD' | 'VES',
  exchangeRate = 52
): number {
  return convertDisplayCurrency(amountUsd, currency, exchangeRate);
}

export interface AccountDonutSlice {
  accountId: string;
  name: string;
  usdValue: number;
  vesValue: number;
  percent: number;
  color: string;
}

export interface AccountTotalsSummary {
  totalAvailableUsd: number;
  totalAvailableVes: number;
  totalVesBucketRaw: number;
  totalVesBucketUsd: number;
  totalUsdBucketRaw: number;
  totalCardDebtUsd: number;
  totalCardLimitUsd: number;
  cardUtilizationPercent: number;
  slices: AccountDonutSlice[];
}

export function computeAccountTotalsSummary(
  accounts: FinancialAccount[],
  exchangeRate = 52,
  resolveColor?: (acc: FinancialAccount) => string
): AccountTotalsSummary {
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 52;
  const liquidAccounts = accounts.filter((a) => a.kind !== 'tarjeta_credito');
  const cardAccounts = accounts.filter((a) => a.kind === 'tarjeta_credito');

  const totalAvailableUsd = roundCurrency(
    liquidAccounts.reduce((sum, a) => sum + toUsdBalance(a.balance, a.currency, safeRate), 0)
  );
  const totalAvailableVes = roundCurrency(totalAvailableUsd * safeRate);

  const totalVesBucketRaw = roundCurrency(
    liquidAccounts
      .filter((a) => a.currency === 'VES')
      .reduce((sum, a) => sum + a.balance, 0)
  );
  const totalVesBucketUsd = toUsdBalance(totalVesBucketRaw, 'VES', safeRate);
  const totalUsdBucketRaw = roundCurrency(
    liquidAccounts
      .filter((a) => a.currency === 'USD')
      .reduce((sum, a) => sum + a.balance, 0)
  );

  const totalCardDebtUsd = roundCurrency(
    cardAccounts.reduce((sum, a) => sum + Math.max(0, toUsdBalance(a.balance, a.currency, safeRate)), 0)
  );
  const totalCardLimitUsd = roundCurrency(
    cardAccounts.reduce(
      (sum, a) => sum + Math.max(0, toUsdBalance(a.creditLimit, a.currency, safeRate)),
      0
    )
  );
  const cardUtilizationPercent =
    totalCardLimitUsd > 0
      ? Math.min(100, Math.round((totalCardDebtUsd / totalCardLimitUsd) * 100))
      : 0;

  const positiveLiquid = liquidAccounts
    .map((a) => {
      const usdVal = Math.max(0, toUsdBalance(a.balance, a.currency, safeRate));
      return {
        account: a,
        usdValue: usdVal,
        vesValue: roundCurrency(usdVal * safeRate),
      };
    })
    .filter((entry) => entry.usdValue > 0);

  const totalSliceUsd = positiveLiquid.reduce((sum, entry) => sum + entry.usdValue, 0);
  const fallbackPalette = ['#EA580C', '#007953', '#009FE3', '#F3BA2F', '#7C3AED', '#38BDF8'];

  const slices: AccountDonutSlice[] = positiveLiquid.map((entry, idx) => ({
    accountId: entry.account.id,
    name: entry.account.name,
    usdValue: entry.usdValue,
    vesValue: entry.vesValue,
    percent:
      totalSliceUsd > 0
        ? Math.max(1, Math.round((entry.usdValue / totalSliceUsd) * 100))
        : 0,
    color: resolveColor
      ? resolveColor(entry.account)
      : fallbackPalette[idx % fallbackPalette.length],
  }));

  return {
    totalAvailableUsd,
    totalAvailableVes,
    totalVesBucketRaw,
    totalVesBucketUsd,
    totalUsdBucketRaw,
    totalCardDebtUsd,
    totalCardLimitUsd,
    cardUtilizationPercent,
    slices,
  };
}

export function computeNetLiquiditySummary(
  accounts: FinancialAccount[],
  debts: DebtItem[],
  exchangeRate = 52
) {
  const totalLiquid = roundCurrency(
    accounts
      .filter((a) => a.kind !== 'tarjeta_credito')
      .reduce((sum, a) => sum + toUsdBalance(a.balance, a.currency, exchangeRate), 0)
  );
  const totalCardDebt = roundCurrency(
    accounts
      .filter((a) => a.kind === 'tarjeta_credito')
      .reduce((sum, a) => sum + Math.max(0, toUsdBalance(a.balance, a.currency, exchangeRate)), 0)
  );
  const totalCardLimit = roundCurrency(
    accounts
      .filter((a) => a.kind === 'tarjeta_credito')
      .reduce(
        (sum, a) => sum + Math.max(0, toUsdBalance(a.creditLimit, a.currency, exchangeRate)),
        0
      )
  );
  const totalTrackedDebt = roundCurrency(
    debts
      .filter((d) => d.status === 'activa')
      .reduce(
        (sum, d) => sum + toUsdBalance(d.remainingAmount, getDebtCurrency(d), exchangeRate),
        0
      )
  );

  const totalOriginalDebt = roundCurrency(
    debts.reduce(
      (sum, d) =>
        sum +
        toUsdBalance(
          Math.max(0, d.totalAmount - d.initialPaid),
          getDebtCurrency(d),
          exchangeRate
        ),
      0
    )
  );
  const totalPaidTowardsDebt = roundCurrency(
    Math.max(0, totalOriginalDebt - totalTrackedDebt)
  );
  const overallProgressPercent =
    totalOriginalDebt > 0
      ? Math.min(100, Math.round((totalPaidTowardsDebt / totalOriginalDebt) * 100))
      : 100;

  return {
    totalLiquid,
    totalCardDebt,
    totalCardLimit,
    cardUtilizationPercent:
      totalCardLimit > 0 ? Math.min(100, Math.round((totalCardDebt / totalCardLimit) * 100)) : 0,
    totalTrackedDebt,
    totalOriginalDebt,
    totalPaidTowardsDebt,
    overallProgressPercent,
  };
}

export interface HomeOverviewSummary {
  positiveToReceive30d: number;
  negativeAccumulatedDebt: number;
  netProjectedBalance: number;
  totalLiquid: number;
  activeDebtsCount: number;
  nextPayday: PaydayOccurrence | null;
}

export function computeHomeOverviewSummary(
  accounts: FinancialAccount[],
  debts: DebtItem[],
  paydays: PaydaySchedule[],
  todayStr: string,
  exchangeRate = 52
): HomeOverviewSummary {
  const liquidity = computeNetLiquiditySummary(accounts, debts, exchangeRate);
  const upcoming30d = generateUpcomingPaydays(paydays, todayStr, 30);
  const positiveToReceive30d = roundCurrency(
    upcoming30d.reduce((sum, p) => sum + Math.max(0, p.amount), 0)
  );
  const negativeAccumulatedDebt = liquidity.totalTrackedDebt;
  const netProjectedBalance = roundCurrency(positiveToReceive30d - negativeAccumulatedDebt);
  const activeDebtsCount = debts.filter((d) => d.status === 'activa' && d.remainingAmount > 0).length;

  return {
    positiveToReceive30d,
    negativeAccumulatedDebt,
    netProjectedBalance,
    totalLiquid: liquidity.totalLiquid,
    activeDebtsCount,
    nextPayday: upcoming30d[0] ?? null,
  };
}

export function convertDisplayCurrency(
  amountUsd: number,
  currency: 'USD' | 'VES',
  exchangeRate = 52
): number {
  const safeUsd = Number.isFinite(amountUsd) ? amountUsd : 0;
  if (currency === 'USD') return roundCurrency(safeUsd);
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 52;
  return roundCurrency(safeUsd * safeRate);
}

const SPANISH_FULL_MONTHS_LOWER = [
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

function formatSpanishDayOfMonth(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  const monthName = SPANISH_FULL_MONTHS_LOWER[d.getMonth()] ?? 'mes';
  return `${d.getDate()} de ${monthName}`;
}

export function computeUpcomingCardStatementDates(
  cutoffDay: number,
  dueDay: number,
  todayStr: string
): {
  nextCutoffDate: string;
  nextDueDate: string;
  sentence: string;
} {
  const safeCutoff = Math.min(31, Math.max(1, Math.round(cutoffDay || 5)));
  const safeDue = Math.min(31, Math.max(1, Math.round(dueDay || 10)));
  const today = parseLocalDate(todayStr);
  const y = today.getFullYear();
  const m = today.getMonth();
  const currentDay = today.getDate();

  const cutoffThisMonth = Math.min(safeCutoff, daysInMonth(y, m));
  const cutoffDateObj =
    currentDay <= cutoffThisMonth
      ? clampDateToMonth(y, m, safeCutoff)
      : clampDateToMonth(y, m + 1, safeCutoff);

  const dueMonthOffset = safeDue > safeCutoff ? 0 : 1;
  const dueDateObj = clampDateToMonth(
    cutoffDateObj.getFullYear(),
    cutoffDateObj.getMonth() + dueMonthOffset,
    safeDue
  );

  const nextCutoffDate = formatLocalDate(cutoffDateObj);
  const nextDueDate = formatLocalDate(dueDateObj);

  return {
    nextCutoffDate,
    nextDueDate,
    sentence: `Tu próximo corte sería el ${formatSpanishDayOfMonth(nextCutoffDate)} y lo pagarías hasta el ${formatSpanishDayOfMonth(nextDueDate)}.`,
  };
}

export type KeypadKey =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '00'
  | '.'
  | 'backspace'
  | 'clear';

export function applyCardKeypadKey(
  current: string,
  key: KeypadKey,
  mode: 'money' | 'last4' | 'day'
): string {
  const raw = (current || '').trim();
  if (key === 'clear') {
    if (mode === 'last4') return '';
    if (mode === 'day') return '';
    return '0';
  }
  if (key === 'backspace') {
    const sliced = raw.slice(0, -1);
    if (mode === 'money') return sliced === '' ? '0' : sliced;
    return sliced;
  }

  if (mode === 'last4') {
    const digitsOnly = (key === '.' ? '' : key).replace(/\D/g, '');
    if (!digitsOnly) return raw.replace(/\D/g, '').slice(0, 4);
    return (raw.replace(/\D/g, '') + digitsOnly).slice(0, 4);
  }

  if (mode === 'day') {
    const digitsOnly = (key === '.' ? '' : key).replace(/\D/g, '');
    if (!digitsOnly) return raw;
    const base = raw === '0' ? '' : raw.replace(/\D/g, '');
    const candidate = `${base}${digitsOnly}`.slice(0, 2);
    const num = Number(candidate);
    if (!Number.isFinite(num) || num === 0) return '';
    return String(Math.min(31, num));
  }

  // Money mode
  if (key === '.') {
    if (raw.includes('.')) return raw;
    return (raw || '0') + '.';
  }
  const cleanCurrent = raw === '0' ? '' : raw;
  const next = `${cleanCurrent}${key}`;
  if (next.includes('.')) {
    const [whole, dec] = next.split('.');
    return `${whole || '0'}.${(dec || '').slice(0, 2)}`;
  }
  const trimmedLeading = next.replace(/^0+(?=\d)/, '');
  if (trimmedLeading === '') return '0';
  return trimmedLeading.slice(0, 10);
}

export function getDebtDisplayMeta(
  debt: Pick<
    DebtItem,
    'provider' | 'customProviderId' | 'customProviderName' | 'customProviderColor' | 'customProviderIcon'
  >,
  customApps?: CustomFinancingApp[]
): {
  label: string;
  color: string;
  icon?: CustomAppIcon;
  filterKey: string;
} {
  const matchedCustom = debt.customProviderId
    ? customApps?.find((a) => a.id === debt.customProviderId)
    : undefined;
  if (matchedCustom || debt.customProviderName) {
    return {
      label: matchedCustom?.name || debt.customProviderName || 'Otra app',
      color: matchedCustom?.color || debt.customProviderColor || '#38BDF8',
      icon: matchedCustom?.icon || debt.customProviderIcon || 'bag',
      filterKey: `custom:${matchedCustom?.id || debt.customProviderId || debt.customProviderName}`,
    };
  }
  return {
    label: PROVIDER_PRESETS[debt.provider]?.label ?? 'Otro',
    color:
      debt.provider === 'cashea'
        ? '#FACC15'
        : debt.provider === 'krece'
          ? '#3B82F6'
          : debt.provider === 'ubii'
            ? '#009FE3'
            : debt.provider === 'tarjeta_credito'
              ? '#38BDF8'
              : '#10B981',
    filterKey: debt.provider,
  };
}

export interface ResolvedAiPlanAction {
  reminderIndex: number;
  debt: DebtItem;
  account: FinancialAccount | null;
  nativeAmount: number;
  amountUsd: number;
  dueDate: string;
  urgency: 'alta' | 'media' | 'baja';
  advice: string;
}

export function resolveAiPlanActions(
  reminders: AiAnalysisReminder[],
  debts: DebtItem[],
  accounts: FinancialAccount[],
  exchangeRate = 52
): ResolvedAiPlanAction[] {
  const activeDebts = debts.filter((d) => d.status === 'activa' && d.remainingAmount > 0);
  const results: ResolvedAiPlanAction[] = [];

  reminders.forEach((rem, idx) => {
    let matchedDebt = rem.debtId
      ? activeDebts.find((d) => d.id === rem.debtId)
      : undefined;

    if (!matchedDebt) {
      const remTitle = (rem.title || '').toLowerCase();
      matchedDebt = activeDebts.find((d) => {
        const dt = d.title.toLowerCase();
        return remTitle.includes(dt) || dt.includes(remTitle);
      });
    }

    if (!matchedDebt) return;

    const debtCurrency = getDebtCurrency(matchedDebt);
    const defaultNative = roundCurrency(
      Math.min(matchedDebt.remainingAmount, matchedDebt.installmentAmount || matchedDebt.remainingAmount)
    );
    const suggestedNative =
      typeof rem.suggestedAmountUsd === 'number' && rem.suggestedAmountUsd > 0
        ? roundCurrency(
            Math.min(
              matchedDebt.remainingAmount,
              fromUsdToCurrency(rem.suggestedAmountUsd, debtCurrency, exchangeRate)
            )
          )
        : defaultNative;
    const nativeAmount = suggestedNative > 0 ? suggestedNative : defaultNative;
    if (nativeAmount <= 0) return;

    const account =
      accounts.find((a) => a.id === rem.accountId) ||
      accounts.find((a) => a.id === matchedDebt.linkedAccountId) ||
      null;

    results.push({
      reminderIndex: idx,
      debt: matchedDebt,
      account,
      nativeAmount,
      amountUsd: toUsdBalance(nativeAmount, debtCurrency, exchangeRate),
      dueDate: rem.dueDate,
      urgency: rem.urgency,
      advice: rem.advice,
    });
  });

  return results;
}

export const DEFAULT_EXCHANGE_RATES: ExchangeRates = {
  bcvUsdVes: 52,
  bcvEurVes: 56.5,
  parallelUsdVes: 60,
  usdtVes: 59.5,
  manualUsdVes: 52,
  activeRateSource: 'bcv',
};

export function getActiveVesRate(rates: ExchangeRates): number {
  const pick = (n: number | undefined, fallback: number) =>
    typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : fallback;
  switch (rates.activeRateSource) {
    case 'paralelo':
      return pick(rates.parallelUsdVes, pick(rates.bcvUsdVes, 52));
    case 'usdt':
      return pick(rates.usdtVes, pick(rates.parallelUsdVes, 52));
    case 'manual':
      return pick(rates.manualUsdVes, pick(rates.bcvUsdVes, 52));
    case 'bcv':
    default:
      return pick(rates.bcvUsdVes, 52);
  }
}

export function getEurToUsdRatio(rates?: Partial<ExchangeRates>): number {
  const bcvUsd =
    rates?.bcvUsdVes && Number.isFinite(rates.bcvUsdVes) && rates.bcvUsdVes > 0
      ? rates.bcvUsdVes
      : 52;
  const bcvEur =
    rates?.bcvEurVes && Number.isFinite(rates.bcvEurVes) && rates.bcvEurVes > 0
      ? rates.bcvEurVes
      : bcvUsd * 1.085;
  return bcvEur / bcvUsd;
}

export function getUsdtToUsdRatio(rates?: Partial<ExchangeRates>): number {
  const activeUsdVes = rates
    ? getActiveVesRate({ ...DEFAULT_EXCHANGE_RATES, ...rates })
    : 52;
  const usdtVes =
    rates?.usdtVes && Number.isFinite(rates.usdtVes) && rates.usdtVes > 0
      ? rates.usdtVes
      : activeUsdVes;
  return usdtVes / activeUsdVes;
}

export function toUsdWithRates(
  amount: number,
  currency: CurrencyCode,
  exchangeRate = 52,
  rates?: Partial<ExchangeRates>
): number {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (currency === 'USD') return roundCurrency(safeAmount);
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 52;
  if (currency === 'VES') {
    return roundCurrency(safeAmount / safeRate);
  }
  if (currency === 'EUR') {
    const eurVes =
      rates?.bcvEurVes && Number.isFinite(rates.bcvEurVes) && rates.bcvEurVes > 0
        ? rates.bcvEurVes
        : safeRate * 1.085;
    return roundCurrency((safeAmount * eurVes) / safeRate);
  }
  // USDT: pegged near USD, adjusted slightly if user uses BCV vs USDT rate
  const usdtVes =
    rates?.usdtVes && Number.isFinite(rates.usdtVes) && rates.usdtVes > 0
      ? rates.usdtVes
      : safeRate;
  return roundCurrency((safeAmount * usdtVes) / safeRate);
}

export function fromUsdWithRates(
  amountUsd: number,
  targetCurrency: CurrencyCode,
  exchangeRate = 52,
  rates?: Partial<ExchangeRates>
): number {
  const safeUsd = Number.isFinite(amountUsd) ? amountUsd : 0;
  if (targetCurrency === 'USD') return roundCurrency(safeUsd);
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 52;
  if (targetCurrency === 'VES') {
    return roundCurrency(safeUsd * safeRate);
  }
  if (targetCurrency === 'EUR') {
    const eurVes =
      rates?.bcvEurVes && Number.isFinite(rates.bcvEurVes) && rates.bcvEurVes > 0
        ? rates.bcvEurVes
        : safeRate * 1.085;
    return roundCurrency((safeUsd * safeRate) / eurVes);
  }
  // USDT
  const usdtVes =
    rates?.usdtVes && Number.isFinite(rates.usdtVes) && rates.usdtVes > 0
      ? rates.usdtVes
      : safeRate;
  return roundCurrency((safeUsd * safeRate) / usdtVes);
}

export function applyQuickMovementToAccount(
  account: FinancialAccount,
  movement: Pick<MovementRecord, 'type' | 'amount' | 'currency'>,
  exchangeRate = 52,
  rates?: Partial<ExchangeRates>
): FinancialAccount {
  const movementUsd = toUsdWithRates(
    Math.max(0, movement.amount),
    movement.currency,
    exchangeRate,
    rates
  );
  const deltaInAccCurrency = fromUsdWithRates(
    movementUsd,
    account.currency,
    exchangeRate,
    rates
  );

  if (account.kind === 'tarjeta_credito') {
    // Credit card balance represents debt owed: gastos increase debt, ingresos/abonos/transferencia_tdc decrease debt
    const nextBalance =
      movement.type === 'gasto'
        ? roundCurrency(account.balance + deltaInAccCurrency)
        : roundCurrency(Math.max(0, account.balance - deltaInAccCurrency));
    return { ...account, balance: nextBalance };
  }

  const nextBalance =
    movement.type === 'ingreso'
      ? roundCurrency(account.balance + deltaInAccCurrency)
      : roundCurrency(account.balance - deltaInAccCurrency);
  return { ...account, balance: nextBalance };
}

export interface CardPaymentTransferResult {
  updatedSourceAccount: FinancialAccount;
  updatedCardAccount: FinancialAccount;
  updatedLinkedDebt?: DebtItem;
  sourceDebitAmount: number;
  cardCreditAmount: number;
  amountUsd: number;
}

/**
 * Pure atomic calculation for paying a credit card from a bank/wallet/cash account.
 * Supports cross-currency payments (e.g., paying a USD card from a VES Banesco account
 * using the selected BCV, Parallel, USDT, or manual exchange rate).
 */
export function applyCardPaymentTransfer(params: {
  sourceAccount: FinancialAccount;
  cardAccount: FinancialAccount;
  amount: number;
  amountCurrency: CurrencyCode;
  exchangeRate: number;
  rates?: Partial<ExchangeRates>;
  linkedDebt?: DebtItem;
  todayStr?: string;
}): CardPaymentTransferResult {
  const {
    sourceAccount,
    cardAccount,
    amount,
    amountCurrency,
    exchangeRate,
    rates,
    linkedDebt,
    todayStr,
  } = params;

  const safeAmount = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const amountUsd = toUsdWithRates(safeAmount, amountCurrency, exchangeRate, rates);
  const sourceDebitAmount = fromUsdWithRates(
    amountUsd,
    sourceAccount.currency,
    exchangeRate,
    rates
  );
  const cardCreditAmount = fromUsdWithRates(
    amountUsd,
    cardAccount.currency,
    exchangeRate,
    rates
  );

  const updatedSourceAccount: FinancialAccount = {
    ...sourceAccount,
    balance: roundCurrency(sourceAccount.balance - sourceDebitAmount),
  };

  const updatedCardAccount: FinancialAccount = {
    ...cardAccount,
    balance: roundCurrency(Math.max(0, cardAccount.balance - cardCreditAmount)),
  };

  let updatedLinkedDebt: DebtItem | undefined;
  if (linkedDebt && linkedDebt.status !== 'saldada') {
    const debtCurr: CurrencyCode = getDebtCurrency(linkedDebt);
    const debtDelta = fromUsdWithRates(amountUsd, debtCurr, exchangeRate, rates);
    const nextRemaining = roundCurrency(Math.max(0, linkedDebt.remainingAmount - debtDelta));
    const isSettled = nextRemaining <= 0.01;
    const nextPaidInstallments = isSettled
      ? linkedDebt.totalInstallments
      : linkedDebt.installmentAmount > 0 && debtDelta >= linkedDebt.installmentAmount * 0.9
        ? Math.min(linkedDebt.totalInstallments, linkedDebt.paidInstallments + 1)
        : linkedDebt.paidInstallments;
    const nextDueDate =
      !isSettled && nextPaidInstallments > linkedDebt.paidInstallments
        ? linkedDebt.dueDay && linkedDebt.dueDay > 0
          ? addBillingCycleDueDate(linkedDebt.nextDueDate, linkedDebt.dueDay, 1)
          : addPeriodToDate(linkedDebt.nextDueDate, linkedDebt.frequency, 1)
        : linkedDebt.nextDueDate || todayStr || formatLocalDate(new Date());

    updatedLinkedDebt = {
      ...linkedDebt,
      remainingAmount: nextRemaining,
      paidInstallments: nextPaidInstallments,
      nextDueDate,
      status: isSettled ? 'saldada' : 'activa',
    };
  }

  return {
    updatedSourceAccount,
    updatedCardAccount,
    updatedLinkedDebt,
    sourceDebitAmount,
    cardCreditAmount,
    amountUsd,
  };
}
