import type {
  DebtItem,
  FinancialAccount,
  PaydaySchedule,
  RecurringExpense,
} from '../types/finance';
import {
  analyzePaydayCashflow,
  generatePendingInstallments,
  getDebtCurrency,
  toUsdBalance,
} from './debtEngine';
import { generateRecurringForMonth } from './recurringEngine';

export type AlertSeverity = 'vencida' | 'hoy' | 'proxima' | 'cobertura';

export interface SmartAlertItem {
  id: string;
  kind: 'deuda' | 'recurrente' | 'cobertura';
  severity: AlertSeverity;
  title: string;
  subtitle: string;
  dueDate: string; // YYYY-MM-DD
  amount: number;
  currency: 'USD' | 'VES';
  debtId?: string;
}

export interface NotificationSettings {
  enabled: boolean;
  daysBefore: number;
  reminderHour: number; // 0..23
  lastNotifiedDate?: string;
}

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  enabled: false,
  daysBefore: 3,
  reminderHour: 9,
};

export function buildAlertsList(params: {
  debts: DebtItem[];
  recurrings: RecurringExpense[];
  paydays: PaydaySchedule[];
  accounts: FinancialAccount[];
  todayStr: string;
  alertDaysBefore: number;
  exchangeRate: number;
}): SmartAlertItem[] {
  const { debts, recurrings, paydays, accounts, todayStr, alertDaysBefore, exchangeRate } = params;
  const alerts: SmartAlertItem[] = [];
  const horizonDays = Math.max(3, alertDaysBefore + 4);

  const liquidUsd = accounts
    .filter((a) => a.kind !== 'tarjeta_credito')
    .reduce((sum, a) => sum + Math.max(0, toUsdBalance(a.balance, a.currency, exchangeRate)), 0);

  const installments = generatePendingInstallments(
    debts.filter((d) => d.status === 'activa' && d.remainingAmount > 0),
    todayStr,
    alertDaysBefore,
    accounts,
    exchangeRate
  );
  const coverageMap = analyzePaydayCashflow(installments, paydays, todayStr, liquidUsd);

  const seenDebtIds = new Set<string>();
  for (const inst of installments) {
    if (seenDebtIds.has(inst.debtId)) continue;
    seenDebtIds.add(inst.debtId);

    const daysUntil = inst.alert.daysUntil;
    const cov = coverageMap[inst.id];
    const debt = debts.find((d) => d.id === inst.debtId);
    if (!debt) continue;
    const currency = getDebtCurrency(debt);

    if (daysUntil < 0) {
      alerts.push({
        id: `alert-debt-${debt.id}`,
        kind: 'deuda',
        severity: 'vencida',
        title: debt.title,
        subtitle: `Vencida hace ${Math.abs(daysUntil)} ${Math.abs(daysUntil) === 1 ? 'día' : 'días'}`,
        dueDate: inst.dueDate,
        amount: inst.nativeAmount,
        currency,
        debtId: debt.id,
      });
    } else if (daysUntil === 0) {
      alerts.push({
        id: `alert-debt-${debt.id}`,
        kind: 'deuda',
        severity: 'hoy',
        title: debt.title,
        subtitle: 'Vence hoy',
        dueDate: inst.dueDate,
        amount: inst.nativeAmount,
        currency,
        debtId: debt.id,
      });
    } else if (daysUntil <= horizonDays) {
      alerts.push({
        id: `alert-debt-${debt.id}`,
        kind: 'deuda',
        severity: cov && !cov.coveredInFull ? 'cobertura' : 'proxima',
        title: debt.title,
        subtitle:
          cov && !cov.coveredInFull
            ? `En ${daysUntil} ${daysUntil === 1 ? 'día' : 'días'} · Saldo insuficiente`
            : `Vence en ${daysUntil} ${daysUntil === 1 ? 'día' : 'días'}`,
        dueDate: inst.dueDate,
        amount: inst.nativeAmount,
        currency,
        debtId: debt.id,
      });
    }
  }

  // Recurring expenses due soon or overdue this month
  const [yStr, mStr] = todayStr.split('-');
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  if (Number.isFinite(year) && Number.isFinite(monthIdx)) {
    const recs = generateRecurringForMonth(recurrings, year, monthIdx, todayStr, exchangeRate);
    const todayMs = new Date(`${todayStr}T00:00:00`).getTime();
    for (const occ of recs) {
      if (occ.isPaid) continue;
      const dueMs = new Date(`${occ.date}T00:00:00`).getTime();
      const diffDays = Math.round((dueMs - todayMs) / 86400000);
      if (diffDays <= horizonDays) {
        alerts.push({
          id: `alert-rec-${occ.recurringId}-${occ.date}`,
          kind: 'recurrente',
          severity: diffDays < 0 ? 'vencida' : diffDays === 0 ? 'hoy' : 'proxima',
          title: occ.title,
          subtitle:
            diffDays < 0
              ? `Gasto fijo vencido (${Math.abs(diffDays)}d)`
              : diffDays === 0
                ? 'Gasto fijo vence hoy'
                : `Gasto fijo en ${diffDays}d`,
          dueDate: occ.date,
          amount: occ.amount,
          currency: occ.currency === 'VES' ? 'VES' : 'USD',
        });
      }
    }
  }

  const weight: Record<AlertSeverity, number> = {
    vencida: 0,
    hoy: 1,
    cobertura: 2,
    proxima: 3,
  };

  return alerts.sort((a, b) => {
    const wCmp = weight[a.severity] - weight[b.severity];
    if (wCmp !== 0) return wCmp;
    return a.dueDate.localeCompare(b.dueDate);
  });
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsDate(dateStr: string): string {
  return dateStr.replace(/-/g, '');
}

function addOneDay(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + 1));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}${mm}${dd}`;
}

export function generateAlertsIcs(alerts: SmartAlertItem[], daysBefore = 1): string {
  const safeDays = Math.max(0, Math.min(14, Math.round(daysBefore)));
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Salda//Recordatorios de Pagos//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  for (const alert of alerts) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(alert.dueDate)) continue;
    const dtStart = formatIcsDate(alert.dueDate);
    const dtEnd = addOneDay(alert.dueDate);
    const formattedAmt =
      alert.currency === 'VES'
        ? `Bs ${Math.round(alert.amount).toLocaleString('es-VE')}`
        : `$${alert.amount.toFixed(2)}`;
    const summary = escapeIcsText(`Salda: ${alert.title} (${formattedAmt})`);
    const desc = escapeIcsText(`${alert.subtitle}. Abre Salda para registrar el pago.`);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${alert.id}@salda.app`,
      `DTSTART;VALUE=DATE:${dtStart}`,
      `DTEND;VALUE=DATE:${dtEnd}`,
      `SUMMARY:${summary}`,
      `DESCRIPTION:${desc}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `TRIGGER:-P${safeDays}D`,
      `DESCRIPTION:${summary}`,
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcsFile(icsContent: string, filename = 'salda-recordatorios.ics'): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
