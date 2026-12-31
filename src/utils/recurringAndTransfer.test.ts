import assert from 'node:assert/strict';
import test from 'node:test';
import type { DebtItem, ExchangeRates, FinancialAccount, RecurringExpense } from '../types/finance';
import { buildMonthlyCashflowCalendar } from './calendarEngine';
import {
  applyCardPaymentTransfer,
  fromUsdWithRates,
  getActiveVesRate,
  toUsdWithRates,
} from './debtEngine';
import {
  computeMonthlyRecurringTotalUsd,
  computeRecurringPendingByCategory,
  generateRecurringForMonth,
  markRecurringOccurrencePaid,
} from './recurringEngine';

const sampleRates: ExchangeRates = {
  bcvUsdVes: 50,
  bcvEurVes: 55,
  parallelUsdVes: 60,
  usdtVes: 58,
  manualUsdVes: 54,
  activeRateSource: 'bcv',
};

test('getActiveVesRate returns the selected rate source with safe fallbacks', () => {
  assert.equal(getActiveVesRate({ ...sampleRates, activeRateSource: 'bcv' }), 50);
  assert.equal(getActiveVesRate({ ...sampleRates, activeRateSource: 'paralelo' }), 60);
  assert.equal(getActiveVesRate({ ...sampleRates, activeRateSource: 'usdt' }), 58);
  assert.equal(getActiveVesRate({ ...sampleRates, activeRateSource: 'manual' }), 54);
});

test('toUsdWithRates and fromUsdWithRates convert USD, VES, EUR, and USDT accurately', () => {
  assert.equal(toUsdWithRates(100, 'USD', 50, sampleRates), 100);
  assert.equal(toUsdWithRates(1000, 'VES', 50, sampleRates), 20);
  // 10 EUR * 55 / 50 = 11 USD
  assert.equal(toUsdWithRates(10, 'EUR', 50, sampleRates), 11);
  // 10 USDT * 58 / 50 = 11.6 USD
  assert.equal(toUsdWithRates(10, 'USDT', 50, sampleRates), 11.6);

  assert.equal(fromUsdWithRates(20, 'VES', 50, sampleRates), 1000);
  assert.equal(fromUsdWithRates(11, 'EUR', 50, sampleRates), 10);
  assert.equal(fromUsdWithRates(11.6, 'USDT', 50, sampleRates), 10);
});

test('applyCardPaymentTransfer handles cross-currency VES -> USD payment and floors card balance at 0', () => {
  const source: FinancialAccount = {
    id: 'acc-banesco',
    userId: 'u1',
    name: 'Banesco',
    kind: 'banco',
    balance: 10000,
    creditLimit: 0,
    cutoffDay: 0,
    dueDay: 0,
    currency: 'VES',
  };
  const card: FinancialAccount = {
    id: 'acc-tdc',
    userId: 'u1',
    name: 'Mastercard USD',
    kind: 'tarjeta_credito',
    balance: 80,
    creditLimit: 500,
    cutoffDay: 15,
    dueDay: 25,
    currency: 'USD',
  };
  const linkedDebt: DebtItem = {
    id: 'debt-tdc',
    userId: 'u1',
    title: 'Mastercard USD',
    provider: 'tarjeta_credito',
    currency: 'USD',
    totalAmount: 100,
    initialPaid: 20,
    remainingAmount: 80,
    interestRateApr: 36,
    frequency: 'mensual',
    totalInstallments: 4,
    paidInstallments: 1,
    installmentAmount: 25,
    nextDueDate: '2026-12-25',
    dueDay: 25,
    linkedAccountId: 'acc-tdc',
    status: 'activa',
  };

  // Pay $50 USD from VES bank at 60 Bs/$ -> debits 3000 Bs, reduces card debt to $30, advances installment
  const res = applyCardPaymentTransfer({
    sourceAccount: source,
    cardAccount: card,
    amount: 50,
    amountCurrency: 'USD',
    exchangeRate: 60,
    rates: { ...sampleRates, activeRateSource: 'paralelo' },
    linkedDebt,
    todayStr: '2026-12-19',
  });

  assert.equal(res.sourceDebitAmount, 3000);
  assert.equal(res.cardCreditAmount, 50);
  assert.equal(res.updatedSourceAccount.balance, 7000);
  assert.equal(res.updatedCardAccount.balance, 30);
  assert.ok(res.updatedLinkedDebt);
  assert.equal(res.updatedLinkedDebt.remainingAmount, 30);
  assert.equal(res.updatedLinkedDebt.paidInstallments, 2);
  assert.equal(res.updatedLinkedDebt.status, 'activa');

  // Overpayment floors both card balance and linked debt at 0 and marks debt saldada
  const overpay = applyCardPaymentTransfer({
    sourceAccount: res.updatedSourceAccount,
    cardAccount: res.updatedCardAccount,
    amount: 100,
    amountCurrency: 'USD',
    exchangeRate: 60,
    linkedDebt: res.updatedLinkedDebt,
    todayStr: '2026-12-19',
  });

  assert.equal(overpay.updatedCardAccount.balance, 0);
  assert.equal(overpay.updatedLinkedDebt?.remainingAmount, 0);
  assert.equal(overpay.updatedLinkedDebt?.status, 'saldada');
});

