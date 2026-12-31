import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney } from './formatters';
import {
  applyInstallmentSourceAccount,
  buildDebtWidgetTabs,
  computeDueSoonDebts,
  formatInstallmentProgressRatio,
  getDebtMethodKey,
  getDebtMethodLabel,
  groupSettledDebtsByDateAndMethod,
} from './debtsFilter';
import {
  encodeCustomAppId,
  extractCatalogIdFromAppId,
  findFinancingAppByName,
  getFinancingAppByCatalogId,
  isPanaDebt,
  resolveFinancingAppLogo,
} from '../data/financingAppsCatalog';
import type { DebtItem, FinancialAccount, PaydaySchedule, PaymentRecord } from '../types/finance';

function makeDebt(overrides: Partial<DebtItem> = {}): DebtItem {
  return {
    id: 'debt-1',
    userId: 'u1',
    title: 'Compra prueba',
    provider: 'cashea',
    currency: 'USD',
    totalAmount: 120,
    initialPaid: 0,
    remainingAmount: 80,
    interestRateApr: 0,
    installmentAmount: 20,
    totalInstallments: 6,
    paidInstallments: 2,
    frequency: 'quincenal',
    purchaseDate: '2026-12-01',
    nextDueDate: '2026-12-26',
    linkedAccountId: 'acc-1',
    status: 'activa',
    ...overrides,
  };
}

function makeAccount(overrides: Partial<FinancialAccount> = {}): FinancialAccount {
  return {
    id: 'acc-1',
    userId: 'u1',
    name: 'Banesco',
    kind: 'banco',
    currency: 'USD',
    balance: 100,
    creditLimit: 0,
    cutoffDay: 15,
    dueDay: 25,
    ...overrides,
  };
}

test('formatMoney formats Bolívares without decimals across rounding edge cases', () => {
  const formatted = formatMoney(18199.55, 'VES');
  assert.ok(!formatted.includes(','), `Expected no decimal comma, got "${formatted}"`);
  assert.ok(formatted.includes('18.200') || formatted.includes('18200'), `Unexpected value: "${formatted}"`);
  assert.ok(formatted.startsWith('Bs'), `Expected Bs prefix, got "${formatted}"`);

  const formattedZero = formatMoney(0, 'VES');
  assert.equal(formattedZero, 'Bs 0');

  const usd = formatMoney(25.5, 'USD');
  assert.equal(usd, '$25.50');
});

test('buildDebtWidgetTabs shows only Activas, Por vencer, active method tabs, and Saldadas', () => {
  const debts: DebtItem[] = [
    makeDebt({ id: 'd1', provider: 'cashea', status: 'activa' }),
    makeDebt({ id: 'd2', provider: 'krece', status: 'saldada', remainingAmount: 0 }),
    makeDebt({
      id: 'd3',
      provider: 'otro',
      customProviderId: 'pana',
      customProviderName: 'Pana',
      status: 'activa',
    }),
    makeDebt({
      id: 'd4',
      provider: 'otro',
      customProviderId: encodeCustomAppId('weppa'),
      customProviderName: 'Weppa',
      status: 'activa',
    }),
  ];

  const tabs = buildDebtWidgetTabs({ debts, dueSoonCount: 2 });
  assert.deepEqual(
    tabs.map((t) => t.id),
    ['activas', 'por_vencer', 'method:cashea', 'method:pana', `method:custom:${debts[3].customProviderId}`, 'saldadas']
  );
  // Inactive Krece debt must NOT produce a Krece tab
  assert.equal(tabs.some((t) => t.id === 'method:krece'), false);
  // Counts are accurate
  assert.equal(tabs.find((t) => t.id === 'activas')?.count, 3);
  assert.equal(tabs.find((t) => t.id === 'por_vencer')?.count, 2);
  assert.equal(tabs.find((t) => t.id === 'saldadas')?.count, 1);
  assert.equal(tabs.find((t) => t.id === 'method:pana')?.label, 'Pana');
  assert.equal(tabs.find((t) => t.label === 'Weppa')?.count, 1);
});

test('formatInstallmentProgressRatio clamps and formats paid/total ratio', () => {
  assert.equal(formatInstallmentProgressRatio({ paidInstallments: 1, totalInstallments: 6 }), '1/6');
  assert.equal(formatInstallmentProgressRatio({ paidInstallments: 3, totalInstallments: 10 }), '3/10');
  assert.equal(formatInstallmentProgressRatio({ paidInstallments: 12, totalInstallments: 10 }), '10/10');
  assert.equal(formatInstallmentProgressRatio({ paidInstallments: -1, totalInstallments: 4 }), '0/4');
});

