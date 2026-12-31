import type { DebtItem, PayoffStrategy } from '../types/finance';
import {
  getDebtCurrency,
  roundCurrency,
  simulateDebtPayoff,
  toUsdBalance,
  type PayoffSimulationResult,
} from './debtEngine';

export type CashInjectionMode = 'seleccionadas' | 'avalancha' | 'bola_de_nieve' | 'igual';

export interface DebtInjectionImpact {
  debtId: string;
  title: string;
  provider: DebtItem['provider'];
  customProviderName?: string;
  currency: 'USD' | 'VES';
  apr: number;
  balanceBeforeUsd: number;
  appliedUsd: number;
  balanceAfterUsd: number;
  paidOffNow: boolean;
  percentReduced: number;
  installmentsCoveredApprox: number;
  interestSavedEstimateUsd: number;
}

export interface CashInjectionResult {
  totalDebtBeforeUsd: number;
  totalDebtAfterUsd: number;
  totalAppliedUsd: number;
  unallocatedUsd: number;
  baseline: PayoffSimulationResult;
  projected: PayoffSimulationResult;
  monthsSaved: number;
  interestSaved: number;
  debtFreeDateBefore: string;
  debtFreeDateAfter: string;
  paidOffDebtIds: string[];
  debtImpacts: DebtInjectionImpact[];
}

export interface SimulateCashInjectionParams {
  debts: DebtItem[];
  cashAmountUsd: number;
  mode: CashInjectionMode;
  selectedDebtIds?: string[];
  customAllocationsUsd?: Record<string, number>;
  monthlyExtraBudget?: number;
  strategy?: PayoffStrategy;
  todayStr: string;
  exchangeRate?: number;
}

/**
 * Pure simulation of applying a one-time extra cash injection across active debts.
 * Supports targeting specific debts (waterfall or custom per-debt amounts), avalanche,
 * snowball, or equal split with automatic overflow redistribution.
 */
