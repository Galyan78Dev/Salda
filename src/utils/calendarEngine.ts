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
  formatLocalDate,
  generatePendingInstallments,
  parseLocalDate,
  roundCurrency,
  toUsdWithRates,
  type PaydayOccurrence,
  type ScheduledInstallment,
} from './debtEngine';
import { generateRecurringForMonth, type RecurringOccurrence } from './recurringEngine';

export type CalendarFilterMode = 'todos' | 'pagar' | 'cobrar' | 'tarjetas';

export interface CalendarPaydayEntry extends PaydayOccurrence {
  isReceived: boolean;
}

export interface CalendarPaidInstallmentEntry {
  id: string;
  debtId: string;
  debtTitle: string;
  amountUsd: number;
  nativeAmount: number;
  currency: 'USD' | 'VES';
  paidDate: string;
  installmentNumber: number;
  accountId: string;
  isCard: boolean;
}

export interface CalendarDayCell {
  key: string;
  dateStr: string | null;
  dayNumber: number | null;
  isToday: boolean;
  isPast: boolean;
  hasOverdueUnpaid: boolean;
  allPastSettled: boolean;
  payTotalUsd: number;
  receiveTotalUsd: number;
  paidTotalUsd: number;
  receivedPastTotalUsd: number;
  movementsSpentUsd: number;
  installments: ScheduledInstallment[];
  paidInstallments: CalendarPaidInstallmentEntry[];
  paydays: CalendarPaydayEntry[];
  recurrings: RecurringOccurrence[];
  movements: MovementRecord[];
}

export interface CalendarDayGroup {
  dateStr: string;
  isPast: boolean;
  netUsd: number;
  payTotalUsd: number;
  receiveTotalUsd: number;
  paidTotalUsd: number;
  receivedPastTotalUsd: number;
  installments: ScheduledInstallment[];
  paidInstallments: CalendarPaidInstallmentEntry[];
  paydays: CalendarPaydayEntry[];
  recurrings: RecurringOccurrence[];
  movements: MovementRecord[];
}

export interface MonthlyCashflowCalendar {
  year: number;
  monthIndex: number; // 0..11
  monthLabel: string;
  cells: CalendarDayCell[];
  monthPayTotalUsd: number;
  monthReceiveTotalUsd: number;
  monthReceivedPastTotalUsd: number;
  monthPaidTotalUsd: number;
  overdueCount: number;
  filteredPayTotalUsd: number;
  filteredReceiveTotalUsd: number;
  upcomingGroups: CalendarDayGroup[];
}

const SPANISH_FULL_MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/**
 * Generates payday occurrences strictly falling within a target (year, monthIndex),
 * regardless of whether the day is before or after todayStr, so the full monthly
 * calendar grid displays every income day cleanly.
 */
