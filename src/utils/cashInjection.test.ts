import test from 'node:test';
import assert from 'node:assert/strict';
import type { DebtItem } from '../types/finance';
import { simulateCashInjection } from './cashInjection';

const makeDebt = (overrides: Partial<DebtItem>): DebtItem => ({
  id: 'd1',
  userId: 'u1',
  title: 'Deuda base',
  provider: 'cashea',
  currency: 'USD',
  totalAmount: 300,
  initialPaid: 0,
  remainingAmount: 100,
  totalInstallments: 4,
  paidInstallments: 0,
  installmentAmount: 25,
  interestRateApr: 0,
  frequency: 'mensual',
  nextDueDate: '2026-12-25',
  linkedAccountId: 'acc-1',
  status: 'activa',
  notes: '',
  ...overrides,
});

test('Zero cash injection produces identical baseline and projected totals', () => {
  const debts = [makeDebt({ id: 'a', remainingAmount: 120, interestRateApr: 24, installmentAmount: 30 })];
  const res = simulateCashInjection({
    debts,
    cashAmountUsd: 0,
    mode: 'avalancha',
    todayStr: '2026-12-19',
  });
  assert.equal(res.totalAppliedUsd, 0);
  assert.equal(res.monthsSaved, 0);
  assert.equal(res.interestSaved, 0);
  assert.equal(res.paidOffDebtIds.length, 0);
  assert.equal(res.totalDebtAfterUsd, res.totalDebtBeforeUsd);
});

test('Selected debts mode applies cash only to chosen debts and flags full payoff', () => {
  const debts = [
    makeDebt({ id: 'd1', title: 'Cashea Tenis', remainingAmount: 60, installmentAmount: 20, interestRateApr: 0 }),
    makeDebt({ id: 'd2', title: 'Tarjeta Visa', remainingAmount: 200, installmentAmount: 30, interestRateApr: 36 }),
  ];

  const res = simulateCashInjection({
    debts,
    cashAmountUsd: 80,
    mode: 'seleccionadas',
    selectedDebtIds: ['d1'],
    todayStr: '2026-12-19',
  });

  const d1 = res.debtImpacts.find((x) => x.debtId === 'd1')!;
  const d2 = res.debtImpacts.find((x) => x.debtId === 'd2')!;
  assert.equal(d1.appliedUsd, 60);
  assert.equal(d1.balanceAfterUsd, 0);
  assert.equal(d1.paidOffNow, true);
  assert.equal(d2.appliedUsd, 0);
  assert.equal(res.unallocatedUsd, 20);
  assert.deepEqual(res.paidOffDebtIds, ['d1']);
});

test('Custom per-debt allocations respect requested amounts and total budget cap', () => {
  const debts = [
    makeDebt({ id: 'd1', remainingAmount: 100, installmentAmount: 25 }),
    makeDebt({ id: 'd2', remainingAmount: 100, installmentAmount: 25 }),
  ];

  const res = simulateCashInjection({
    debts,
    cashAmountUsd: 70,
    mode: 'seleccionadas',
    selectedDebtIds: ['d1', 'd2'],
    customAllocationsUsd: { d1: 50, d2: 40 },
    todayStr: '2026-12-19',
  });

  const d1 = res.debtImpacts.find((x) => x.debtId === 'd1')!;
  const d2 = res.debtImpacts.find((x) => x.debtId === 'd2')!;
  assert.equal(d1.appliedUsd, 50);
  assert.equal(d2.appliedUsd, 20);
  assert.equal(res.totalAppliedUsd, 70);
  assert.equal(res.unallocatedUsd, 0);
});

test('Avalanche mode targets highest APR debt first and saves interest', () => {
  const debts = [
    makeDebt({ id: 'low', title: 'Cashea 0%', remainingAmount: 150, interestRateApr: 0, installmentAmount: 30 }),
    makeDebt({ id: 'high', title: 'TDC 48%', remainingAmount: 300, interestRateApr: 48, installmentAmount: 35 }),
  ];

  const res = simulateCashInjection({
    debts,
    cashAmountUsd: 150,
    mode: 'avalancha',
    strategy: 'avalancha',
    todayStr: '2026-12-19',
  });

  const high = res.debtImpacts.find((x) => x.debtId === 'high')!;
  const low = res.debtImpacts.find((x) => x.debtId === 'low')!;
  assert.equal(high.appliedUsd, 150);
  assert.equal(low.appliedUsd, 0);
  assert.ok(res.interestSaved > 0);
  assert.ok(res.monthsSaved >= 1);
});

test('Snowball mode clears smallest balance debt first', () => {
  const debts = [
    makeDebt({ id: 'small', remainingAmount: 45, interestRateApr: 5, installmentAmount: 15 }),
    makeDebt({ id: 'big', remainingAmount: 250, interestRateApr: 36, installmentAmount: 40 }),
  ];

  const res = simulateCashInjection({
    debts,
    cashAmountUsd: 100,
    mode: 'bola_de_nieve',
    todayStr: '2026-12-19',
  });

  const small = res.debtImpacts.find((x) => x.debtId === 'small')!;
  const big = res.debtImpacts.find((x) => x.debtId === 'big')!;
  assert.equal(small.paidOffNow, true);
  assert.equal(small.appliedUsd, 45);
  assert.equal(big.appliedUsd, 55);
  assert.equal(res.totalAppliedUsd, 100);
});

test('Equal split overflows excess from smaller debts into larger debts', () => {
  const debts = [
    makeDebt({ id: 'small', remainingAmount: 30, installmentAmount: 15 }),
    makeDebt({ id: 'large', remainingAmount: 200, installmentAmount: 25 }),
  ];

  const res = simulateCashInjection({
    debts,
    cashAmountUsd: 100,
    mode: 'igual',
    todayStr: '2026-12-19',
  });

  const small = res.debtImpacts.find((x) => x.debtId === 'small')!;
  const large = res.debtImpacts.find((x) => x.debtId === 'large')!;
  assert.equal(small.appliedUsd, 30);
  assert.equal(small.paidOffNow, true);
  assert.equal(large.appliedUsd, 70);
  assert.equal(res.totalAppliedUsd, 100);
  assert.equal(res.unallocatedUsd, 0);
});

test('Converts VES debts accurately using active exchange rate', () => {
  const debts = [
    makeDebt({
      id: 'ves-card',
      currency: 'VES',
      remainingAmount: 5200, // $100 at rate 52
      installmentAmount: 1300,
      interestRateApr: 24,
    }),
  ];

  const res = simulateCashInjection({
    debts,
    cashAmountUsd: 50,
    mode: 'avalancha',
    exchangeRate: 52,
    todayStr: '2026-12-19',
  });

  assert.equal(res.totalDebtBeforeUsd, 100);
  assert.equal(res.totalAppliedUsd, 50);
  assert.equal(res.totalDebtAfterUsd, 50);
  assert.equal(res.debtImpacts[0].percentReduced, 50);
});
