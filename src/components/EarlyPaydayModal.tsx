import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, CalendarClock, CheckCircle2, Lock, X } from 'lucide-react';
import type { ExchangeRates, FinancialAccount, RateSourceMode } from '../types/finance';
import type { PaydayOccurrence } from '../utils/debtEngine';
import type { DailyRateSnapshot } from '../utils/rateComparator';
import {
  getEarlyDaysAhead,
  getRateSourceShortLabel,
  lookupRateForDate,
} from '../utils/earlyPayday';
import { formatMoney, formatShortDate } from '../utils/formatters';

interface EarlyPaydayModalProps {
  open: boolean;
  occurrence: PaydayOccurrence | null;
  accounts: FinancialAccount[];
  todayStr: string;
  exchangeRates: ExchangeRates;
  rateHistory: DailyRateSnapshot[];
  onClose: () => void;
  onConfirm: (payload: {
    occurrence: PaydayOccurrence;
    collectedDate: string;
    amountUsd: number;
    accountId: string;
    rateSource: RateSourceMode;
    exchangeRateAtCollection: number;
  }) => void;
}

const RATE_SOURCES: RateSourceMode[] = ['bcv', 'paralelo', 'usdt', 'manual'];

export const EarlyPaydayModal: React.FC<EarlyPaydayModalProps> = ({
  open,
  occurrence,
  accounts,
  todayStr,
  exchangeRates,
  rateHistory,
  onClose,
  onConfirm,
}) => {
  const liquidAccounts = useMemo(
    () => accounts.filter((a) => a.kind !== 'tarjeta_credito'),
    [accounts]
  );

  const [collectedDate, setCollectedDate] = useState(todayStr);
  const [amountInput, setAmountInput] = useState('');
  const [accountId, setAccountId] = useState('');
  const [rateSource, setRateSource] = useState<RateSourceMode>(
    exchangeRates.activeRateSource ?? 'bcv'
  );
  const [rateInput, setRateInput] = useState('');
  const [isHistoricalSnapshot, setIsHistoricalSnapshot] = useState(false);

  useEffect(() => {
    if (!open || !occurrence) return;
    const initialDate = todayStr;
    const initialSource = exchangeRates.activeRateSource ?? 'bcv';
    const lookup = lookupRateForDate(initialDate, rateHistory, exchangeRates, initialSource);
    const defaultAcc =
      liquidAccounts.find((a) => a.id === occurrence.accountId)?.id ??
      liquidAccounts[0]?.id ??
      occurrence.accountId;

    setCollectedDate(initialDate);
    setAmountInput(String(occurrence.amount));
    setAccountId(defaultAcc);
    setRateSource(lookup.source);
    setRateInput(String(lookup.rate));
    setIsHistoricalSnapshot(lookup.isHistoricalSnapshot);
  }, [open, occurrence, todayStr, exchangeRates, rateHistory, liquidAccounts]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !occurrence) return null;

  const handleDateChange = (nextDate: string) => {
    setCollectedDate(nextDate);
    if (rateSource !== 'manual') {
      const lookup = lookupRateForDate(nextDate, rateHistory, exchangeRates, rateSource);
      setRateInput(String(lookup.rate));
      setIsHistoricalSnapshot(lookup.isHistoricalSnapshot);
    }
  };

  const handleSourceChange = (nextSource: RateSourceMode) => {
    setRateSource(nextSource);
    const lookup = lookupRateForDate(collectedDate, rateHistory, exchangeRates, nextSource);
    setRateInput(String(lookup.rate));
    setIsHistoricalSnapshot(lookup.isHistoricalSnapshot);
  };

  const numericAmount = Math.max(0, Number(amountInput.replace(',', '.')) || 0);
  const numericRate = Math.max(0, Number(rateInput.replace(',', '.')) || 0);
  const lockedVes = Math.round(numericAmount * numericRate);
  const daysAhead = getEarlyDaysAhead(occurrence.date, collectedDate);
  const isEarly = daysAhead > 0;
  const canSubmit = numericAmount > 0 && numericRate > 0 && Boolean(accountId) && Boolean(collectedDate);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onConfirm({
      occurrence,
      collectedDate,
      amountUsd: numericAmount,
      accountId,
      rateSource,
      exchangeRateAtCollection: Number(numericRate.toFixed(2)),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Cobrar ingreso por adelantado"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-salda-surface border border-white/[0.1] p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
              <ArrowDownLeft className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Cobrar ingreso
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                <span className="font-medium text-slate-200">{occurrence.label}</span>
                <span aria-hidden="true">·</span>
                <span>Programado el {formatShortDate(occurrence.date)}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Date + early indicator */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-300">Fecha real de cobro</span>
              <input
                type="date"
                required
                data-testid="early-payday-date"
                value={collectedDate}
                onChange={(e) => handleDateChange(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-salda-bg border border-white/[0.1] text-sm text-white focus:outline-none focus:border-salda-accent"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-300">Monto recibido (USD)</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                data-testid="early-payday-amount"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-salda-bg border border-white/[0.1] text-sm font-mono tabular-nums text-white focus:outline-none focus:border-salda-accent"
              />
            </label>
          </div>

          {isEarly && (
            <div className="px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/25 flex items-center gap-2 text-xs text-emerald-300">
              <CalendarClock className="w-4 h-4 shrink-0" />
              <span>
                Cobro adelantado · <strong>{daysAhead}</strong>{' '}
                {daysAhead === 1 ? 'día' : 'días'} antes del {formatShortDate(occurrence.date)}.
              </span>
            </div>
          )}

          {/* Account selector */}
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Cuenta donde ingresó</span>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-salda-bg border border-white/[0.1] text-sm text-white focus:outline-none focus:border-salda-accent"
            >
              {liquidAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency === 'VES' ? formatMoney(acc.balance, 'VES') : formatMoney(acc.balance, 'USD')})
                </option>
              ))}
            </select>
          </label>

          {/* Locked exchange rate section */}
          <div className="rounded-2xl bg-salda-bg border border-white/[0.08] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-salda-accent" />
                Tasa del {formatShortDate(collectedDate)}
              </span>
              <span className="text-[11px] text-slate-400">
                {isHistoricalSnapshot ? 'Guardada ese día' : 'Tasa activa'}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {RATE_SOURCES.map((src) => {
                const active = rateSource === src;
                return (
                  <button
                    key={src}
                    type="button"
                    onClick={() => handleSourceChange(src)}
                    className={`py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                      active
                        ? 'bg-salda-surface-selected border-salda-accent text-salda-accent'
                        : 'bg-salda-surface border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {getRateSourceShortLabel(src)}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 shrink-0">Bs / $</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                data-testid="early-payday-rate"
                value={rateInput}
                onChange={(e) => {
                  setRateInput(e.target.value);
                  setRateSource('manual');
                  setIsHistoricalSnapshot(false);
                }}
                className="flex-1 h-10 px-3 rounded-xl bg-salda-surface border border-white/[0.1] text-sm font-mono tabular-nums text-white focus:outline-none focus:border-salda-accent"
              />
            </div>

            <div className="pt-2 border-t border-white/[0.06] space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Equivalente fijado en Bs</span>
                <span className="font-mono tabular-nums text-sm font-bold text-emerald-400">
                  {formatMoney(lockedVes, 'VES')}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                Se bloqueará la tasa del {formatShortDate(collectedDate)} aunque cambie el{' '}
                {formatShortDate(occurrence.date)}.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-11 px-4 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/[0.06] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              data-testid="confirm-early-payday-btn"
              className="h-11 px-5 rounded-xl bg-salda-accent hover:bg-salda-accent-hover disabled:opacity-40 text-xs font-bold text-salda-accent-ink inline-flex items-center gap-1.5 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              Confirmar cobro
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
