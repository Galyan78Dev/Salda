import type {
  CustomFinancingApp,
  DebtItem,
  FinancialAccount,
  PaydaySchedule,
  PaymentRecord,
} from '../types/finance';
import {
  analyzePaydayCashflow,
  fromUsdToCurrency,
  generatePendingInstallments,
  getDebtCurrency,
  getDebtDisplayMeta,
  roundCurrency,
  toUsdBalance,
  type InstallmentPaydayCoverage,
} from './debtEngine';
import { isPanaDebt } from '../data/financingAppsCatalog';

export type DebtTabId = 'activas' | 'por_vencer' | 'saldadas' | string;

export interface DebtTabItem {
  id: DebtTabId;
  label: string;
  count: number;
}

export function getDebtMethodKey(debt: DebtItem): string {
  if (isPanaDebt(debt)) return 'method:pana';
  if (debt.customProviderId) return `method:custom:${debt.customProviderId}`;
  return `method:${debt.provider}`;
}

export function getDebtMethodLabel(
  debt: DebtItem,
  customApps?: CustomFinancingApp[]
): string {
  if (isPanaDebt(debt)) return 'Pana';
  const meta = getDebtDisplayMeta(debt, customApps);
  if (debt.customProviderId || debt.customProviderName) return meta.label;
  switch (debt.provider) {
    case 'cashea':
      return 'Cashea';
    case 'krece':
      return 'Krece';
    case 'ubii':
      return 'UBII';
    case 'tarjeta_credito':
      return 'Tarjetas';
    case 'prestamo':
      return 'Préstamo';
    case 'otro':
    default:
      return 'Otro';
  }
}

export function buildDebtWidgetTabs(params: {
  debts: DebtItem[];
  customApps?: CustomFinancingApp[];
  dueSoonCount: number;
}): DebtTabItem[] {
  const { debts, customApps, dueSoonCount } = params;
  const activeDebts = debts.filter((d) => d.status === 'activa');
  const settledDebts = debts.filter((d) => d.status === 'saldada');

  const methodMap = new Map<string, { label: string; count: number }>();
  for (const debt of activeDebts) {
    const key = getDebtMethodKey(debt);
    const prev = methodMap.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      methodMap.set(key, {
        label: getDebtMethodLabel(debt, customApps),
        count: 1,
      });
    }
  }

  const tabs: DebtTabItem[] = [
    { id: 'activas', label: 'Activas', count: activeDebts.length },
    { id: 'por_vencer', label: 'Por vencer', count: dueSoonCount },
  ];

  for (const [id, entry] of methodMap.entries()) {
    tabs.push({ id, label: entry.label, count: entry.count });
  }

  tabs.push({ id: 'saldadas', label: 'Saldadas', count: settledDebts.length });
  return tabs;
}

export function computeDueSoonDebts(params: {
  debts: DebtItem[];
  paydays: PaydaySchedule[];
  accounts?: FinancialAccount[];
  todayStr: string;
  alertDaysBefore: number;
  exchangeRate: number;
  horizonDays?: number;
}): {
  debts: DebtItem[];
  coverageByDebtId: Record<string, InstallmentPaydayCoverage>;
} {
  const {
    debts,
    paydays,
    accounts,
    todayStr,
    alertDaysBefore,
    exchangeRate,
    horizonDays = 21,
  } = params;

  const activeDebts = debts.filter((d) => d.status === 'activa' && d.remainingAmount > 0);
  if (activeDebts.length === 0) {
    return { debts: [], coverageByDebtId: {} };
  }

  const liquidUsd = roundCurrency(
    (accounts ?? [])
      .filter((a) => a.kind !== 'tarjeta_credito')
      .reduce((sum, a) => sum + Math.max(0, toUsdBalance(a.balance, a.currency, exchangeRate)), 0)
  );

  const installments = generatePendingInstallments(
    activeDebts,
    todayStr,
    alertDaysBefore,
    accounts,
    exchangeRate
  );

  const coverageMap = analyzePaydayCashflow(installments, paydays, todayStr, liquidUsd);
  const coverageByDebtId: Record<string, InstallmentPaydayCoverage> = {};

  for (const debt of activeDebts) {
    const firstInst = installments.find((i) => i.debtId === debt.id);
    if (firstInst && coverageMap[firstInst.id]) {
      coverageByDebtId[debt.id] = coverageMap[firstInst.id];
    }
  }

  // Due soon = overdue, due today, urgent, or due within horizonDays (or covered by an upcoming payday)
  const dueSoon = activeDebts
    .filter((debt) => {
      const firstInst = installments.find((i) => i.debtId === debt.id);
      if (!firstInst) return false;
      const daysUntil = firstInst.alert.daysUntil;
      const cov = coverageByDebtId[debt.id];
      return daysUntil <= horizonDays || Boolean(cov?.coveringPayday && daysUntil <= 35);
    })
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));

  return { debts: dueSoon, coverageByDebtId };
}