export function simulateCashInjection(
  params: SimulateCashInjectionParams
): CashInjectionResult {
  const {
    debts,
    mode,
    selectedDebtIds = [],
    customAllocationsUsd,
    monthlyExtraBudget = 0,
    strategy = 'avalancha',
    todayStr,
    exchangeRate = 52,
  } = params;

  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 52;
  const safeCash = Math.max(0, roundCurrency(Number.isFinite(params.cashAmountUsd) ? params.cashAmountUsd : 0));

  const activeDebts = debts.filter((d) => d.status === 'activa' && d.remainingAmount > 0);
  const balanceUsdById = new Map<string, number>();
  for (const d of activeDebts) {
    balanceUsdById.set(d.id, toUsdBalance(d.remainingAmount, getDebtCurrency(d), safeRate));
  }

  const totalDebtBeforeUsd = roundCurrency(
    activeDebts.reduce((sum, d) => sum + (balanceUsdById.get(d.id) ?? 0), 0)
  );

  const appliedById = new Map<string, number>();
  for (const d of activeDebts) {
    appliedById.set(d.id, 0);
  }

  if (safeCash > 0 && activeDebts.length > 0) {
    if (mode === 'seleccionadas') {
      const selectedSet = new Set(selectedDebtIds);
      const selectedDebts = activeDebts.filter((d) => selectedSet.has(d.id));

      const hasCustomEntries =
        customAllocationsUsd &&
        selectedDebts.some((d) => (customAllocationsUsd[d.id] ?? 0) > 0);

      if (hasCustomEntries && customAllocationsUsd) {
        let remainingBudget = safeCash;
        for (const d of selectedDebts) {
          if (remainingBudget <= 0) break;
          const requested = Math.max(0, roundCurrency(customAllocationsUsd[d.id] ?? 0));
          const maxDebt = balanceUsdById.get(d.id) ?? 0;
          const applied = roundCurrency(Math.min(requested, maxDebt, remainingBudget));
          appliedById.set(d.id, applied);
          remainingBudget = roundCurrency(remainingBudget - applied);
        }
      } else {
        const ordered = selectedDebts.slice().sort((a, b) => {
          if (strategy === 'avalancha') {
            if (b.interestRateApr !== a.interestRateApr) return b.interestRateApr - a.interestRateApr;
            return (balanceUsdById.get(a.id) ?? 0) - (balanceUsdById.get(b.id) ?? 0);
          }
          const diff = (balanceUsdById.get(a.id) ?? 0) - (balanceUsdById.get(b.id) ?? 0);
          if (diff !== 0) return diff;
          return b.interestRateApr - a.interestRateApr;
        });

        let pool = safeCash;
        for (const d of ordered) {
          if (pool <= 0) break;
          const bal = balanceUsdById.get(d.id) ?? 0;
          const applied = roundCurrency(Math.min(bal, pool));
          appliedById.set(d.id, applied);
          pool = roundCurrency(pool - applied);
        }
      }
    } else if (mode === 'avalancha') {
      const ordered = activeDebts.slice().sort((a, b) => {
        if (b.interestRateApr !== a.interestRateApr) return b.interestRateApr - a.interestRateApr;
        return (balanceUsdById.get(a.id) ?? 0) - (balanceUsdById.get(b.id) ?? 0);
      });
      let pool = safeCash;
      for (const d of ordered) {
        if (pool <= 0) break;
        const bal = balanceUsdById.get(d.id) ?? 0;
        const applied = roundCurrency(Math.min(bal, pool));
        appliedById.set(d.id, applied);
        pool = roundCurrency(pool - applied);
      }
    } else if (mode === 'bola_de_nieve') {
      const ordered = activeDebts.slice().sort((a, b) => {
        const diff = (balanceUsdById.get(a.id) ?? 0) - (balanceUsdById.get(b.id) ?? 0);
        if (diff !== 0) return diff;
        return b.interestRateApr - a.interestRateApr;
      });
      let pool = safeCash;
      for (const d of ordered) {
        if (pool <= 0) break;
        const bal = balanceUsdById.get(d.id) ?? 0;
        const applied = roundCurrency(Math.min(bal, pool));
        appliedById.set(d.id, applied);
        pool = roundCurrency(pool - applied);
      }
    } else if (mode === 'igual') {
      let pool = safeCash;
      let eligible = activeDebts.map((d) => ({
        id: d.id,
        remainingCap: balanceUsdById.get(d.id) ?? 0,
      }));

      // Iterative even water-filling so overflow from smaller debts cascades to larger ones
      for (let guard = 0; guard < activeDebts.length + 2 && pool > 0.009; guard++) {
        eligible = eligible.filter((e) => e.remainingCap > 0.009);
        if (eligible.length === 0) break;
        const share = pool / eligible.length;
        const minCap = Math.min(...eligible.map((e) => e.remainingCap));

        if (minCap <= share) {
          for (const e of eligible) {
            if (e.remainingCap <= share) {
              const prev = appliedById.get(e.id) ?? 0;
              appliedById.set(e.id, roundCurrency(prev + e.remainingCap));
              pool = roundCurrency(pool - e.remainingCap);
              e.remainingCap = 0;
            }
          }
        } else {
          let distributed = 0;
          eligible.forEach((e, idx) => {
            const add =
              idx === eligible.length - 1
                ? roundCurrency(pool - distributed)
                : roundCurrency(share);
            const capped = roundCurrency(Math.min(e.remainingCap, add));
            const prev = appliedById.get(e.id) ?? 0;
            appliedById.set(e.id, roundCurrency(prev + capped));
            e.remainingCap = roundCurrency(e.remainingCap - capped);
            distributed = roundCurrency(distributed + capped);
          });
          pool = roundCurrency(Math.max(0, pool - distributed));
          break;
        }
      }
    }
  }

  let totalAppliedUsd = 0;
  const projectedDebts: DebtItem[] = [];
  const debtImpacts: DebtInjectionImpact[] = [];
  const paidOffDebtIds: string[] = [];

  for (const d of activeDebts) {
    const currency = getDebtCurrency(d);
    const beforeUsd = balanceUsdById.get(d.id) ?? 0;
    const rawApplied = roundCurrency(Math.min(beforeUsd, appliedById.get(d.id) ?? 0));
    const afterUsd = roundCurrency(Math.max(0, beforeUsd - rawApplied));
    const paidOffNow = beforeUsd > 0 && afterUsd <= 0.01;
    totalAppliedUsd = roundCurrency(totalAppliedUsd + rawApplied);

    const appliedNative = currency === 'VES' ? roundCurrency(rawApplied * safeRate) : rawApplied;
    const nextRemainingNative = paidOffNow
      ? 0
      : roundCurrency(Math.max(0, d.remainingAmount - appliedNative));

    const instUsd = toUsdBalance(d.installmentAmount, currency, safeRate);
    const installmentsCoveredApprox =
      instUsd > 0 ? Math.round((rawApplied / instUsd) * 10) / 10 : 0;

    // Standalone interest saving estimate on this debt when injected today
    let interestSavedEstimateUsd = 0;
    if (rawApplied > 0 && d.interestRateApr > 0) {
      const singleBefore = simulateDebtPayoff([d], 0, strategy, todayStr, safeRate);
      const modifiedSingle: DebtItem = {
        ...d,
        remainingAmount: nextRemainingNative,
        status: paidOffNow ? 'saldada' : 'activa',
      };
      const singleAfter = simulateDebtPayoff([modifiedSingle], 0, strategy, todayStr, safeRate);
      interestSavedEstimateUsd = Math.max(
        0,
        roundCurrency(singleBefore.totalInterestProjected - singleAfter.totalInterestProjected)
      );
    }

    if (paidOffNow) {
      paidOffDebtIds.push(d.id);
    }

    projectedDebts.push({
      ...d,
      remainingAmount: nextRemainingNative,
      status: paidOffNow ? 'saldada' : 'activa',
    });

    debtImpacts.push({
      debtId: d.id,
      title: d.title,
      provider: d.provider,
      customProviderName: d.customProviderName,
      currency,
      apr: d.interestRateApr,
      balanceBeforeUsd: beforeUsd,
      appliedUsd: rawApplied,
      balanceAfterUsd: paidOffNow ? 0 : afterUsd,
      paidOffNow,
      percentReduced:
        beforeUsd > 0 ? Math.min(100, Math.round((rawApplied / beforeUsd) * 100)) : 0,
      installmentsCoveredApprox,
      interestSavedEstimateUsd,
    });
  }

  const totalDebtAfterUsd = roundCurrency(Math.max(0, totalDebtBeforeUsd - totalAppliedUsd));
  const unallocatedUsd = roundCurrency(Math.max(0, safeCash - totalAppliedUsd));

  const baseline = simulateDebtPayoff(
    activeDebts,
    Math.max(0, monthlyExtraBudget),
    strategy,
    todayStr,
    safeRate
  );
  const projected = simulateDebtPayoff(
    projectedDebts,
    Math.max(0, monthlyExtraBudget),
    strategy,
    todayStr,
    safeRate
  );

  return {
    totalDebtBeforeUsd,
    totalDebtAfterUsd,
    totalAppliedUsd,
    unallocatedUsd,
    baseline,
    projected,
    monthsSaved: Math.max(0, baseline.monthsToDebtFree - projected.monthsToDebtFree),
    interestSaved: Math.max(
      0,
      roundCurrency(baseline.totalInterestProjected - projected.totalInterestProjected)
    ),
    debtFreeDateBefore: baseline.debtFreeDate,
    debtFreeDateAfter: projected.debtFreeDate,
    paidOffDebtIds,
    debtImpacts,
  };
}
