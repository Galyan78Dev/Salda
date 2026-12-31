import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGoalContribution,
  computeGoalProgress,
  computeMonthlyBudgetSummary,
  copyBudgetFromMonth,
  findPreviousMonthBudget,
  formatMonthKey,
  getPreviousMonthKey,
} from './budgetGoalsEngine';
import type {
  FinancialAccount,
  MonthlyBudget,
  MovementRecord,
  PaymentRecord,
  SavingsGoal,
} from '../types/finance';

test('formatMonthKey and getPreviousMonthKey handle year boundaries cleanly', () => {
  assert.equal(formatMonthKey(2026, 11), '2026-12');
  assert.equal(getPreviousMonthKey('2026-12'), '2026-11');
  assert.equal(getPreviousMonthKey('2026-01'), '2025-12');
});

test('computeMonthlyBudgetSummary aggregates USD & VES POS gastos and debt payments into category rows', () => {
  const budget: MonthlyBudget = {
    id: 'budget-2026-12',
    userId: 'u1',
    monthKey: '2026-12',
    categories: [
      {
        id: 'c1',
        name: 'Comida y Mercado',
        categoryKey: 'Comida',
        limitAmount: 100,
        currency: 'USD',
        color: '#A3E635',
        icon: 'utensils',
      },
      {
        id: 'c2',
        name: 'Cuotas del mes',
        categoryKey: 'Cuotas',
        limitAmount: 80,
        currency: 'USD',
        color: '#FB923C',
        icon: 'card',
        includeDebtPayments: true,
      },
    ],
  };

  const movements: MovementRecord[] = [
    {
      id: 'm1',
      userId: 'u1',
      type: 'gasto',
      title: 'Almuerzo POS',
      category: 'Comida',
      paymentMethod: 'pos_tarjeta',
      amount: 25,
      currency: 'USD',
      date: '2026-12-18',
      accountId: 'acc-1',
    },
    {
      id: 'm2',
      userId: 'u1',
      type: 'gasto',
      title: 'Automercado Bs POS',
      category: 'Comida',
      paymentMethod: 'pos_tarjeta',
      amount: 4160, // 4160 / 52 = $80
      currency: 'VES',
      date: '2026-12-18',
      accountId: 'acc-bs',
    },
    {
      id: 'm3',
      userId: 'u1',
      type: 'gasto',
      title: 'Taxi nocturno',
      category: 'Transporte',
      amount: 12,
      currency: 'USD',
      date: '2026-12-18',
      accountId: 'acc-1',
    },
    {
      id: 'm4',
      userId: 'u1',
      type: 'ingreso',
      title: 'Venta extra',
      category: 'Comida',
      amount: 50,
      currency: 'USD',
      date: '2026-12-18',
      accountId: 'acc-1',
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 'pay-1',
      userId: 'u1',
      debtId: 'd1',
      debtTitle: 'Cashea',
      amount: 40,
      currency: 'USD',
      paidDate: '2026-12-10',
      installmentNumber: 1,
      accountId: 'acc-1',
    },
  ];

  const summary = computeMonthlyBudgetSummary({
    budget,
    movements,
    payments,
    monthKey: '2026-12',
    exchangeRate: 52,
  });

  assert.equal(summary.totalLimitUsd, 180);
  // Comida: $25 + $80 = $105 (excedido over $100); Cuotas: $40
  assert.equal(summary.categories[0].spentUsd, 105);
  assert.equal(summary.categories[0].status, 'excedido');
  assert.equal(summary.categories[0].remainingUsd, -5);
  assert.equal(summary.categories[1].spentUsd, 40);
  assert.equal(summary.categories[1].status, 'ok');
  assert.equal(summary.totalSpentUsd, 145);
  assert.equal(summary.totalRemainingUsd, 35);
  // Unbudgeted Transporte ($12); ingreso ignored
  assert.equal(summary.unbudgetedMovements.length, 1);
  assert.equal(summary.unbudgetedSpentUsd, 12);
});

test('findPreviousMonthBudget and copyBudgetFromMonth clone previous categories cleanly', () => {
  const nov: MonthlyBudget = {
    id: 'budget-2026-11',
    userId: 'u1',
    monthKey: '2026-11',
    categories: [
      {
        id: 'nov-1',
        name: 'Comida',
        categoryKey: 'Comida',
        limitAmount: 150,
        currency: 'USD',
        color: '#A3E635',
        icon: 'utensils',
      },
    ],
  };

  const found = findPreviousMonthBudget([nov], '2026-12');
  assert.equal(found?.id, 'budget-2026-11');

  const dec = copyBudgetFromMonth({
    sourceBudget: found!,
    targetMonthKey: '2026-12',
    userId: 'u1',
    idGenerator: (p) => `clone-${p}`,
  });

  assert.equal(dec.monthKey, '2026-12');
  assert.equal(dec.categories.length, 1);
  assert.equal(dec.categories[0].limitAmount, 150);
  assert.notEqual(dec.categories[0].id, 'nov-1');
});

test('computeGoalProgress & applyGoalContribution track savings buckets, linked accounts, and completion state', () => {
  const goal: SavingsGoal = {
    id: 'g-1',
    userId: 'u1',
    title: 'Fondo de Emergencia',
    kind: 'emergencia',
    targetAmount: 50,
    savedAmount: 0,
    currency: 'USD',
    status: 'activa',
    deadlineDate: '2027-01-17',
  };

  const account: FinancialAccount = {
    id: 'acc-1',
    userId: 'u1',
    name: 'Banesco',
    kind: 'banco',
    balance: 200,
    creditLimit: 0,
    cutoffDay: 0,
    dueDay: 0,
    currency: 'USD',
  };

  const initialProgress = computeGoalProgress(goal, '2026-12-18', 52);
  assert.equal(initialProgress.percent, 0);
  assert.equal(initialProgress.daysLeft, 30);
  assert.equal(initialProgress.suggestedMonthlyUsd, 50);

  // Deposit $50 from Banesco -> goal reaches 100% -> completada, Banesco drops to $150
  const result = applyGoalContribution({
    goal,
    deltaAmount: 50,
    deltaCurrency: 'USD',
    operation: 'deposito',
    account,
    exchangeRate: 52,
  });

  assert.equal(result.updatedGoal.savedAmount, 50);
  assert.equal(result.updatedGoal.status, 'completada');
  assert.equal(result.updatedAccount?.balance, 150);

  // Withdraw $20 -> returns to activa and account restores $20
  const afterWithdraw = applyGoalContribution({
    goal: result.updatedGoal,
    deltaAmount: 20,
    deltaCurrency: 'USD',
    operation: 'retiro',
    account: result.updatedAccount,
    exchangeRate: 52,
  });

  assert.equal(afterWithdraw.updatedGoal.savedAmount, 30);
  assert.equal(afterWithdraw.updatedGoal.status, 'activa');
  assert.equal(afterWithdraw.updatedAccount?.balance, 170);
});