test('generateRecurringForMonth generates mensual, quincenal, semanal occurrences with paid and overdue state', () => {
  const recurrings: RecurringExpense[] = [
    {
      id: 'rec-int',
      userId: 'u1',
      title: 'Internet',
      category: 'Internet',
      amount: 25,
      currency: 'USD',
      frequency: 'mensual',
      dueDay: 10,
      accountId: 'acc-1',
      active: true,
      paidDates: [],
    },
    {
      id: 'rec-gym',
      userId: 'u1',
      title: 'Streaming',
      category: 'Entretenimiento',
      amount: 10,
      currency: 'EUR',
      frequency: 'quincenal',
      dueDay: 5,
      dueDayTwo: 20,
      accountId: 'acc-1',
      active: true,
      paidDates: ['2026-12-05'],
    },
    {
      id: 'rec-paused',
      userId: 'u1',
      title: 'Pausado',
      category: 'Servicios',
      amount: 15,
      currency: 'USD',
      frequency: 'mensual',
      dueDay: 12,
      accountId: 'acc-1',
      active: false,
      paidDates: [],
    },
    {
      id: 'rec-weekly',
      userId: 'u1',
      title: 'Mercado semanal',
      category: 'Comida',
      amount: 1000,
      currency: 'VES',
      frequency: 'semanal',
      dueDay: 1, // Mondays
      accountId: 'acc-1',
      active: true,
      paidDates: [],
    },
  ];

  const occs = generateRecurringForMonth(recurrings, 2026, 11, '2026-12-19', 50, sampleRates);

  const internet = occs.find((o) => o.recurringId === 'rec-int');
  assert.ok(internet);
  assert.equal(internet.date, '2026-12-10');
  assert.equal(internet.isPaid, false);
  assert.equal(internet.isOverdue, true);

  const streamPaid = occs.find((o) => o.recurringId === 'rec-gym' && o.date === '2026-12-05');
  assert.ok(streamPaid);
  assert.equal(streamPaid.isPaid, true);
  assert.equal(streamPaid.isOverdue, false);
  assert.equal(streamPaid.amountUsd, 11);

  const streamUpcoming = occs.find((o) => o.recurringId === 'rec-gym' && o.date === '2026-12-20');
  assert.ok(streamUpcoming);
  assert.equal(streamUpcoming.isPaid, false);
  assert.equal(streamUpcoming.isOverdue, false);

  assert.equal(
    occs.some((o) => o.recurringId === 'rec-paused'),
    false
  );

  // Dec 2026 Mondays: 7, 14, 21, 28
  const weekly = occs.filter((o) => o.recurringId === 'rec-weekly');
  assert.equal(weekly.length, 4);
  assert.equal(weekly[0].amountUsd, 20);

  // Monthly recurring total: 25 + (11 * 2) + (20 * 4) = 127 USD
  assert.equal(computeMonthlyRecurringTotalUsd(recurrings, 50, sampleRates), 127);

  // Pending by category excludes paid 2026-12-05 streaming occurrence
  const pendingByCat = computeRecurringPendingByCategory(occs);
  assert.equal(pendingByCat.internet, 25);
  assert.equal(pendingByCat.entretenimiento, 11);
  assert.equal(pendingByCat.comida, 80);
});

test('markRecurringOccurrencePaid records movement, updates paidDates, and deducts account balance', () => {
  const rec: RecurringExpense = {
    id: 'rec-net',
    userId: 'u1',
    title: 'Fibra',
    category: 'Internet',
    amount: 30,
    currency: 'USD',
    frequency: 'mensual',
    dueDay: 15,
    accountId: 'acc-bs',
    active: true,
    paidDates: [],
  };
  const acc: FinancialAccount = {
    id: 'acc-bs',
    userId: 'u1',
    name: 'Banco Bs',
    kind: 'banco',
    balance: 2500,
    creditLimit: 0,
    cutoffDay: 0,
    dueDay: 0,
    currency: 'VES',
  };

  const res = markRecurringOccurrencePaid({
    recurring: rec,
    occurrenceDate: '2026-12-15',
    paidDate: '2026-12-19',
    account: acc,
    movementId: 'mov-rec-1',
    exchangeRate: 50,
    rates: sampleRates,
  });

  assert.deepEqual(res.updatedRecurring.paidDates, ['2026-12-15']);
  assert.equal(res.movement.recurringId, 'rec-net');
  assert.equal(res.movement.type, 'gasto');
  assert.equal(res.movement.amount, 30);
  // 30 USD * 50 Bs/$ = 1500 Bs deducted
  assert.equal(res.updatedAccount?.balance, 1000);
});

test('buildMonthlyCashflowCalendar includes recurring bills in totals and overdue counts', () => {
  const recurrings: RecurringExpense[] = [
    {
      id: 'rec-1',
      userId: 'u1',
      title: 'Internet',
      category: 'Internet',
      amount: 25,
      currency: 'USD',
      frequency: 'mensual',
      dueDay: 10,
      accountId: 'acc-1',
      active: true,
      paidDates: [],
    },
    {
      id: 'rec-2',
      userId: 'u1',
      title: 'Netflix',
      category: 'Entretenimiento',
      amount: 10,
      currency: 'USD',
      frequency: 'mensual',
      dueDay: 22,
      accountId: 'acc-1',
      active: true,
      paidDates: [],
    },
  ];

  const cal = buildMonthlyCashflowCalendar({
    year: 2026,
    monthIndex: 11,
    debts: [],
    paydays: [],
    recurrings,
    todayStr: '2026-12-19',
    exchangeRate: 50,
    rates: sampleRates,
  });

  assert.equal(cal.monthPayTotalUsd, 35);
  assert.equal(cal.overdueCount, 1);

  const day10 = cal.cells.find((c) => c.dateStr === '2026-12-10');
  assert.ok(day10);
  assert.equal(day10.hasOverdueUnpaid, true);
  assert.equal(day10.recurrings.length, 1);
  assert.equal(day10.payTotalUsd, 25);

  const day22 = cal.cells.find((c) => c.dateStr === '2026-12-22');
  assert.ok(day22);
  assert.equal(day22.recurrings.length, 1);
  assert.equal(day22.payTotalUsd, 10);
});
