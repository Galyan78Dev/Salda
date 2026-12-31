import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMonthlyCashflowCalendar,
  formatCalendarCellAmount,
  formatCalendarGroupHeading,
  generatePaydaysForMonth,
} from './calendarEngine';
import type { DebtItem, FinancialAccount, PaydaySchedule } from '../types/finance';

test('generatePaydaysForMonth returns full-month biweekly, monthly, and February-clamped paydays', () => {
  const paydays: PaydaySchedule[] = [
    {
      id: 'p-quincena',
      userId: 'u1',
      label: 'Nómina Quincenal',
      amount: 460,
      frequency: 'quincenal',
      dayOne: 15,
      dayTwo: 30,
      accountId: 'acc-banesco',
    },
    {
      id: 'p-semanal',
      userId: 'u1',
      label: 'Bono Semanal',
      amount: 50,
      frequency: 'semanal',
      dayOne: 5, // Friday
      dayTwo: 0,
      accountId: 'acc-ubii',
    },
  ];

  const decPaydays = generatePaydaysForMonth(paydays, 2026, 11); // December 2026
  const quincenaDates = decPaydays.filter((p) => p.paydayId === 'p-quincena').map((p) => p.date);
  assert.deepEqual(quincenaDates, ['2026-12-15', '2026-12-30']);

  const weeklyDates = decPaydays.filter((p) => p.paydayId === 'p-semanal').map((p) => p.date);
  assert.deepEqual(weeklyDates, [
    '2026-12-04',
    '2026-12-11',
    '2026-12-18',
    '2026-12-25',
  ]);

  const febPaydays = generatePaydaysForMonth([paydays[0]], 2027, 1); // Feb 2027 (28 days)
  assert.deepEqual(
    febPaydays.map((p) => p.date),
    ['2027-02-15', '2027-02-28']
  );
});

test('buildMonthlyCashflowCalendar maps red payables and green receivables to Monday-first day cells and honors filters', () => {
  const accounts: FinancialAccount[] = [
    {
      id: 'acc-banesco',
      userId: 'u1',
      name: 'Banesco',
      kind: 'banco',
      balance: 350,
      creditLimit: 0,
      cutoffDay: 0,
      dueDay: 0,
      currency: 'USD',
    },
    {
      id: 'acc-visa',
      userId: 'u1',
      name: 'Mercantil Visa',
      kind: 'tarjeta_credito',
      balance: 200,
      creditLimit: 600,
      cutoffDay: 18,
      dueDay: 28,
      currency: 'USD',
    },
  ];

  const debts: DebtItem[] = [
    {
      id: 'd-cashea',
      userId: 'u1',
      title: 'Cashea Tenis',
      provider: 'cashea',
      totalAmount: 120,
      initialPaid: 48,
      remainingAmount: 48,
      interestRateApr: 0,
      frequency: 'quincenal',
      totalInstallments: 3,
      paidInstallments: 1,
      installmentAmount: 24,
      nextDueDate: '2026-12-17',
      linkedAccountId: 'acc-banesco',
      status: 'activa',
    },
    {
      id: 'd-visa',
      userId: 'u1',
      title: 'Mercantil Visa',
      provider: 'tarjeta_credito',
      totalAmount: 200,
      initialPaid: 0,
      remainingAmount: 200,
      interestRateApr: 0,
      frequency: 'mensual',
      totalInstallments: 4,
      paidInstallments: 0,
      installmentAmount: 50,
      nextDueDate: '2026-12-28',
      cutoffDay: 18,
      dueDay: 28,
      linkedAccountId: 'acc-visa',
      status: 'activa',
    },
  ];

  const paydays: PaydaySchedule[] = [
    {
      id: 'p-1',
      userId: 'u1',
      label: 'Ingreso Extra',
      amount: 50,
      frequency: 'mensual',
      dayOne: 17,
      dayTwo: 0,
      accountId: 'acc-banesco',
    },
  ];

  // December 1, 2026 is Tuesday -> Monday-first offset is 1 empty cell + 31 days = 32 cells
  const cal = buildMonthlyCashflowCalendar({
    year: 2026,
    monthIndex: 11,
    debts,
    paydays,
    accounts,
    todayStr: '2026-12-16',
    filter: 'todos',
  });

  assert.equal(cal.monthLabel, 'Diciembre');
  assert.equal(cal.cells[0].dateStr, null);
  assert.equal(cal.cells.length, 32);

  // On 2026-12-17: $24 payable (Cashea cuota 2) + $50 receivable (Ingreso Extra)
  const day17 = cal.cells.find((c) => c.dateStr === '2026-12-17');
  assert.ok(day17);
  assert.equal(day17.payTotalUsd, 24);
  assert.equal(day17.receiveTotalUsd, 50);
  assert.equal(day17.installments.length, 1);
  assert.equal(day17.paydays.length, 1);

  // Dec 31 has Cashea cuota 3 ($24), Dec 28 has Visa cuota 1 ($50) -> month pay total = 24 + 50 + 24 = 98
  assert.equal(cal.monthPayTotalUsd, 98);
  assert.equal(cal.monthReceiveTotalUsd, 50);

  // Filter: tarjetas only shows Visa ($50)
  const cardsOnly = buildMonthlyCashflowCalendar({
    year: 2026,
    monthIndex: 11,
    debts,
    paydays,
    accounts,
    todayStr: '2026-12-16',
    filter: 'tarjetas',
  });
  assert.equal(cardsOnly.filteredPayTotalUsd, 50);
  assert.equal(cardsOnly.filteredReceiveTotalUsd, 0);

  // Filter: cobrar only shows income ($50)
  const incomeOnly = buildMonthlyCashflowCalendar({
    year: 2026,
    monthIndex: 11,
    debts,
    paydays,
    accounts,
    todayStr: '2026-12-16',
    filter: 'cobrar',
  });
  assert.equal(incomeOnly.filteredPayTotalUsd, 0);
  assert.equal(incomeOnly.filteredReceiveTotalUsd, 50);

  assert.equal(formatCalendarCellAmount(24, 'USD', 52, false), '$24');
  assert.equal(formatCalendarCellAmount(50, 'USD', 52, false), '$50');
  assert.equal(formatCalendarCellAmount(50, 'VES', 52, false), '2.6k');
  assert.equal(formatCalendarGroupHeading('2026-12-16', '2026-12-16'), 'Hoy');
});

