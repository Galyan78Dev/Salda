import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addBillingCycleDueDate,
  analyzePaydayCashflow,
  applyInstallmentPayment,
  calculateCreditCardCycle,
  calculateFinancingTerms,
  computeAccountTotalsSummary,
  computeHomeOverviewSummary,
  computeNetLiquiditySummary,
  convertDisplayCurrency,
  fromUsdToCurrency,
  generatePendingInstallments,
  generateUpcomingPaydays,
  getDueAlertInfo,
  reconcileDebtWithPaymentDates,
  simulateDebtPayoff,
  toUsdBalance,
} from './debtEngine';
import type { DebtItem, FinancialAccount, PaydaySchedule, PaymentRecord } from '../types/finance';

test('Cashea preset calculates 40% initial, 3 biweekly installments, and exact dates from purchaseDate', () => {
  const terms = calculateFinancingTerms({
    provider: 'cashea',
    totalAmount: 200,
    purchaseDate: '2026-12-01',
    paidInstallments: 1,
  });

  assert.equal(terms.initialPaid, 80);
  assert.equal(terms.financedPrincipal, 120);
  assert.equal(terms.remainingAmount, 80);
  assert.equal(terms.totalInstallments, 3);
  assert.equal(terms.installmentAmount, 40);
  assert.equal(terms.frequency, 'quincenal');
  assert.equal(terms.interestRateApr, 0);
  assert.equal(terms.schedule[0].dueDate, '2026-12-15');
  assert.equal(terms.schedule[1].dueDate, '2026-12-29');
  assert.equal(terms.schedule[2].dueDate, '2027-01-12');
  assert.equal(terms.nextDueDate, '2026-12-29');
});

test('Krece amortization calculates exact PMT and remaining principal after paid installments', () => {
  const terms = calculateFinancingTerms({
    provider: 'krece',
    totalAmount: 1000,
    initialPercent: 35,
    totalInstallments: 6,
    paidInstallments: 2,
    interestRateApr: 12,
    frequency: 'quincenal',
    purchaseDate: '2026-12-01',
  });

  assert.equal(terms.initialPaid, 350);
  assert.equal(terms.financedPrincipal, 650);
  assert.ok(terms.installmentAmount > 108.33);
  assert.ok(terms.totalInterest > 0);
  assert.equal(terms.schedule.length, 6);
  assert.equal(terms.schedule[5].remainingBalance, 0);
  assert.equal(terms.remainingAmount, terms.schedule[1].remainingBalance);
  assert.equal(terms.nextDueDate, '2027-01-12');
});

test('Credit card billing cycle calculates statement cutoff rollover, cross-month due dates, and Feb clamping', () => {
  const beforeCutoff = calculateCreditCardCycle('2026-12-10', 18, 28);
  assert.equal(beforeCutoff.rolledToNextCycle, false);
  assert.equal(beforeCutoff.statementCloseDate, '2026-12-18');
  assert.equal(beforeCutoff.firstDueDate, '2026-12-28');

  const afterCutoff = calculateCreditCardCycle('2026-12-20', 18, 28);
  assert.equal(afterCutoff.rolledToNextCycle, true);
  assert.equal(afterCutoff.statementCloseDate, '2027-01-18');
  assert.equal(afterCutoff.firstDueDate, '2027-01-28');

  const crossMonthDue = calculateCreditCardCycle('2026-12-20', 25, 10);
  assert.equal(crossMonthDue.rolledToNextCycle, false);
  assert.equal(crossMonthDue.statementCloseDate, '2026-12-25');
  assert.equal(crossMonthDue.firstDueDate, '2027-01-10');

  assert.equal(addBillingCycleDueDate('2027-01-30', 30, 1), '2027-02-28');
  assert.equal(addBillingCycleDueDate('2027-01-30', 30, 2), '2027-03-30');
});