test('computeDueSoonDebts filters upcoming debts and attaches covering payday', () => {
  const debts: DebtItem[] = [
    makeDebt({ id: 'soon', nextDueDate: '2026-12-28', remainingAmount: 40, installmentAmount: 20 }),
    makeDebt({ id: 'overdue', nextDueDate: '2026-12-10', remainingAmount: 25, installmentAmount: 25 }),
    makeDebt({ id: 'far', nextDueDate: '2027-03-15', remainingAmount: 100, installmentAmount: 20 }),
  ];
  const paydays: PaydaySchedule[] = [
    {
      id: 'p1',
      userId: 'u1',
      label: 'Quincena',
      frequency: 'quincenal',
      dayOne: 15,
      dayTwo: 30,
      amount: 500,
      accountId: 'acc-1',
    },
  ];
  const result = computeDueSoonDebts({
    debts,
    paydays,
    accounts: [makeAccount({ balance: 10 })],
    todayStr: '2026-12-22',
    alertDaysBefore: 5,
    exchangeRate: 52,
  });

  assert.deepEqual(result.debts.map((d) => d.id), ['overdue', 'soon']);
  assert.ok(result.coverageByDebtId.soon);
  assert.ok(result.coverageByDebtId.overdue);
});

test('groupSettledDebtsByDateAndMethod groups by YYYY-MM newest first and sorts by method', () => {
  const debts: DebtItem[] = [
    makeDebt({ id: 's1', title: 'Zapatos', provider: 'cashea', status: 'saldada', remainingAmount: 0 }),
    makeDebt({ id: 's2', title: 'Audífonos', provider: 'krece', status: 'saldada', remainingAmount: 0 }),
    makeDebt({ id: 's3', title: 'Cena', provider: 'otro', customProviderId: 'pana', customProviderName: 'Pana', status: 'saldada', remainingAmount: 0 }),
  ];
  const payments: PaymentRecord[] = [
    { id: 'p1', userId: 'u1', debtId: 's1', debtTitle: 'Zapatos', amount: 20, currency: 'USD', paidDate: '2026-12-15', installmentNumber: 6, accountId: 'acc-1' },
    { id: 'p2', userId: 'u1', debtId: 's2', debtTitle: 'Audífonos', amount: 20, currency: 'USD', paidDate: '2026-12-15', installmentNumber: 4, accountId: 'acc-1' },
    { id: 'p3', userId: 'u1', debtId: 's3', debtTitle: 'Cena', amount: 15, currency: 'USD', paidDate: '2026-11-20', installmentNumber: 1, accountId: 'acc-1' },
  ];
  const groups = groupSettledDebtsByDateAndMethod(debts, payments);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].dateKey, '2026-12');
  assert.deepEqual(groups[0].items.map((i) => i.methodLabel), ['Cashea', 'Krece']);
  assert.equal(groups[1].dateKey, '2026-11');
  assert.equal(groups[1].items[0].methodLabel, 'Pana');
});

test('applyInstallmentSourceAccount deducts from liquid accounts and charges credit cards', () => {
  const bank = makeAccount({ id: 'bank', name: 'Banesco', kind: 'banco', currency: 'USD', balance: 100 });
  const bankRes = applyInstallmentSourceAccount({
    sourceAccount: bank,
    appliedAmount: 25,
    debtCurrency: 'USD',
    exchangeRate: 50,
  });
  assert.equal(bankRes.chargedToCreditCard, false);
  assert.equal(bankRes.updatedAccount.balance, 75);

  const card = makeAccount({
    id: 'card',
    name: 'TDC Mercantil',
    kind: 'tarjeta_credito',
    currency: 'VES',
    balance: 1000,
    creditLimit: 5000,
  });
  const cardRes = applyInstallmentSourceAccount({
    sourceAccount: card,
    appliedAmount: 10,
    debtCurrency: 'USD',
    exchangeRate: 50,
  });
  assert.equal(cardRes.chargedToCreditCard, true);
  // $10 * 50 = 500 Bs added to card's owed balance (1000 + 500 = 1500)
  assert.equal(cardRes.amountInAccountCurrency, 500);
  assert.equal(cardRes.updatedAccount.balance, 1500);
});

test('financingAppsCatalog supports two-way name/logo sync and Pana detection', () => {
  const byName = findFinancingAppByName('weppa');
  assert.ok(byName);
  assert.equal(byName.name, 'Weppa');
  assert.equal(byName.logo, '/assets/financing/weppa.png');

  const byAlias = findFinancingAppByName('Compra a cuotas Bancaribe');
  assert.equal(byAlias?.id, 'bancaribe_cuotas');

  const encoded = encodeCustomAppId('creditotal');
  assert.ok(/^[a-zA-Z0-9_-]{1,64}$/.test(encoded));
  assert.equal(extractCatalogIdFromAppId(encoded), 'creditotal');
  assert.equal(getFinancingAppByCatalogId('creditotal')?.logo, '/assets/financing/creditotal.png');
  assert.equal(resolveFinancingAppLogo({ customId: encoded, name: 'Mi App' }), '/assets/financing/creditotal.png');
  assert.equal(resolveFinancingAppLogo({ name: 'chollo' }), '/assets/financing/chollo.png');

  const panaDebt = makeDebt({ provider: 'otro', customProviderId: 'pana', customProviderName: 'Pana' });
  assert.equal(isPanaDebt(panaDebt), true);
  assert.equal(getDebtMethodKey(panaDebt), 'method:pana');
  assert.equal(getDebtMethodLabel(panaDebt), 'Pana');
});