export function generatePaydaysForMonth(
  paydays: PaydaySchedule[],
  year: number,
  monthIndex: number
): PaydayOccurrence[] {
  const totalDays = daysInMonth(year, monthIndex);
  const results: PaydayOccurrence[] = [];

  for (const payday of paydays) {
    if (payday.frequency === 'semanal') {
      const targetJsDay = ((payday.dayOne % 7) + 7) % 7; // 7 -> 0 (Sun), 1 -> 1 (Mon)
      for (let d = 1; d <= totalDays; d++) {
        const dt = new Date(year, monthIndex, d, 12, 0, 0, 0);
        if (dt.getDay() === targetJsDay) {
          const dateStr = formatLocalDate(dt);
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
      continue;
    }

    const rawDays =
      payday.frequency === 'quincenal'
        ? [payday.dayOne, payday.dayTwo > 0 ? payday.dayTwo : 30]
        : [payday.dayOne];

    const usedDays = new Set<number>();
    for (const rawDay of rawDays) {
      const clampedDay = Math.min(Math.max(1, Math.round(rawDay)), totalDays);
      if (usedDays.has(clampedDay)) continue;
      usedDays.add(clampedDay);

      const dt = new Date(year, monthIndex, clampedDay, 12, 0, 0, 0);
      const dateStr = formatLocalDate(dt);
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

  return results.sort((a, b) => a.date.localeCompare(b.date));
}

export function isCardInstallment(
  inst: ScheduledInstallment,
  accounts?: FinancialAccount[]
): boolean {
  if (inst.provider === 'tarjeta_credito') return true;
  const linked = accounts?.find((a) => a.id === inst.linkedAccountId);
  return linked?.kind === 'tarjeta_credito';
}

export function buildMonthlyCashflowCalendar(params: {
  year: number;
  monthIndex: number;
  debts: DebtItem[];
  paydays: PaydaySchedule[];
  payments?: PaymentRecord[];
  movements?: MovementRecord[];
  recurrings?: RecurringExpense[];
  accounts?: FinancialAccount[];
  todayStr: string;
  alertDaysBefore?: number;
  filter?: CalendarFilterMode;
  exchangeRate?: number;
  rates?: Partial<ExchangeRates>;
  collectedOccurrenceIds?: Set<string>;
}): MonthlyCashflowCalendar {
  const {
    year,
    monthIndex,
    debts,
    paydays,
    payments = [],
    movements = [],
    recurrings = [],
    accounts,
    todayStr,
    alertDaysBefore = 3,
    filter = 'todos',
    exchangeRate = 52,
    rates,
    collectedOccurrenceIds,
  } = params;

  const normalized = new Date(year, monthIndex, 1, 12, 0, 0, 0);
  const targetYear = normalized.getFullYear();
  const targetMonth = normalized.getMonth();
  const monthPrefix = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-`;
  const totalDays = daysInMonth(targetYear, targetMonth);

  // Monday-first grid offset: JS getDay() returns 0=Sun..6=Sat -> (day + 6) % 7 gives 0=Mon..6=Sun
  const firstDayOffset = (normalized.getDay() + 6) % 7;

  const allPendingInstallments = generatePendingInstallments(
    debts,
    todayStr,
    alertDaysBefore,
    accounts,
    exchangeRate
  );

  // Pending / unpaid installments due within this month (includes overdue items due earlier in the month!)
  const monthInstallmentsAll = allPendingInstallments.filter((inst) =>
    inst.dueDate.startsWith(monthPrefix)
  );

  // Paid installments recorded in this month
  const monthPaidAll: CalendarPaidInstallmentEntry[] = payments
    .filter((p) => p.paidDate.startsWith(monthPrefix))
    .map((p) => {
      const curr = p.currency === 'VES' ? 'VES' : 'USD';
      const debt = debts.find((d) => d.id === p.debtId);
      const linkedAcc = accounts?.find((a) => a.id === p.accountId);
      return {
        id: p.id,
        debtId: p.debtId,
        debtTitle: p.debtTitle,
        amountUsd: toUsdWithRates(p.amount, curr, exchangeRate, rates),
        nativeAmount: p.amount,
        currency: curr,
        paidDate: p.paidDate,
        installmentNumber: p.installmentNumber,
        accountId: p.accountId,
        isCard: debt?.provider === 'tarjeta_credito' || linkedAcc?.kind === 'tarjeta_credito',
      };
    });

  // Recurring bills / subscriptions occurring in this month
  const monthRecurringsAll = generateRecurringForMonth(
    recurrings,
    targetYear,
    targetMonth,
    todayStr,
    exchangeRate,
    rates
  );

  // All payday occurrences in this month, tagged whether already received (past date or collected early)
  const monthPaydaysAll: CalendarPaydayEntry[] = generatePaydaysForMonth(
    paydays,
    targetYear,
    targetMonth
  ).map((occ) => ({
    ...occ,
    isReceived: occ.date < todayStr || Boolean(collectedOccurrenceIds?.has(occ.id)),
  }));

  const monthMovementsAll = movements.filter((m) => m.date.startsWith(monthPrefix));

  // Unpaid pending + overdue installments & recurring bills count toward Por pagar; paid items do NOT
  const monthPayTotalUsd = roundCurrency(
    monthInstallmentsAll.reduce((sum, i) => sum + i.amount, 0) +
      monthRecurringsAll.filter((r) => !r.isPaid).reduce((sum, r) => sum + r.amountUsd, 0)
  );
  const monthPaidTotalUsd = roundCurrency(
    monthPaidAll.reduce((sum, p) => sum + p.amountUsd, 0) +
      monthRecurringsAll.filter((r) => r.isPaid).reduce((sum, r) => sum + r.amountUsd, 0)
  );

  // Past paydays (< todayStr) already occurred/received -> do NOT count them in remaining Por cobrar
  const monthReceiveTotalUsd = roundCurrency(
    monthPaydaysAll
      .filter((p) => !p.isReceived)
      .reduce((sum, p) => sum + p.amount, 0)
  );
  const monthReceivedPastTotalUsd = roundCurrency(
    monthPaydaysAll
      .filter((p) => p.isReceived)
      .reduce((sum, p) => sum + p.amount, 0)
  );

  const overdueCount =
    monthInstallmentsAll.filter((i) => i.alert.level === 'vencida').length +
    monthRecurringsAll.filter((r) => r.isOverdue).length;

  const filteredInstallments =
    filter === 'cobrar'
      ? []
      : filter === 'tarjetas'
        ? monthInstallmentsAll.filter((i) => isCardInstallment(i, accounts))
        : monthInstallmentsAll;

  const filteredPaid =
    filter === 'cobrar'
      ? []
      : filter === 'tarjetas'
        ? monthPaidAll.filter((p) => p.isCard)
        : monthPaidAll;

  const filteredRecurrings =
    filter === 'cobrar' || filter === 'tarjetas' ? [] : monthRecurringsAll;

  const filteredPaydays =
    filter === 'pagar' || filter === 'tarjetas' ? [] : monthPaydaysAll;

  const filteredPayTotalUsd = roundCurrency(
    filteredInstallments.reduce((sum, i) => sum + i.amount, 0) +
      filteredRecurrings.filter((r) => !r.isPaid).reduce((sum, r) => sum + r.amountUsd, 0)
  );
  const filteredReceiveTotalUsd = roundCurrency(
    filteredPaydays
      .filter((p) => !p.isReceived)
      .reduce((sum, p) => sum + p.amount, 0)
  );

  const installmentsByDate = new Map<string, ScheduledInstallment[]>();
  for (const inst of filteredInstallments) {
    const arr = installmentsByDate.get(inst.dueDate) ?? [];
    arr.push(inst);
    installmentsByDate.set(inst.dueDate, arr);
  }

  const paidByDate = new Map<string, CalendarPaidInstallmentEntry[]>();
  for (const p of filteredPaid) {
    const arr = paidByDate.get(p.paidDate) ?? [];
    arr.push(p);
    paidByDate.set(p.paidDate, arr);
  }

  const paydaysByDate = new Map<string, CalendarPaydayEntry[]>();
  for (const p of filteredPaydays) {
    const arr = paydaysByDate.get(p.date) ?? [];
    arr.push(p);
    paydaysByDate.set(p.date, arr);
  }

  const recurringsByDate = new Map<string, RecurringOccurrence[]>();
  for (const r of filteredRecurrings) {
    const arr = recurringsByDate.get(r.date) ?? [];
    arr.push(r);
    recurringsByDate.set(r.date, arr);
  }

  const movementsByDate = new Map<string, MovementRecord[]>();
  for (const m of monthMovementsAll) {
    const arr = movementsByDate.get(m.date) ?? [];
    arr.push(m);
    movementsByDate.set(m.date, arr);
  }

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < firstDayOffset; i++) {
    cells.push({
      key: `empty-${i}`,
      dateStr: null,
      dayNumber: null,
      isToday: false,
      isPast: false,
      hasOverdueUnpaid: false,
      allPastSettled: false,
      payTotalUsd: 0,
      receiveTotalUsd: 0,
      paidTotalUsd: 0,
      receivedPastTotalUsd: 0,
      movementsSpentUsd: 0,
      installments: [],
      paidInstallments: [],
      paydays: [],
      recurrings: [],
      movements: [],
    });
  }

  for (let day = 1; day <= totalDays; day++) {
    const dateStr = `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const isPast = dateStr < todayStr;
    const isToday = dateStr === todayStr;
    const dayInst = installmentsByDate.get(dateStr) ?? [];
    const dayPaid = paidByDate.get(dateStr) ?? [];
    const dayRec = recurringsByDate.get(dateStr) ?? [];
    const dayPay = paydaysByDate.get(dateStr) ?? [];
    const dayMovs = movementsByDate.get(dateStr) ?? [];

    const payTotalUsd = roundCurrency(
      dayInst.reduce((sum, i) => sum + i.amount, 0) +
        dayRec.filter((r) => !r.isPaid).reduce((sum, r) => sum + r.amountUsd, 0)
    );
    const paidTotalUsd = roundCurrency(
      dayPaid.reduce((sum, p) => sum + p.amountUsd, 0) +
        dayRec.filter((r) => r.isPaid).reduce((sum, r) => sum + r.amountUsd, 0)
    );
    const receiveTotalUsd = roundCurrency(
      dayPay.filter((p) => !p.isReceived).reduce((sum, p) => sum + p.amount, 0)
    );
    const receivedPastTotalUsd = roundCurrency(
      dayPay.filter((p) => p.isReceived).reduce((sum, p) => sum + p.amount, 0)
    );
    const movementsSpentUsd = roundCurrency(
      dayMovs
        .filter((m) => m.type === 'gasto')
        .reduce((sum, m) => sum + toUsdWithRates(m.amount, m.currency, exchangeRate, rates), 0)
    );
    const hasOverdueUnpaid =
      dayInst.some((i) => i.alert.level === 'vencida') ||
      dayRec.some((r) => r.isOverdue);
    const allPastSettled =
      isPast && !hasOverdueUnpaid && dayInst.length === 0 && dayRec.every((r) => r.isPaid);

    cells.push({
      key: dateStr,
      dateStr,
      dayNumber: day,
      isToday,
      isPast,
      hasOverdueUnpaid,
      allPastSettled,
      payTotalUsd,
      receiveTotalUsd,
      paidTotalUsd,
      receivedPastTotalUsd,
      movementsSpentUsd,
      installments: dayInst,
      paidInstallments: dayPaid,
      paydays: dayPay,
      recurrings: dayRec,
      movements: dayMovs,
    });
  }

  // Group all entries in the viewed month
  const groupDates = new Set<string>();
  for (const inst of filteredInstallments) {
    groupDates.add(inst.dueDate);
  }
  for (const p of filteredPaid) {
    groupDates.add(p.paidDate);
  }
  for (const r of filteredRecurrings) {
    groupDates.add(r.date);
  }
  for (const p of filteredPaydays) {
    groupDates.add(p.date);
  }

  const sortedDates = Array.from(groupDates).sort((a, b) => a.localeCompare(b));
  const upcomingGroups: CalendarDayGroup[] = sortedDates.map((dateStr) => {
    const inst = installmentsByDate.get(dateStr) ?? [];
    const paid = paidByDate.get(dateStr) ?? [];
    const rec = recurringsByDate.get(dateStr) ?? [];
    const pay = paydaysByDate.get(dateStr) ?? [];
    const dayMovs = movementsByDate.get(dateStr) ?? [];
    const payTotalUsd = roundCurrency(
      inst.reduce((s, item) => s + item.amount, 0) +
        rec.filter((item) => !item.isPaid).reduce((s, item) => s + item.amountUsd, 0)
    );
    const paidTotalUsd = roundCurrency(
      paid.reduce((s, item) => s + item.amountUsd, 0) +
        rec.filter((item) => item.isPaid).reduce((s, item) => s + item.amountUsd, 0)
    );
    const receiveTotalUsd = roundCurrency(
      pay.filter((item) => !item.isReceived).reduce((s, item) => s + item.amount, 0)
    );
    const receivedPastTotalUsd = roundCurrency(
      pay.filter((item) => item.isReceived).reduce((s, item) => s + item.amount, 0)
    );
    return {
      dateStr,
      isPast: dateStr < todayStr,
      netUsd: roundCurrency(receiveTotalUsd - payTotalUsd),
      payTotalUsd,
      receiveTotalUsd,
      paidTotalUsd,
      receivedPastTotalUsd,
      installments: inst,
      paidInstallments: paid,
      paydays: pay,
      recurrings: rec,
      movements: dayMovs,
    };
  });

  const currentYear = parseLocalDate(todayStr).getFullYear();
  const baseMonthName = SPANISH_FULL_MONTHS[targetMonth] ?? 'Mes';
  const monthLabel =
    targetYear === currentYear ? baseMonthName : `${baseMonthName} ${targetYear}`;

  return {
    year: targetYear,
    monthIndex: targetMonth,
    monthLabel,
    cells,
    monthPayTotalUsd,
    monthReceiveTotalUsd,
    monthReceivedPastTotalUsd,
    monthPaidTotalUsd,
    overdueCount,
    filteredPayTotalUsd,
    filteredReceiveTotalUsd,
    upcomingGroups,
  };
}

export function formatCalendarCellAmount(
  amountUsd: number,
  currency: 'USD' | 'VES',
  exchangeRate = 52,
  masked = false
): string {
  if (masked) return '••';
  const safeUsd = Math.max(0, amountUsd);
  if (currency === 'USD') {
    if (safeUsd > 0 && safeUsd < 1) {
      return `$${safeUsd.toFixed(2)}`;
    }
    return `$${Math.round(safeUsd)}`;
  }
  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 52;
  const ves = Math.round(safeUsd * safeRate);
  if (ves >= 100000) {
    return `${Math.round(ves / 1000)}k`;
  }
  if (ves >= 1000) {
    const kVal = (ves / 1000).toFixed(1).replace(/\.0$/, '');
    return `${kVal}k`;
  }
  return `Bs${ves}`;
}

export function formatCalendarGroupHeading(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Hoy';
  const date = parseLocalDate(dateStr);
  const weekday = date.toLocaleDateString('es-ES', { weekday: 'long' });
  const day = date.getDate();
  const month = date.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  const capWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return `${capWeekday}, ${day} ${month}.`;
}