test('reconcileDebtWithPaymentDates factors in explicit payment dates and card billing cycles', () => {
  const cardAccount: FinancialAccount = {
    id: 'acc-card',
    userId: 'u1',
    name: 'Mercantil Visa',
    kind: 'tarjeta_credito',
    balance: 300,
    creditLimit: 600,
    cutoffDay: 18,
    dueDay: 28,
    currency: 'USD',
  };

  const casheaDebt: DebtItem = {
    id: 'd-cashea',
    userId: 'u1',
    title: 'Cashea Zapatos',
    provider: 'cashea',
    totalAmount: 200,
    initialPaid: 80,
    remainingAmount: 120,
    interestRateApr: 0,
    frequency: 'quincenal',
    totalInstallments: 3,
    paidInstallments: 0,
    installmentAmount: 40,
    purchaseDate: '2026-11-20',
    nextDueDate: '2026-12-04',
    linkedAccountId: 'acc-bank',
    status: 'activa',
  };

  const casheaPayments: PaymentRecord[] = [
    {
      id: 'p1',
      userId: 'u1',
      debtId: 'd-cashea',
      debtTitle: 'Cashea Zapatos',
      amount: 50,
      paidDate: '2026-12-03',
      installmentNumber: 1,
      accountId: 'acc-bank',
    },
  ];

  const casheaRecon = reconcileDebtWithPaymentDates({
    debt: casheaDebt,
    payments: casheaPayments,
    todayStr: '2026-12-15',
  });
  assert.equal(casheaRecon.remainingAmount, 70);
  assert.equal(casheaRecon.paidInstallments, 1);
  assert.equal(casheaRecon.nextDueDate, '2026-12-18');
  assert.equal(casheaRecon.status, 'activa');

  const cardDebt: DebtItem = {
    id: 'd-card',
    userId: 'u1',
    title: 'Compra Laptop TDC',
    provider: 'tarjeta_credito',
    totalAmount: 300,
    initialPaid: 0,
    remainingAmount: 300,
    interestRateApr: 36,
    frequency: 'mensual',
    totalInstallments: 3,
    paidInstallments: 0,
    installmentAmount: 106.06,
    purchaseDate: '2026-11-20',
    nextDueDate: '2026-12-28',
    linkedAccountId: 'acc-card',
    status: 'activa',
  };

  const cardPayments: PaymentRecord[] = [
    {
      id: 'p2',
      userId: 'u1',
      debtId: 'd-card',
      debtTitle: 'Compra Laptop TDC',
      amount: 110,
      paidDate: '2026-12-20',
      installmentNumber: 1,
      accountId: 'acc-card',
    },
  ];

  const cardRecon = reconcileDebtWithPaymentDates({
    debt: cardDebt,
    payments: cardPayments,
    todayStr: '2026-12-22',
    cardAccount,
  });
  assert.ok(cardRecon.accruedInterestTotal > 0);
  assert.ok(cardRecon.remainingAmount < 200 && cardRecon.remainingAmount > 190);
  assert.equal(cardRecon.nextDueDate, '2027-01-28');
});

test('Due alert detects overdue, urgent anticipation, and scheduled states', () => {
  assert.equal(getDueAlertInfo('2026-12-13', '2026-12-15', 3).level, 'vencida');
  assert.equal(getDueAlertInfo('2026-12-15', '2026-12-15', 3).level, 'hoy');
  assert.equal(getDueAlertInfo('2026-12-17', '2026-12-15', 3).level, 'urgente');
  assert.equal(getDueAlertInfo('2026-12-28', '2026-12-15', 3).level, 'programada');
});

test('Pending installments generate accurate chronological schedule with billing cycles', () => {
  const sampleDebt: DebtItem = {
    id: 'd1',
    userId: 'u1',
    title: 'Compra Cashea',
    provider: 'cashea',
    totalAmount: 200,
    initialPaid: 80,
    remainingAmount: 120,
    interestRateApr: 0,
    frequency: 'quincenal',
    totalInstallments: 3,
    paidInstallments: 0,
    installmentAmount: 40,
    nextDueDate: '2026-12-17',
    linkedAccountId: 'acc1',
    status: 'activa',
  };

  const installments = generatePendingInstallments([sampleDebt], '2026-12-15', 3);
  assert.equal(installments.length, 3);
  assert.equal(installments[0].dueDate, '2026-12-17');
  assert.equal(installments[0].alert.level, 'urgente');
  assert.equal(installments[1].dueDate, '2026-12-31');
  assert.equal(installments[2].dueDate, '2027-01-14');
});

test('Payoff simulation reduces months and interest with extra budget', () => {
  const debts: DebtItem[] = [
    {
      id: 'd1',
      userId: 'u1',
      title: 'UBII Crédito',
      provider: 'ubii',
      totalAmount: 600,
      initialPaid: 0,
      remainingAmount: 600,
      interestRateApr: 24,
      frequency: 'mensual',
      totalInstallments: 10,
      paidInstallments: 0,
      installmentAmount: 60,
      nextDueDate: '2026-12-20',
      linkedAccountId: 'acc1',
      status: 'activa',
    },
    {
      id: 'd2',
      userId: 'u1',
      title: 'Tarjeta Banesco',
      provider: 'tarjeta_credito',
      totalAmount: 400,
      initialPaid: 0,
      remainingAmount: 400,
      interestRateApr: 36,
      frequency: 'mensual',
      totalInstallments: 8,
      paidInstallments: 0,
      installmentAmount: 50,
      nextDueDate: '2026-12-25',
      linkedAccountId: 'acc2',
      status: 'activa',
    },
  ];

  const base = simulateDebtPayoff(debts, 0, 'avalancha', '2026-12-15');
  const boosted = simulateDebtPayoff(debts, 150, 'avalancha', '2026-12-15');

  assert.ok(boosted.monthsToDebtFree < base.monthsToDebtFree);
  assert.ok(boosted.monthsSaved > 0);
  assert.ok(boosted.interestSaved > 0);
});