test('buildMonthlyCashflowCalendar crosses past days, keeps unpaid overdue cuotas, excludes paid cuotas & past received incomes', () => {
  const debts: DebtItem[] = [
    {
      id: 'd-overdue',
      userId: 'u1',
      title: 'Krece Teléfono',
      provider: 'krece',
      totalAmount: 90,
      initialPaid: 0,
      remainingAmount: 90,
      interestRateApr: 0,
      frequency: 'quincenal',
      totalInstallments: 2,
      paidInstallments: 0,
      installmentAmount: 45,
      nextDueDate: '2026-12-15',
      linkedAccountId: 'acc-banesco',
      status: 'activa',
    },
  ];

  const paydays: PaydaySchedule[] = [
    {
      id: 'p-quincena',
      userId: 'u1',
      label: 'Nómina',
      amount: 460,
      frequency: 'quincenal',
      dayOne: 15,
      dayTwo: 30,
      accountId: 'acc-banesco',
    },
  ];

  const payments = [
    {
      id: 'pay-1',
      userId: 'u1',
      debtId: 'd-paid',
      debtTitle: 'Cashea Zapatos',
      amount: 30,
      currency: 'USD' as const,
      paidDate: '2026-12-14',
      installmentNumber: 1,
      accountId: 'acc-banesco',
    },
  ];

  const cal = buildMonthlyCashflowCalendar({
    year: 2026,
    monthIndex: 11,
    debts,
    paydays,
    payments,
    todayStr: '2026-12-18',
    exchangeRate: 52,
  });

  const day14 = cal.cells.find((c) => c.dateStr === '2026-12-14');
  const day15 = cal.cells.find((c) => c.dateStr === '2026-12-15');
  const day18 = cal.cells.find((c) => c.dateStr === '2026-12-18');
  const day30 = cal.cells.find((c) => c.dateStr === '2026-12-30');

  assert.ok(day14 && day15 && day18 && day30);

  // Day 14: past & paid -> crossed off, paidTotalUsd = 30, not counted in Por pagar
  assert.equal(day14.isPast, true);
  assert.equal(day14.allPastSettled, true);
  assert.equal(day14.paidTotalUsd, 30);
  assert.equal(cal.monthPaidTotalUsd, 30);

  // Day 15: past payday received ($460 excluded from Por cobrar) + unpaid overdue installment ($45 kept in Por pagar)
  assert.equal(day15.isPast, true);
  assert.equal(day15.hasOverdueUnpaid, true);
  assert.equal(day15.allPastSettled, false);
  assert.equal(day15.receivedPastTotalUsd, 460);
  assert.equal(day15.receiveTotalUsd, 0);
  assert.equal(day15.paydays[0].isReceived, true);
  assert.equal(cal.overdueCount, 1);

  // Day 18: today (not past)
  assert.equal(day18.isToday, true);
  assert.equal(day18.isPast, false);

  // Day 30: future payday still in Por cobrar ($460) and next installment ($45)
  assert.equal(day30.receiveTotalUsd, 460);
  assert.equal(cal.monthReceiveTotalUsd, 460);
  assert.equal(cal.monthReceivedPastTotalUsd, 460);
  assert.equal(cal.monthPayTotalUsd, 90); // 45 overdue on Dec 15 + 45 upcoming on Dec 30
});

