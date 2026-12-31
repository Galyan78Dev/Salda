import type { ExchangeRates } from '../types/finance';

export interface DailyRateSnapshot {
  date: string; // YYYY-MM-DD
  bcvUsdVes: number;
  bcvEurVes: number;
  parallelUsdVes: number;
  usdtVes: number;
}

export interface RateGapMetrics {
  bcvUsdVes: number;
  bcvEurVes: number;
  parallelUsdVes: number;
  usdtVes: number;
  parallelVsBcvBs: number;
  parallelVsBcvPct: number;
  usdtVsBcvBs: number;
  usdtVsBcvPct: number;
  eurVsUsdPct: number;
}

export interface PaymentComparisonResult {
  amountUsd: number;
  costInBsAtBcv: number;
  costInBsAtParallel: number;
  costInBsAtUsdt: number;
  /** Real USD value of paying Bs at BCV when you hold Parallel USD (or USDT) */
  effectiveUsdSellingParallel: number;
  effectiveUsdSellingUsdt: number;
  savingsVsUsdPercent: number;
  bestOption: 'bcv_bs' | 'paralelo_usd' | 'usdt';
  bestOptionLabel: string;
}

export function computeRateGapMetrics(rates: Partial<ExchangeRates>): RateGapMetrics {
  const bcvUsdVes = Math.max(0.01, Number(rates.bcvUsdVes) || 1);
  const bcvEurVes = Math.max(0.01, Number(rates.bcvEurVes) || bcvUsdVes * 1.08);
  const parallelUsdVes = Math.max(0.01, Number(rates.parallelUsdVes) || bcvUsdVes);
  const usdtVes = Math.max(0.01, Number(rates.usdtVes) || parallelUsdVes);

  const parallelVsBcvBs = Math.round(parallelUsdVes - bcvUsdVes);
  const parallelVsBcvPct = Number((((parallelUsdVes - bcvUsdVes) / bcvUsdVes) * 100).toFixed(1));
  const usdtVsBcvBs = Math.round(usdtVes - bcvUsdVes);
  const usdtVsBcvPct = Number((((usdtVes - bcvUsdVes) / bcvUsdVes) * 100).toFixed(1));
  const eurVsUsdPct = Number((((bcvEurVes - bcvUsdVes) / bcvUsdVes) * 100).toFixed(1));

  return {
    bcvUsdVes,
    bcvEurVes,
    parallelUsdVes,
    usdtVes,
    parallelVsBcvBs,
    parallelVsBcvPct,
    usdtVsBcvBs,
    usdtVsBcvPct,
    eurVsUsdPct,
  };
}

export function comparePaymentOptions(
  amountUsd: number,
  rates: Partial<ExchangeRates>
): PaymentComparisonResult {
  const safeUsd = Math.max(0, Number(amountUsd) || 0);
  const gap = computeRateGapMetrics(rates);

  const costInBsAtBcv = Math.round(safeUsd * gap.bcvUsdVes);
  const costInBsAtParallel = Math.round(safeUsd * gap.parallelUsdVes);
  const costInBsAtUsdt = Math.round(safeUsd * gap.usdtVes);

  const effectiveUsdSellingParallel = Number((costInBsAtBcv / gap.parallelUsdVes).toFixed(2));
  const effectiveUsdSellingUsdt = Number((costInBsAtBcv / gap.usdtVes).toFixed(2));

  const lowestEffective = Math.min(safeUsd, effectiveUsdSellingParallel, effectiveUsdSellingUsdt);
  const savingsVsUsdPercent =
    safeUsd > 0 ? Number((((safeUsd - lowestEffective) / safeUsd) * 100).toFixed(1)) : 0;

  let bestOption: PaymentComparisonResult['bestOption'] = 'paralelo_usd';
  let bestOptionLabel = 'Pagar directo en USD';

  if (gap.parallelUsdVes > gap.bcvUsdVes * 1.005 || gap.usdtVes > gap.bcvUsdVes * 1.005) {
    if (gap.usdtVes >= gap.parallelUsdVes) {
      bestOption = 'usdt';
      bestOptionLabel = 'Cambiar USDT y pagar en Bs (BCV)';
    } else {
      bestOption = 'bcv_bs';
      bestOptionLabel = 'Pagar en Bs a tasa BCV';
    }
  }

  return {
    amountUsd: safeUsd,
    costInBsAtBcv,
    costInBsAtParallel,
    costInBsAtUsdt,
    effectiveUsdSellingParallel,
    effectiveUsdSellingUsdt,
    savingsVsUsdPercent,
    bestOption,
    bestOptionLabel,
  };
}

export function recordDailyRateSnapshot(
  existing: DailyRateSnapshot[],
  dateStr: string,
  rates: Partial<ExchangeRates>,
  maxDays = 30
): DailyRateSnapshot[] {
  const gap = computeRateGapMetrics(rates);
  const nextEntry: DailyRateSnapshot = {
    date: dateStr,
    bcvUsdVes: Number(gap.bcvUsdVes.toFixed(2)),
    bcvEurVes: Number(gap.bcvEurVes.toFixed(2)),
    parallelUsdVes: Number(gap.parallelUsdVes.toFixed(2)),
    usdtVes: Number(gap.usdtVes.toFixed(2)),
  };

  const filtered = existing.filter((s) => s.date !== dateStr);
  return [...filtered, nextEntry]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-maxDays);
}

const RATE_HISTORY_KEY = 'salda_rate_history_v1';

export function loadRateHistory(): DailyRateSnapshot[] {
  try {
    const raw = localStorage.getItem(RATE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRateHistory(entries: DailyRateSnapshot[]): void {
  try {
    localStorage.setItem(RATE_HISTORY_KEY, JSON.stringify(entries.slice(-30)));
  } catch {
    // ignore storage errors
  }
}
