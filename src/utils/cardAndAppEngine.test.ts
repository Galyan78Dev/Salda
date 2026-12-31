import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyCardKeypadKey,
  computeUpcomingCardStatementDates,
  generatePendingInstallments,
  getDebtDisplayMeta,
} from './debtEngine';
import type { CustomFinancingApp, DebtItem } from '../types/finance';

test('computeUpcomingCardStatementDates produces exact Spanish cycle sentence and month rollover', () => {
  // Dec 17 with cutoff 5 -> next cutoff is Jan 5, payment due Jan 10 (matching user screenshot)
  const decCase = computeUpcomingCardStatementDates(5, 10, '2026-12-17');
  assert.equal(decCase.nextCutoffDate, '2027-01-05');
  assert.equal(decCase.nextDueDate, '2027-01-10');
  assert.equal(
    decCase.sentence,
    'Tu próximo corte sería el 5 de enero y lo pagarías hasta el 10 de enero.'
  );

  // When cutoff=25 and due=10, due falls in following month
  const crossMonth = computeUpcomingCardStatementDates(25, 10, '2026-12-18');
  assert.equal(crossMonth.nextCutoffDate, '2026-12-25');
  assert.equal(crossMonth.nextDueDate, '2027-01-10');

  // Clamps day 31 in February safely
  const febClamp = computeUpcomingCardStatementDates(31, 5, '2026-02-10');
  assert.equal(febClamp.nextCutoffDate, '2026-02-28');
  assert.equal(febClamp.nextDueDate, '2026-03-05');
});

test('applyCardKeypadKey handles money, 00, clear, backspace, last4 cap, and day clamping', () => {
  let val = '0';
  val = applyCardKeypadKey(val, '1', 'money');
  val = applyCardKeypadKey(val, '2', 'money');
  val = applyCardKeypadKey(val, '00', 'money');
  val = applyCardKeypadKey(val, '00', 'money');
  assert.equal(val, '120000');

  val = applyCardKeypadKey(val, 'backspace', 'money');
  assert.equal(val, '12000');
  val = applyCardKeypadKey(val, 'clear', 'money');
  assert.equal(val, '0');

  // Last 4 digits max 4 chars
  let last4 = '';
  for (const ch of ['7', '5', '8', '4', '9'] as const) {
    last4 = applyCardKeypadKey(last4, ch, 'last4');
  }
  assert.equal(last4, '7584');

  // Day clamping to 1..31
  let day = '';
  day = applyCardKeypadKey(day, '4', 'day');
  day = applyCardKeypadKey(day, '5', 'day');
  assert.equal(day, '31');
});

test('custom financing apps propagate through scheduled installments and display metadata', () => {
  const customApps: CustomFinancingApp[] = [
    {
      id: 'app-chollo',
      name: 'Chollo Pay',
      color: '#EC4899',
      icon: 'bag',
      defaultInitialPercent: 25,
      defaultInstallments: 4,
      defaultFrequency: 'quincenal',
      defaultApr: 0,
    },
  ];

  const customDebt: DebtItem = {
    id: 'debt-custom-1',
    userId: 'u1',
    title: 'Chollo Pay · TV 43"',
    provider: 'otro',
    customProviderId: 'app-chollo',
    customProviderName: 'Chollo Pay',
    customProviderColor: '#EC4899',
    customProviderIcon: 'bag',
    totalAmount: 400,
    initialPaid: 100,
    remainingAmount: 300,
    interestRateApr: 0,
    frequency: 'quincenal',
    totalInstallments: 4,
    paidInstallments: 0,
    installmentAmount: 75,
    nextDueDate: '2026-12-20',
    linkedAccountId: 'acc-banesco',
    status: 'activa',
  };

  const meta = getDebtDisplayMeta(customDebt, customApps);
  assert.equal(meta.label, 'Chollo Pay');
  assert.equal(meta.color, '#EC4899');
  assert.equal(meta.filterKey, 'custom:app-chollo');

  const scheduled = generatePendingInstallments([customDebt], '2026-12-17', 3);
  assert.equal(scheduled.length, 4);
  assert.equal(scheduled[0].customProviderId, 'app-chollo');
  assert.equal(scheduled[0].customProviderName, 'Chollo Pay');
  assert.equal(scheduled[0].customProviderColor, '#EC4899');
});