test('Apply installment payment advances progress, billing cycle date, and settles on final installment', () => {
  const debt: DebtItem = {
    id: 'd1',
    userId: 'u1',
    title: 'Krece Teléfono',
    provider: 'krece',
    totalAmount: 300,
    initialPaid: 100,
    remainingAmount: 50,
    interestRateApr: 0,
    frequency: 'quincenal',
    totalInstallments: 4,
    paidInstallments: 3,
    installmentAmount: 50,
    nextDueDate: '2026-12-18',
    linkedAccountId: 'acc1',
    status: 'activa',
  };

  const result = applyInstallmentPayment(debt, 50);
  assert.equal(result.updatedDebt.remainingAmount, 0);
  assert.equal(result.updatedDebt.paidInstallments, 4);
  assert.equal(result.updatedDebt.status, 'saldada');

  const cardDebt: DebtItem = {
    id: 'd-tdc',
    userId: 'u1',
    title: 'Visa Fin de Mes',
    provider: 'tarjeta_credito',
    totalAmount: 300,
    initialPaid: 0,
    remainingAmount: 300,
    interestRateApr: 0,
    frequency: 'mensual',
    totalInstallments: 3,
    paidInstallments: 0,
    installmentAmount: 100,
    nextDueDate: '2027-01-30',
    cutoffDay: 20,
    dueDay: 30,
    linkedAccountId: 'acc1',
    status: 'activa',
  };

  const step1 = applyInstallmentPayment(cardDebt, 100);
  assert.equal(step1.updatedDebt.nextDueDate, '2027-02-28');
  const step2 = applyInstallmentPayment(step1.updatedDebt, 100);
  assert.equal(step2.updatedDebt.nextDueDate, '2027-03-30');
});

test('Biweekly paydays generate 15th and month-end dates and cashflow coverage tracks shortfalls', () => {
  const paydays: PaydaySchedule[] = [
    {
      id: 'p1',
      userId: 'u1',
      label: 'Quincena',
      amount: 100,
      frequency: 'quincenal',
      dayOne: 15,
      dayTwo: 30,
      accountId: 'acc1',
    },
  ];

  const upcoming = generateUpcomingPaydays(paydays, '2026-12-15', 35);
  assert.equal(upcoming[0].date, '2026-12-15');
  assert.equal(upcoming[1].date, '2026-12-30');
  assert.equal(upcoming[2].date, '2027-01-15');

  const debts: DebtItem[] = [
    {
      id: 'd-a',
      userId: 'u1',
      title: 'Cashea A',
      provider: 'cashea',
      totalAmount: 100,
      initialPaid: 40,
      remainingAmount: 60,
      interestRateApr: 0,
      frequency: 'quincenal',
      totalInstallments: 1,
      paidInstallments: 0,
      installmentAmount: 60,
      nextDueDate: '2026-12-18',
      linkedAccountId: 'acc1',
      status: 'activa',
    },
    {
      id: 'd-b',
      userId: 'u1',
      title: 'Krece B',
      provider: 'krece',
      totalAmount: 100,
      initialPaid: 40,
      remainingAmount: 60,
      interestRateApr: 0,
      frequency: 'quincenal',
      totalInstallments: 1,
      paidInstallments: 0,
      installmentAmount: 60,
      nextDueDate: '2026-12-20',
      linkedAccountId: 'acc1',
      status: 'activa',
    },
  ];

  const installments = generatePendingInstallments(debts, '2026-12-15', 3);
  const coverage = analyzePaydayCashflow(installments, paydays, '2026-12-15', 0);
  assert.equal(coverage[installments[0].id].coveredInFull, true);
  assert.equal(coverage[installments[0].id].paydayRemainingAfter, 40);
  assert.equal(coverage[installments[1].id].coveredInFull, false);
});

