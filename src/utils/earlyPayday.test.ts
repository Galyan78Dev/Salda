import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCollectedOccurrenceIdSet,
  buildEarlyPaydayCollection,
  getEarlyCollectionForOccurrence,
  getEarlyDaysAhead,
  lookupRateForDate,
} from './earlyPayday';
import type { ExchangeRates } from '../types/finance';
import type { DailyRateSnapshot } from './rateComparator';

const CURRENT_RATES: ExchangeRates = {
  bcvUsdVes: 980,
  bcvEurVes: 1050,
  parallelUsdVes: 1120,
  usdtVes: 1130,
  manualUsdVes: 1000,
  activeRateSource: 'bcv',
};

const HISTORY: DailyRateSnapshot[] = [
  {
    date: '2026-12-24',
    bcvUsdVes: 948.97,
    bcvEurVes: 1015.76,
    parallelUsdVes: 1099.65,
    usdtVes: 1105.0,
  },
  {
    date: '2026-12-27',
    bcvUsdVes: 980.0,
    bcvEurVes: 1050.0,
    parallelUsdVes: 1120.0,
    usdtVes: 1130.0,
  },
];

test('earlyPayday: lookupRateForDate locks the collection date snapshot instead of the scheduled date', () => {
  const on24 = lookupRateForDate('2026-12-24', HISTORY, CURRENT_RATES, 'bcv');
  assert.equal(on24.rate, 948.97);
  assert.equal(on24.isHistoricalSnapshot, true);

  const on24Usdt = lookupRateForDate('2026-12-24', HISTORY, CURRENT_RATES, 'usdt');
  assert.equal(on24Usdt.rate, 1105);
  assert.equal(on24Usdt.isHistoricalSnapshot, true);

  // Unknown date falls back gracefully to current active rate
  const missing = lookupRateForDate('2026-12-20', HISTORY, CURRENT_RATES, 'paralelo');
  assert.equal(missing.rate, 1120);
  assert.equal(missing.isHistoricalSnapshot, false);
});

test('earlyPayday: builds early collection record with zero-decimal Bs locked at collection day rate', () => {
  const rec = buildEarlyPaydayCollection({
    id: 'early-1',
    paydayId: 'pay-nomina',
    label: 'Nómina Quincenal',
    scheduledDate: '2026-12-27',
    collectedDate: '2026-12-24',
    amountUsd: 460,
    rateSource: 'bcv',
    exchangeRateAtCollection: 948.97,
    accountId: 'acc-banesco',
    movementId: 'mov-1',
  });

  assert.equal(rec.occurrenceId, 'pay-nomina-2026-12-27');
  assert.equal(rec.amountVesLocked, Math.round(460 * 948.97));
  assert.equal(Number.isInteger(rec.amountVesLocked), true);
  assert.equal(getEarlyDaysAhead(rec.scheduledDate, rec.collectedDate), 3);

  const set = buildCollectedOccurrenceIdSet([rec]);
  assert.equal(set.has('pay-nomina-2026-12-27'), true);
  assert.equal(getEarlyCollectionForOccurrence('pay-nomina-2026-12-27', [rec])?.collectedDate, '2026-12-24');
});