export interface SettledDebtGroup {
  dateKey: string;
  items: Array<{
    debt: DebtItem;
    settledDate: string;
    methodLabel: string;
  }>;
}

export function groupSettledDebtsByDateAndMethod(
  debts: DebtItem[],
  payments: PaymentRecord[],
  customApps?: CustomFinancingApp[]
): SettledDebtGroup[] {
  const settled = debts.filter((d) => d.status === 'saldada');
  const lastPayByDebt = new Map<string, string>();
  for (const p of payments) {
    const curr = lastPayByDebt.get(p.debtId);
    if (!curr || p.paidDate > curr) {
      lastPayByDebt.set(p.debtId, p.paidDate);
    }
  }

  const enriched = settled.map((debt) => ({
    debt,
    settledDate: lastPayByDebt.get(debt.id) || debt.nextDueDate || '',
    methodLabel: getDebtMethodLabel(debt, customApps),
  }));

  enriched.sort((a, b) => {
    const dateCmp = b.settledDate.localeCompare(a.settledDate);
    if (dateCmp !== 0) return dateCmp;
    const methodCmp = a.methodLabel.localeCompare(b.methodLabel, 'es');
    if (methodCmp !== 0) return methodCmp;
    return a.debt.title.localeCompare(b.debt.title, 'es');
  });

  const groups = new Map<string, SettledDebtGroup>();
  for (const item of enriched) {
    const key = item.settledDate.slice(0, 7) || 'sin-fecha'; // YYYY-MM
    let group = groups.get(key);
    if (!group) {
      group = { dateKey: key, items: [] };
      groups.set(key, group);
    }
    group.items.push(item);
  }

  return Array.from(groups.values());
}

export function applyInstallmentSourceAccount(params: {
  sourceAccount: FinancialAccount;
  appliedAmount: number;
  debtCurrency: 'USD' | 'VES';
  exchangeRate: number;
}): {
  updatedAccount: FinancialAccount;
  amountInAccountCurrency: number;
  chargedToCreditCard: boolean;
} {
  const { sourceAccount, appliedAmount, debtCurrency, exchangeRate } = params;
  const appliedUsd = toUsdBalance(appliedAmount, debtCurrency, exchangeRate);
  const converted = fromUsdToCurrency(appliedUsd, sourceAccount.currency, exchangeRate);
  const isCard = sourceAccount.kind === 'tarjeta_credito';

  // Paying a debt WITH a credit card INCREASES the balance owed on that card.
  // Paying with a bank/wallet/cash account DEDUCTS from its available balance.
  const nextBalance = isCard
    ? roundCurrency(Math.max(0, sourceAccount.balance + converted))
    : roundCurrency(sourceAccount.balance - converted);

  return {
    updatedAccount: {
      ...sourceAccount,
      balance: nextBalance,
    },
    amountInAccountCurrency: converted,
    chargedToCreditCard: isCard,
  };
}

export function getDebtCoverageSummaryText(
  coverage: InstallmentPaydayCoverage | undefined,
  formatDate: (d: string) => string
): string | null {
  if (!coverage) return null;
  if (coverage.coveringPayday) {
    return `Cubrir con ${coverage.coveringPayday.label} · ${formatDate(coverage.coveringPayday.date)}`;
  }
  return coverage.coveredInFull
    ? 'Cubierta con saldo actual'
    : 'Requiere reserva antes del próximo cobro';
}

export function formatInstallmentProgressRatio(debt: Pick<DebtItem, 'paidInstallments' | 'totalInstallments'>): string {
  const total = Math.max(1, Math.round(debt.totalInstallments || 1));
  const paid = Math.min(total, Math.max(0, Math.round(debt.paidInstallments || 0)));
  return `${paid}/${total}`;
}
