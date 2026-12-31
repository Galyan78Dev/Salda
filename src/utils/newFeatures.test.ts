import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAlertsList, generateAlertsIcs } from './alertsAndIcs';
import {
  computeRateGapMetrics,
  comparePaymentOptions,
  recordDailyRateSnapshot,
  type DailyRateSnapshot,
} from './rateComparator';
import {
  applyPanaPartialPayment,
  buildPanaReminderMessage,
  computePanaSummary,
  type PanaLoanEntry,
} from './panaLedger';
import {
  createPinConfig,
  getAutoLockMs,
  isValidPinFormat,
  verifyPinAgainstConfig,
} from './pinSecurity';
import {
  estimateGoalCompletionMonths,
  evaluateSavingsRule,
  type SavingsRule,
} from './savingsRules';
import type { DebtItem, FinancialAccount, PaydaySchedule, SavingsGoal } from '../types/finance';

test('alertsAndIcs: prioritizes overdue > today > shortfall > upcoming and builds valid ICS without Bs decimals', () => {
  const debts: DebtItem[] = [
    {
      id: 'd-overdue',
      userId: 'u1',
      title: 'Cashea Zapatos',
      provider: 'cashea',
      currency: 'USD',
      totalAmount: 100,
      initialPaid: 20,
      remainingAmount: 80,
      interestRateApr: 0,
      frequency: 'quincenal',
      totalInstallments: 4,
      paidInstallments: 0,
      installmentAmount: 20,
      nextDueDate: '2026-12-18',
      linkedAccountId: 'acc-1',
      status: 'activa',
    },
    {
      id: 'd-today',
      userId: 'u1',
      title: 'Krece Teléfono',
      provider: 'krece',
      currency: 'VES',
      totalAmount: 20000,
      initialPaid: 0,
      remainingAmount: 20000,
      interestRateApr: 0,
      frequency: 'mensual',
      totalInstallments: 4,
      paidInstallments: 0,
      installmentAmount: 5000,
      nextDueDate: '2026-12-20',
      linkedAccountId: 'acc-2',
      status: 'activa',
    },
    {
      id: 'd-soon',
      userId: 'u1',
      title: 'UBII Mercado',
      provider: 'ubii',
      currency: 'USD',
      totalAmount: 120,
      initialPaid: 0,
      remainingAmount: 120,
      interestRateApr: 0,
      frequency: 'quincenal',
      totalInstallments: 2,
      paidInstallments: 0,
      installmentAmount: 60,
      nextDueDate: '2026-12-23',
      linkedAccountId: 'acc-1',
      status: 'activa',
    },
  ];
  const accounts: FinancialAccount[] = [
    {
      id: 'acc-1',
      userId: 'u1',
      name: 'Zelle',
      kind: 'banco',
      balance: 10,
      creditLimit: 0,
      cutoffDay: 1,
      dueDay: 1,
      currency: 'USD',
    },
  ];
  const paydays: PaydaySchedule[] = [];

  const alerts = buildAlertsList({
    debts,
    recurrings: [],
    paydays,
    accounts,
    todayStr: '2026-12-20',
    alertDaysBefore: 3,
    exchangeRate: 100,
  });

  assert.equal(alerts.length, 3);
  assert.equal(alerts[0].severity, 'vencida');
  assert.equal(alerts[0].debtId, 'd-overdue');
  assert.equal(alerts[1].severity, 'hoy');
  assert.equal(alerts[1].debtId, 'd-today');
  assert.equal(alerts[2].severity, 'cobertura');

  const ics = generateAlertsIcs(alerts, 2);
  assert.ok(ics.startsWith('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('TRIGGER:-P2D'));
  assert.ok(ics.includes('BEGIN:VALARM'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261220'));
  assert.ok(ics.includes('Bs 5'));
  assert.ok(!ics.includes(',00'));
  assert.ok(ics.endsWith('END:VCALENDAR'));
});

test('rateComparator: computes gaps, payment recommendation, and dedupes daily snapshots', () => {
  const rates = {
    bcvUsdVes: 100,
    bcvEurVes: 108,
    parallelUsdVes: 120,
    usdtVes: 125,
  };
  const gap = computeRateGapMetrics(rates);
  assert.equal(gap.parallelVsBcvBs, 20);
  assert.equal(gap.parallelVsBcvPct, 20);
  assert.equal(gap.usdtVsBcvBs, 25);
  assert.equal(gap.usdtVsBcvPct, 25);
  assert.equal(gap.eurVsUsdPct, 8);

  const cmp = comparePaymentOptions(50, rates);
  assert.equal(cmp.costInBsAtBcv, 5000);
  assert.equal(cmp.effectiveUsdSellingUsdt, 40);
  assert.equal(cmp.savingsVsUsdPercent, 20);
  assert.equal(cmp.bestOption, 'usdt');

  let history: DailyRateSnapshot[] = [];
  history = recordDailyRateSnapshot(history, '2026-12-20', rates, 3);
  history = recordDailyRateSnapshot(history, '2026-12-20', { ...rates, usdtVes: 130 }, 3);
  assert.equal(history.length, 1);
  assert.equal(history[0].usdtVes, 130);

  history = recordDailyRateSnapshot(history, '2026-12-21', rates, 3);
  history = recordDailyRateSnapshot(history, '2026-12-22', rates, 3);
  history = recordDailyRateSnapshot(history, '2026-12-23', rates, 3);
  assert.equal(history.length, 3);
  assert.equal(history[0].date, '2026-12-21');
});

test('panaLedger: computes net summary, partial abonos with VES rounding, auto-settle, and WhatsApp text', () => {
  const entries: PanaLoanEntry[] = [
    {
      id: 'p1',
      friendName: 'Luis',
      direction: 'me_deben',
      currency: 'USD',
      totalAmount: 40,
      remainingAmount: 40,
      loanDate: '2026-12-10',
      note: 'Almuerzo',
      settled: false,
    },
    {
      id: 'p2',
      friendName: 'Ana',
      direction: 'le_debo',
      currency: 'VES',
      totalAmount: 2500,
      remainingAmount: 1500,
      loanDate: '2026-12-15',
      settled: false,
    },
  ];

  const summary = computePanaSummary(entries, 100);
  assert.equal(summary.owedToMeUsd, 40);
  assert.equal(summary.iOweUsd, 15);
  assert.equal(summary.netBalanceUsd, 25);
  assert.equal(summary.activeCount, 2);

  const afterPartial = applyPanaPartialPayment(entries[1], 500.4, '2026-12-20');
  assert.equal(afterPartial.remainingAmount, 1000);
  assert.equal(afterPartial.settled, false);

  const afterFull = applyPanaPartialPayment(afterPartial, 1000, '2026-12-22');
  assert.equal(afterFull.remainingAmount, 0);
  assert.equal(afterFull.settled, true);
  assert.equal(afterFull.settledDate, '2026-12-22');

  const msg = buildPanaReminderMessage(entries[0]);
  assert.ok(msg.includes('Luis'));
  assert.ok(msg.includes('$40.00'));
  assert.ok(msg.includes('Almuerzo'));
});

test('pinSecurity: validates PIN format, hashes with salt, verifies match/mismatch, and maps timers', async () => {
  assert.equal(isValidPinFormat('1234'), true);
  assert.equal(isValidPinFormat('123456'), true);
  assert.equal(isValidPinFormat('123'), false);
  assert.equal(isValidPinFormat('12ab'), false);

  const cfg = await createPinConfig('2580', { autoLock: '5m', maskAmountsOnUnlock: true });
  assert.equal(cfg.enabled, true);
  assert.equal(cfg.length, 4);
  assert.notEqual(cfg.pinHash, '2580');
  assert.ok(cfg.salt.length >= 32);

  assert.equal(await verifyPinAgainstConfig('2580', cfg), true);
  assert.equal(await verifyPinAgainstConfig('0000', cfg), false);

  assert.equal(getAutoLockMs('on_hide'), 0);
  assert.equal(getAutoLockMs('1m'), 60_000);
  assert.equal(getAutoLockMs('5m'), 300_000);
  assert.equal(getAutoLockMs('never'), null);
});

test('savingsRules: evaluates percent/fixed rules, rounds VES to integer, and estimates goal months', () => {
  const goals: SavingsGoal[] = [
    {
      id: 'g1',
      userId: 'u1',
      title: 'Fondo emergencia',
      kind: 'emergencia',
      targetAmount: 500,
      savedAmount: 200,
      currency: 'USD',
      status: 'activa',
    },
  ];
  const pctRule: SavingsRule = {
    id: 'r1',
    enabled: true,
    trigger: 'on_income',
    goalId: 'g1',
    mode: 'percent',
    value: 10,
    label: '10% quincena',
  };
  const s1 = evaluateSavingsRule({
    rule: pctRule,
    goals,
    baseAmount: 350,
    baseCurrency: 'USD',
    contextLabel: 'Quincena',
  });
  assert.ok(s1);
  assert.equal(s1.amount, 35);

  const sVes = evaluateSavingsRule({
    rule: { ...pctRule, value: 15 },
    goals,
    baseAmount: 1005,
    baseCurrency: 'VES',
    contextLabel: 'Pago móvil',
  });
  assert.ok(sVes);
  assert.equal(sVes.amount, 151);

  assert.equal(estimateGoalCompletionMonths(goals[0], 100), 3);
  assert.equal(estimateGoalCompletionMonths(goals[0], 0), null);
  assert.equal(
    estimateGoalCompletionMonths({ targetAmount: 200, savedAmount: 250 }, 50),
    0
  );
});
