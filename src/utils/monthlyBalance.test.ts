import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMonthlyBalanceSummary } from './monthlyBalance';
import type {
  DebtItem,
  FinancialAccount,
  MovementRecord,
  PaydaySchedule,
  PaymentRecord,
  RecurringExpense,
} from '../types/finance';
import type { EarlyPaydayCollection } from './earlyPayday';

test('monthlyBalance: excludes credit card limits, avoids double-counting extra income, excludes early-collected paydays, and separates future-month debts', () => {
  const accounts: FinancialAccount[] = [
    {
      id: 'acc-banesco',
      userId: 'u1',
      name: 'Banesco',
      kind: 'banco',
      balance: 200,
      creditLimit: 0,
      cutoffDay: 1,
      dueDay: 1,
      currency: 'USD',
    },
    {
      id: 'acc-cash',
      userId: 'u1',
      name: 'Efectivo',
      kind: 'efectivo',
      balance: 30, // includes the $30 extra received today
      creditLimit: 0,
      cutoffDay: 1,
      dueDay: 1,
      currency: 'USD',
    },
    {
      id: 'acc-tdc',
      userId: 'u1',
      name: 'Visa',
      kind: 'tarjeta_credito',
      balance: 100,
      creditLimit: 600, // MUST NOT be counted as liquid cash
      cutoffDay: 18,
      dueDay: 5,
      currency: 'USD',
    },
  ];

  const debts: DebtItem[] = [
    {
      id: 'd-dec',
      userId: 'u1',
      title: 'Cashea',
      provider: 'cashea',
      currency: 'USD',
      totalAmount: 144,
      initialPaid: 48,
      remainingAmount: 96, // 2 installments left: 1 in Dec ($48), 1 in Jan ($48)
      interestRateApr: 0,
      frequency: 'quincenal',
      totalInstallments: 3,
      paidInstallments: 1,
      installmentAmount: 48,
      nextDueDate: '2026-12-26',
      linkedAccountId: 'acc-banesco',
      status: 'activa',
    },
  ];

  const paydays: PaydaySchedule[] = [
    {
      id: 'pay-nomina',
      userId: 'u1',
      label: 'Nómina',
      amount: 400,
      frequency: 'quincenal',
      dayOne: 15,
      dayTwo: 30,
      accountId: 'acc-banesco',
    },
    {
      id: 'pay-early',
      userId: 'u1',
      label: 'Bono',
      amount: 100,
      frequency: 'mensual',
      dayOne: 27,
      dayTwo: 0,
      accountId: 'acc-banesco',
    },
  ];

  const earlyCollections: EarlyPaydayCollection[] = [
    {
      id: 'early-1',
      occurrenceId: 'pay-early-2026-12-27',
      paydayId: 'pay-early',
      label: 'Bono',
      scheduledDate: '2026-12-27',
      collectedDate: '2026-12-24',
      amountUsd: 100,
      rateSource: 'bcv',
      exchangeRateAtCollection: 100,
      amountVesLocked: 10000,
      accountId: 'acc-banesco',
    },
  ];

  const recurrings: RecurringExpense[] = [
    {
      id: 'rec-net',
      userId: 'u1',
      title: 'Internet',
      category: 'Internet',
      amount: 25,
      currency: 'USD',
      frequency: 'mensual',
      dueDay: 28,
      accountId: 'acc-banesco',
      active: true,
      paidDates: [],
    },
    {
      id: 'rec-paid',
      userId: 'u1',
      title: 'Teléfono',
      category: 'Servicios',
      amount: 10,
      currency: 'USD',
      frequency: 'mensual',
      dueDay: 12,
      accountId: 'acc-banesco',
      active: true,
      paidDates: ['2026-12-12'],
    },
  ];

  const movements: MovementRecord[] = [
    {
      id: 'm1',
      userId: 'u1',
      type: 'ingreso',
      title: 'Extra hoy',
      category: 'Otros',
      amount: 30,
      currency: 'USD',
      date: '2026-12-24',
      accountId: 'acc-cash',
    },
    {
      id: 'm2',
      userId: 'u1',
      type: 'gasto',
      title: 'Café',
      category: 'Comida',
      amount: 15,
      currency: 'USD',
      date: '2026-12-24',
      accountId: 'acc-banesco',
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 'p1',
      userId: 'u1',
      debtId: 'd-dec',
      debtTitle: 'Cashea',
      amount: 48,
      currency: 'USD',
      paidDate: '2026-12-12',
      installmentNumber: 1,
      accountId: 'acc-banesco',
    },
  ];

  const summary = computeMonthlyBalanceSummary({
    accounts,
    debts,
    paydays,
    movements,
    payments,
    recurrings,
    earlyCollections,
    todayStr: '2026-12-24',
    exchangeRate: 100,
  });

  // Real liquid excludes Visa card
  assert.equal(summary.liquidTodayUsd, 230);
  // Only Dec 30 payday ($400) remains — Dec 15 is past and Dec 27 Bono was collected early
  assert.equal(summary.pendingIncomeMonthUsd, 400);
  assert.equal(summary.pendingIncomeCount, 1);
  // Only Dec 26 Cashea installment ($48) + unpaid Dec 28 Internet ($25)
  assert.equal(summary.pendingDebtsMonthUsd, 48);
  assert.equal(summary.pendingRecurringsMonthUsd, 25);
  assert.equal(summary.pendingObligationsMonthUsd, 73);
  // 230 + 400 - 73 = 557 (NO double-counting of the $30 extra or $15 spent!)
  assert.equal(summary.projectedMonthEndUsd, 557);
  assert.equal(summary.monthStatus, 'sobra');
  // Informational month-to-date totals
  assert.equal(summary.receivedThisMonthUsd, 30);
  assert.equal(summary.spentThisMonthUsd, 63); // 15 expense + 48 payment
  // Full debt across ALL months (reference only)
  assert.equal(summary.totalDebtRemainingUsd, 96);
});

test('monthlyBalance: flags shortfall when projected closing balance is negative', () => {
  const summary = computeMonthlyBalanceSummary({
    accounts: [
      {
        id: 'a1',
        userId: 'u1',
        name: 'Banesco',
        kind: 'banco',
        balance: 20,
        creditLimit: 0,
        cutoffDay: 1,
        dueDay: 1,
        currency: 'USD',
      },
    ],
    debts: [],
    paydays: [],
    movements: [],
    payments: [],
    recurrings: [
      {
        id: 'r1',
        userId: 'u1',
        title: 'Alquiler',
        category: 'Vivienda',
        amount: 100,
        currency: 'USD',
        frequency: 'mensual',
        dueDay: 28,
        accountId: 'a1',
        active: true,
        paidDates: [],
      },
    ],
    todayStr: '2026-12-24',
    exchangeRate: 100,
  });

  assert.equal(summary.projectedMonthEndUsd, -80);
  assert.equal(summary.monthStatus, 'falta');
});
