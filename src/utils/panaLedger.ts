import { toUsdBalance, roundCurrency } from './debtEngine';
import { formatMoney, formatShortDate } from './formatters';

export type PanaDirection = 'me_deben' | 'le_debo';

export interface PanaLoanEntry {
  id: string;
  friendName: string;
  direction: PanaDirection;
  currency: 'USD' | 'VES';
  totalAmount: number;
  remainingAmount: number;
  loanDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  note?: string;
  settled: boolean;
  settledDate?: string;
}

export interface PanaSummary {
  owedToMeUsd: number;
  iOweUsd: number;
  netBalanceUsd: number; // positive = friends owe me more than I owe
  activeCount: number;
  settledCount: number;
}

export function computePanaSummary(
  entries: PanaLoanEntry[],
  exchangeRate: number
): PanaSummary {
  let owedToMeUsd = 0;
  let iOweUsd = 0;
  let activeCount = 0;
  let settledCount = 0;

  for (const entry of entries) {
    if (entry.settled || entry.remainingAmount <= 0) {
      settledCount += 1;
      continue;
    }
    activeCount += 1;
    const usd = toUsdBalance(entry.remainingAmount, entry.currency, exchangeRate);
    if (entry.direction === 'me_deben') {
      owedToMeUsd += usd;
    } else {
      iOweUsd += usd;
    }
  }

  return {
    owedToMeUsd: roundCurrency(owedToMeUsd),
    iOweUsd: roundCurrency(iOweUsd),
    netBalanceUsd: roundCurrency(owedToMeUsd - iOweUsd),
    activeCount,
    settledCount,
  };
}

export function applyPanaPartialPayment(
  entry: PanaLoanEntry,
  amount: number,
  paymentDate: string
): PanaLoanEntry {
  const safeAmount = Math.max(0, Number(amount) || 0);
  const nextRemaining =
    entry.currency === 'VES'
      ? Math.max(0, Math.round(entry.remainingAmount - safeAmount))
      : Math.max(0, roundCurrency(entry.remainingAmount - safeAmount));
  const isSettled = nextRemaining <= 0.009;

  return {
    ...entry,
    remainingAmount: isSettled ? 0 : nextRemaining,
    settled: isSettled,
    settledDate: isSettled ? paymentDate : entry.settledDate,
  };
}

export function buildPanaReminderMessage(entry: PanaLoanEntry): string {
  const amountLabel = formatMoney(entry.remainingAmount, entry.currency);
  const dateLabel = formatShortDate(entry.loanDate);
  if (entry.direction === 'me_deben') {
    const duePart = entry.dueDate ? ` para el ${formatShortDate(entry.dueDate)}` : '';
    const notePart = entry.note?.trim() ? ` (${entry.note.trim()})` : '';
    return `Hola ${entry.friendName}, te recuerdo que quedan pendientes ${amountLabel} del préstamo del ${dateLabel}${notePart}${duePart}. ¡Gracias pana!`;
  }
  const notePart = entry.note?.trim() ? ` (${entry.note.trim()})` : '';
  return `Hola ${entry.friendName}, te confirmo que tengo pendiente pagarte ${amountLabel} del ${dateLabel}${notePart}.`;
}

export function loadPanaEntries(scopeKey: string): PanaLoanEntry[] {
  try {
    const raw = localStorage.getItem(`salda_pana_ledger_${scopeKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePanaEntries(scopeKey: string, entries: PanaLoanEntry[]): void {
  try {
    localStorage.setItem(`salda_pana_ledger_${scopeKey}`, JSON.stringify(entries));
  } catch {
    // ignore storage quota errors
  }
}
