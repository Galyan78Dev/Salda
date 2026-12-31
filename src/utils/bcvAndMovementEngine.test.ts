import test from 'node:test';
import assert from 'node:assert/strict';
import type { AiAnalysisReminder, DebtItem, FinancialAccount } from '../types/finance';
import { buildMonthlyCashflowCalendar } from './calendarEngine';
import {
  applyQuickMovementToAccount,
  computeNetLiquiditySummary,
  generatePendingInstallments,
  resolveAiPlanActions,
  simulateDebtPayoff,
} from './debtEngine';

const sampleAccounts: FinancialAccount[] = [
  {
    id: 'acc-banesco-ves',
    userId: 'u1',
    name: 'Banesco Bs',
    kind: 'banco',
    institutionId: 'banesco',
    balance: 5200, // $100 at rate 52
    creditLimit: 0,
    cutoffDay: 0,
    dueDay: 0,
    currency: 'VES',
  },
  {
    id: 'acc-tdc-usd',
    userId: 'u1',
    name: 'Visa Banesco USD',
    kind: 'tarjeta_credito',
    institutionId: 'banesco',
    cardNetwork: 'visa',
    balance: 120,
    creditLimit: 600,
    cutoffDay: 18,
    dueDay: 28,
    currency: 'USD',
  },
];

const sampleVesDebt: DebtItem = {
  id: 'debt-ves-krece',
  userId: 'u1',
  title: 'Krece Farmatodo',
  provider: 'krece',
  currency: 'VES',
  totalAmount: 5200,
  initialPaid: 0,
  remainingAmount: 5200,
  interestRateApr: 0,
  frequency: 'quincenal',
  totalInstallments: 4,
  paidInstallments: 0,
  installmentAmount: 1300,
  nextDueDate: '2026-06-15',
  linkedAccountId: 'acc-banesco-ves',
  status: 'activa',
};

const sampleUsdDebt: DebtItem = {
  id: 'debt-usd-cashea',
  userId: 'u1',
  title: 'Cashea Celular',
  provider: 'cashea',
  currency: 'USD',
  totalAmount: 200,
  initialPaid: 50,
  remainingAmount: 150,
  interestRateApr: 0,
  frequency: 'quincenal',
  totalInstallments: 3,
  paidInstallments: 0,
  installmentAmount: 50,
  nextDueDate: '2026-06-15',
  linkedAccountId: 'acc-tdc-usd',
  status: 'activa',
};

test('VES debts normalize to USD across installments, payoff simulation, liquidity, and calendar', () => {
  const installmentsAt52 = generatePendingInstallments(
    [sampleVesDebt],
    '2026-06-10',
    3,
    sampleAccounts,
    52
  );
  assert.equal(installmentsAt52.length, 4);
  assert.equal(installmentsAt52[0].currency, 'VES');
  assert.equal(installmentsAt52[0].nativeAmount, 1300);
  assert.equal(installmentsAt52[0].amount, 25); // 1300 / 52

  const installmentsAt60 = generatePendingInstallments(
    [sampleVesDebt],
    '2026-06-10',
    3,
    sampleAccounts,
    60
  );
  assert.equal(installmentsAt60[0].nativeAmount, 1300);
  assert.equal(installmentsAt60[0].amount, 21.67); // 1300 / 60

  const summaryAt52 = computeNetLiquiditySummary(
    sampleAccounts,
    [sampleVesDebt, sampleUsdDebt],
    52
  );
  assert.equal(summaryAt52.totalLiquid, 100);
  assert.equal(summaryAt52.totalTrackedDebt, 250); // 100 (5200 Bs / 52) + 150 USD

  const simAt52 = simulateDebtPayoff([sampleVesDebt, sampleUsdDebt], 0, 'avalancha', '2026-06-10', 52);
  assert.equal(simAt52.totalCurrentDebt, 250);

  const cal = buildMonthlyCashflowCalendar({
    year: 2026,
    monthIndex: 5, // June
    debts: [sampleVesDebt],
    paydays: [],
    accounts: sampleAccounts,
    todayStr: '2026-06-10',
    exchangeRate: 52,
  });
  // Two biweekly installments in June (15 & 29) -> 2 * $25 = $50
  assert.equal(cal.monthPayTotalUsd, 50);
});

test('resolveAiPlanActions matches by debtId and fallback title, converting suggestedAmountUsd and capping at remainingAmount', () => {
  const reminders: AiAnalysisReminder[] = [
    {
      title: 'Cuota Krece Bs',
      debtId: 'debt-ves-krece',
      accountId: 'acc-banesco-ves',
      suggestedAmountUsd: 25,
      dueDate: '2026-06-15',
      urgency: 'alta',
      advice: 'Pagar cuota quincenal en bolívares.',
    },
    {
      title: 'Pagar Cashea Celular antes de corte',
      dueDate: '2026-06-15',
      urgency: 'media',
      advice: 'Evitar mora.',
    },
    {
      title: 'Deuda inexistente',
      dueDate: '2026-06-20',
      urgency: 'baja',
      advice: 'Ignorar.',
    },
  ];

  const resolved = resolveAiPlanActions(reminders, [sampleVesDebt, sampleUsdDebt], sampleAccounts, 52);
  assert.equal(resolved.length, 2);

  assert.equal(resolved[0].debt.id, 'debt-ves-krece');
  assert.equal(resolved[0].nativeAmount, 1300); // $25 * 52 = 1300 Bs
  assert.equal(resolved[0].amountUsd, 25);
  assert.equal(resolved[0].account?.id, 'acc-banesco-ves');

  assert.equal(resolved[1].debt.id, 'debt-usd-cashea');
  assert.equal(resolved[1].nativeAmount, 50); // Falls back to installmentAmount
});

test('applyQuickMovementToAccount converts cross-currency movements and updates credit card debt directionally', () => {
  const vesBank = sampleAccounts[0]; // 5200 Bs
  const afterUsdExpense = applyQuickMovementToAccount(
    vesBank,
    { type: 'gasto', amount: 10, currency: 'USD' },
    52
  );
  assert.equal(afterUsdExpense.balance, 4680); // 5200 - 520

  const afterVesIncome = applyQuickMovementToAccount(
    afterUsdExpense,
    { type: 'ingreso', amount: 520, currency: 'VES' },
    52
  );
  assert.equal(afterVesIncome.balance, 5200);

  const usdCard = sampleAccounts[1]; // balance 120 debt owed
  const afterCardSpend = applyQuickMovementToAccount(
    usdCard,
    { type: 'gasto', amount: 520, currency: 'VES' }, // $10 at rate 52
    52
  );
  assert.equal(afterCardSpend.balance, 130);

  const afterCardPay = applyQuickMovementToAccount(
    afterCardSpend,
    { type: 'ingreso', amount: 40, currency: 'USD' },
    52
  );
  assert.equal(afterCardPay.balance, 90);
});
