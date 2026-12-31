import type { ExchangeRates, RateSourceMode } from '../types/finance';
import type { DailyRateSnapshot } from './rateComparator';
import { getActiveVesRate, roundCurrency } from './debtEngine';

export interface EarlyPaydayCollection {
  id: string;
  occurrenceId: string; // `${paydayId}-${scheduledDate}`
  paydayId: string;
  label: string;
  scheduledDate: string; // YYYY-MM-DD (original date, e.g. 2026-12-27)
  collectedDate: string; // YYYY-MM-DD (actual date collected, e.g. 2026-12-24)
  amountUsd: number;
  rateSource: RateSourceMode;
  exchangeRateAtCollection: number; // Bs per USD locked on collectedDate
  amountVesLocked: number; // Integer Bs rounded (zero decimals)
  accountId: string;
  movementId?: string;
}

export interface RateLookupResult {
  rate: number;
  source: RateSourceMode;
  isHistoricalSnapshot: boolean;
}

function getRateFromSnapshot(
  snapshot: DailyRateSnapshot,
  source: RateSourceMode,
  fallbackManual?: number
): number {
  switch (source) {
    case 'paralelo':
      return snapshot.parallelUsdVes;
    case 'usdt':
      return snapshot.usdtVes;
    case 'manual':
      return fallbackManual && fallbackManual > 0 ? fallbackManual : snapshot.bcvUsdVes;
    case 'bcv':
    default:
      return snapshot.bcvUsdVes;
  }
}

/**
 * Resolves the exchange rate corresponding to `dateStr`.
 * Prefers the exact daily snapshot stored for `dateStr`; falls back to the current active rate.
 */
export function lookupRateForDate(
  dateStr: string,
  rateHistory: DailyRateSnapshot[],
  currentRates: ExchangeRates,
  preferredSource?: RateSourceMode
): RateLookupResult {
  const source: RateSourceMode = preferredSource ?? currentRates.activeRateSource ?? 'bcv';
  const snapshot = rateHistory.find((entry) => entry.date === dateStr);
  if (snapshot) {
    const rate = getRateFromSnapshot(snapshot, source, currentRates.manualUsdVes);
    if (Number.isFinite(rate) && rate > 0) {
      return {
        rate: Number(rate.toFixed(2)),
        source,
        isHistoricalSnapshot: true,
      };
    }
  }

  const liveRate = getActiveVesRate({
    ...currentRates,
    activeRateSource: source,
  });
  return {
    rate: Number((liveRate > 0 ? liveRate : 1).toFixed(2)),
    source,
    isHistoricalSnapshot: false,
  };
}

export function buildEarlyPaydayCollection(params: {
  id: string;
  paydayId: string;
  label: string;
  scheduledDate: string;
  collectedDate: string;
  amountUsd: number;
  rateSource: RateSourceMode;
  exchangeRateAtCollection: number;
  accountId: string;
  movementId?: string;
}): EarlyPaydayCollection {
  const safeUsd = Math.max(0, roundCurrency(params.amountUsd));
  const safeRate = Math.max(0.01, Number(params.exchangeRateAtCollection) || 1);
  const amountVesLocked = Math.round(safeUsd * safeRate);

  return {
    id: params.id,
    occurrenceId: `${params.paydayId}-${params.scheduledDate}`,
    paydayId: params.paydayId,
    label: params.label.trim() || 'Ingreso programado',
    scheduledDate: params.scheduledDate,
    collectedDate: params.collectedDate,
    amountUsd: safeUsd,
    rateSource: params.rateSource,
    exchangeRateAtCollection: Number(safeRate.toFixed(2)),
    amountVesLocked,
    accountId: params.accountId,
    movementId: params.movementId,
  };
}

export function getEarlyDaysAhead(scheduledDate: string, collectedDate: string): number {
  const schedMs = new Date(`${scheduledDate}T12:00:00`).getTime();
  const collMs = new Date(`${collectedDate}T12:00:00`).getTime();
  if (!Number.isFinite(schedMs) || !Number.isFinite(collMs)) return 0;
  return Math.round((schedMs - collMs) / 86400000);
}

export function getRateSourceShortLabel(source: RateSourceMode): string {
  switch (source) {
    case 'paralelo':
      return 'Paralelo';
    case 'usdt':
      return 'USDT';
    case 'manual':
      return 'Manual';
    case 'bcv':
    default:
      return 'BCV';
  }
}

export function getEarlyCollectionForOccurrence(
  occurrenceId: string,
  collections: EarlyPaydayCollection[]
): EarlyPaydayCollection | undefined {
  return collections.find((c) => c.occurrenceId === occurrenceId);
}

export function buildCollectedOccurrenceIdSet(
  collections: EarlyPaydayCollection[]
): Set<string> {
  return new Set(collections.map((c) => c.occurrenceId));
}

export function loadEarlyPaydayCollections(scopeKey: string): EarlyPaydayCollection[] {
  try {
    const raw = localStorage.getItem(`salda_early_paydays_${scopeKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveEarlyPaydayCollections(
  scopeKey: string,
  entries: EarlyPaydayCollection[]
): void {
  try {
    localStorage.setItem(`salda_early_paydays_${scopeKey}`, JSON.stringify(entries));
  } catch {
    // ignore storage quota errors
  }
}