test('Home overview summary computes positive upcoming inflows, accumulated negative debts, and net balance', () => {
  const accounts: FinancialAccount[] = [
    {
      id: 'acc-1',
      userId: 'u1',
      name: 'Banesco',
      kind: 'banco',
      balance: 300,
      creditLimit: 0,
      cutoffDay: 0,
      dueDay: 0,
      currency: 'USD',
    },
    {
      id: 'acc-tdc',
      userId: 'u1',
      name: 'Visa',
      kind: 'tarjeta_credito',
      balance: 250,
      creditLimit: 500,
      cutoffDay: 18,
      dueDay: 28,
      currency: 'USD',
    },
  ];
  const debts: DebtItem[] = [
    {
      id: 'd-1',
      userId: 'u1',
      title: 'Cashea',
      provider: 'cashea',
      totalAmount: 200,
      initialPaid: 80,
      remainingAmount: 120,
      interestRateApr: 0,
      frequency: 'quincenal',
      totalInstallments: 3,
      paidInstallments: 0,
      installmentAmount: 40,
      nextDueDate: '2026-12-20',
      linkedAccountId: 'acc-1',
      status: 'activa',
    },
    {
      id: 'd-2',
      userId: 'u1',
      title: 'Visa',
      provider: 'tarjeta_credito',
      totalAmount: 250,
      initialPaid: 0,
      remainingAmount: 250,
      interestRateApr: 36,
      frequency: 'mensual',
      totalInstallments: 5,
      paidInstallments: 0,
      installmentAmount: 55,
      nextDueDate: '2026-12-28',
      linkedAccountId: 'acc-tdc',
      status: 'activa',
    },
  ];
  const paydays: PaydaySchedule[] = [
    {
      id: 'p-1',
      userId: 'u1',
      label: 'Quincena',
      amount: 450,
      frequency: 'quincenal',
      dayOne: 15,
      dayTwo: 30,
      accountId: 'acc-1',
    },
  ];

  const summary = computeHomeOverviewSummary(accounts, debts, paydays, '2026-12-16');
  // In 30 days from Dec 16 -> Dec 30 ($450) + Jan 15 ($450) = $900
  assert.equal(summary.positiveToReceive30d, 900);
  assert.equal(summary.negativeAccumulatedDebt, 370);
  assert.equal(summary.netProjectedBalance, 530);
  assert.equal(summary.totalLiquid, 300);
  assert.equal(summary.activeDebtsCount, 2);
  assert.equal(summary.nextPayday?.date, '2026-12-30');
  assert.equal(convertDisplayCurrency(100, 'VES', 54.5), 5450);
  assert.equal(convertDisplayCurrency(100, 'USD', 54.5), 100);
});

test('Dual-currency account totals convert VES and USD buckets accurately at live exchange rate', () => {
  const mixedAccounts: FinancialAccount[] = [
    {
      id: 'acc-banesco-ves',
      userId: 'u1',
      name: 'Banesco',
      kind: 'banco',
      institutionId: 'banesco',
      tag: 'Principal',
      isFavorite: true,
      balance: 5200,
      creditLimit: 0,
      cutoffDay: 0,
      dueDay: 0,
      currency: 'VES',
    },
    {
      id: 'acc-ubii-ves',
      userId: 'u1',
      name: 'Ubii Pagos',
      kind: 'billetera_ubii',
      institutionId: 'ubii',
      balance: 2600,
      creditLimit: 0,
      cutoffDay: 0,
      dueDay: 0,
      currency: 'VES',
    },
    {
      id: 'acc-binance-usd',
      userId: 'u1',
      name: 'Binance USDT',
      kind: 'billetera_ubii',
      institutionId: 'binance',
      balance: 200,
      creditLimit: 0,
      cutoffDay: 0,
      dueDay: 0,
      currency: 'USD',
    },
    {
      id: 'acc-tdc-ves',
      userId: 'u1',
      name: 'BDV Mastercard',
      kind: 'tarjeta_credito',
      institutionId: 'bdv',
      cardNetwork: 'mastercard',
      balance: 5200,
      creditLimit: 10400,
      cutoffDay: 18,
      dueDay: 28,
      currency: 'VES',
    },
  ];

  assert.equal(toUsdBalance(5200, 'VES', 52), 100);
  assert.equal(fromUsdToCurrency(100, 'VES', 52), 5200);

  const totals = computeAccountTotalsSummary(mixedAccounts, 52);
  // 5200 VES ($100) + 2600 VES ($50) + $200 = $350 total liquid
  assert.equal(totals.totalVesBucketRaw, 7800);
  assert.equal(totals.totalVesBucketUsd, 150);
  assert.equal(totals.totalUsdBucketRaw, 200);
  assert.equal(totals.totalAvailableUsd, 350);
  assert.equal(totals.totalAvailableVes, 18200);
  assert.equal(totals.totalCardDebtUsd, 100);
  assert.equal(totals.totalCardLimitUsd, 200);
  assert.equal(totals.cardUtilizationPercent, 50);
  assert.equal(totals.slices.length, 3);

  const liquidity = computeNetLiquiditySummary(mixedAccounts, [], 52);
  assert.equal(liquidity.totalLiquid, 350);
  assert.equal(liquidity.totalCardDebt, 100);
});


