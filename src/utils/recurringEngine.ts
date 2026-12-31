import type {
  CurrencyCode,
  ExchangeRates,
  FinancialAccount,
  MovementRecord,
  RecurringExpense,
} from '../types/finance';
import {
  applyQuickMovementToAccount,
  daysInMonth,
  formatLocalDate,
  roundCurrency,
  toUsdWithRates,
} from './debtEngine';

export interface RecurringOccurrence {
  id: string;
  recurringId: string;
  title: string;
  category: string;
  date: string; // YYYY-MM-DD
  amount: number;
  currency: CurrencyCode;
  amountUsd: number;
  frequency: RecurringExpense['frequency'];
  accountId: string;
  isPaid: boolean;
  isOverdue: boolean;
  notes?: string;
}

export const RECURRING_CATEGORY_OPTIONS = [
  'Servicios',
  'Vivienda',
  'Internet',
  'Entretenimiento',
  'Comida',
  'Transporte',
  'Salud',
  'Educación',
  'Otro',
];

export const RECURRING_PRESETS: Array<{
  title: string;
  category: string;
  amount: number;
  currency: CurrencyCode;
  dueDay: number;
}> = [
  { title: 'Internet / Fibra', category: 'Internet', amount: 25, currency: 'USD', dueDay: 5 },
  { title: 'Alquiler / Condominio', category: 'Vivienda', amount: 180, currency: 'USD', dueDay: 1 },
  { title: 'Teléfono / Datos', category: 'Servicios', amount: 10, currency: 'USD', dueDay: 12 },
  { title: 'Streaming (Netflix / Spotify)', category: 'Entretenimiento', amount: 8, currency: 'USD', dueDay: 20 },
  { title: 'Electricidad / Agua', category: 'Servicios', amount: 12, currency: 'USD', dueDay: 15 },
];

export function generateRecurringForMonth(
  recurrings: RecurringExpense[],
  year: number,
  monthIndex: number,
  todayStr: string,
  exchangeRate = 52,
  rates?: Partial<ExchangeRates>
): RecurringOccurrence[] {
  const totalDays = daysInMonth(year, monthIndex);
  const results: RecurringOccurrence[] = [];

  for (const item of recurrings) {
    if (!item.active) continue;
    const paidSet = new Set(item.paidDates ?? []);
    const amountUsd = toUsdWithRates(item.amount, item.currency, exchangeRate, rates);

    if (item.frequency === 'semanal') {
      const targetJsDay = ((item.dueDay % 7) + 7) % 7; // 7 -> 0 (Sun)
      for (let d = 1; d <= totalDays; d++) {
        const dt = new Date(year, monthIndex, d, 12, 0, 0, 0);
        if (dt.getDay() === targetJsDay) {
          const dateStr = formatLocalDate(dt);
          const isPaid = paidSet.has(dateStr);
          results.push({
            id: `${item.id}-${dateStr}`,
            recurringId: item.id,
            title: item.title,
            category: item.category,
            date: dateStr,
            amount: item.amount,
            currency: item.currency,
            amountUsd,
            frequency: item.frequency,
            accountId: item.accountId,
            isPaid,
            isOverdue: !isPaid && dateStr < todayStr,
            notes: item.notes,
          });
        }
      }
      continue;
    }

    const rawDays =
      item.frequency === 'quincenal'
        ? [item.dueDay, item.dueDayTwo && item.dueDayTwo > 0 ? item.dueDayTwo : 30]
        : [item.dueDay];

    const used = new Set<number>();
    for (const rawDay of rawDays) {
      const clamped = Math.min(Math.max(1, Math.round(rawDay || 1)), totalDays);
      if (used.has(clamped)) continue;
      used.add(clamped);

      const dt = new Date(year, monthIndex, clamped, 12, 0, 0, 0);
      const dateStr = formatLocalDate(dt);
      const isPaid = paidSet.has(dateStr);

      results.push({
        id: `${item.id}-${dateStr}`,
        recurringId: item.id,
        title: item.title,
        category: item.category,
        date: dateStr,
        amount: item.amount,
        currency: item.currency,
        amountUsd,
        frequency: item.frequency,
        accountId: item.accountId,
        isPaid,
        isOverdue: !isPaid && dateStr < todayStr,
        notes: item.notes,
      });
    }
  }

  return results.sort((a, b) => a.date.localeCompare(b.date));
}

export function computeMonthlyRecurringTotalUsd(
  recurrings: RecurringExpense[],
  exchangeRate = 52,
  rates?: Partial<ExchangeRates>
): number {
  let total = 0;
  for (const item of recurrings) {
    if (!item.active) continue;
    const perOccurrenceUsd = toUsdWithRates(item.amount, item.currency, exchangeRate, rates);
    const multiplier =
      item.frequency === 'semanal' ? 4 : item.frequency === 'quincenal' ? 2 : 1;
    total += perOccurrenceUsd * multiplier;
  }
  return roundCurrency(total);
}

export function computeRecurringPendingByCategory(
  occurrences: RecurringOccurrence[]
): Record<string, number> {
  const map: Record<string, number> = {};
  for (const occ of occurrences) {
    if (occ.isPaid) continue;
    const key = occ.category
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    map[key] = roundCurrency((map[key] ?? 0) + occ.amountUsd);
  }
  return map;
}

export function markRecurringOccurrencePaid(params: {
  recurring: RecurringExpense;
  occurrenceDate: string;
  paidDate: string;
  account?: FinancialAccount;
  movementId: string;
  exchangeRate: number;
  rates?: Partial<ExchangeRates>;
}): {
  updatedRecurring: RecurringExpense;
  movement: MovementRecord;
  updatedAccount?: FinancialAccount;
} {
  const { recurring, occurrenceDate, paidDate, account, movementId, exchangeRate, rates } = params;
  const prevPaid = Array.isArray(recurring.paidDates) ? recurring.paidDates : [];
  const nextPaidSet = new Set(prevPaid);
  nextPaidSet.add(occurrenceDate);
  const nextPaidDates = Array.from(nextPaidSet).sort().slice(-36);

  const updatedRecurring: RecurringExpense = {
    ...recurring,
    paidDates: nextPaidDates,
  };

  const movement: MovementRecord = {
    id: movementId,
    userId: recurring.userId,
    type: 'gasto',
    title: `${recurring.title} (Fijo)`,
    category: recurring.category,
    paymentMethod: 'transferencia',
    amount: recurring.amount,
    currency: recurring.currency,
    date: paidDate,
    accountId: recurring.accountId,
    recurringId: recurring.id,
  };

  const updatedAccount = account
    ? applyQuickMovementToAccount(account, movement, exchangeRate, rates)
    : undefined;

  return { updatedRecurring, movement, updatedAccount };
}
