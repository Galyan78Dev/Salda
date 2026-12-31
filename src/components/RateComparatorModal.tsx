import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, RefreshCw, TrendingUp, X } from 'lucide-react';
import type { ExchangeRates, RateSourceMode } from '../types/finance';
import {
  comparePaymentOptions,
  computeRateGapMetrics,
  type DailyRateSnapshot,
} from '../utils/rateComparator';
import { formatMoney, formatShortDate } from '../utils/formatters';

interface RateComparatorModalProps {
  open: boolean;
  exchangeRates: ExchangeRates;
  history: DailyRateSnapshot[];
  rateSyncing?: boolean;
  onSyncRates?: () => void;
  onSelectActiveSource?: (mode: RateSourceMode) => void;
  onClose: () => void;
}

export const RateComparatorModal: React.FC<RateComparatorModalProps> = ({
  open,
  exchangeRates,
  history,
  rateSyncing = false,
  onSyncRates,
  onSelectActiveSource,
  onClose,
}) => {
  const [priceInput, setPriceInput] = useState('50');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const gap = useMemo(() => computeRateGapMetrics(exchangeRates), [exchangeRates]);
  const numericPrice = Math.max(0, Number(priceInput.replace(',', '.')) || 0);
  const comparison = useMemo(
    () => comparePaymentOptions(numericPrice, exchangeRates),
    [numericPrice, exchangeRates]
  );

  const maxHistRate = useMemo(
    () => Math.max(1, ...history.flatMap((h) => [h.bcvUsdVes, h.parallelUsdVes, h.usdtVes])),
    [history]
  );

  if (!open) return null;

  const rateCards: Array<{
    id: RateSourceMode | 'eur';
    label: string;
    value: number;
    meta: string;
    active?: boolean;
  }> = [
    {
      id: 'bcv',
      label: 'BCV USD',
      value: gap.bcvUsdVes,
      meta: 'Tasa oficial',
      active: exchangeRates.activeRateSource === 'bcv',
    },
    {
      id: 'paralelo',
      label: 'Paralelo',
      value: gap.parallelUsdVes,
      meta: `${gap.parallelVsBcvPct >= 0 ? '+' : ''}${gap.parallelVsBcvPct}% vs BCV`,
      active: exchangeRates.activeRateSource === 'paralelo',
    },
    {
      id: 'usdt',
      label: 'USDT',
      value: gap.usdtVes,
      meta: `${gap.usdtVsBcvPct >= 0 ? '+' : ''}${gap.usdtVsBcvPct}% vs BCV`,
      active: exchangeRates.activeRateSource === 'usdt',
    },
    {
      id: 'eur',
      label: 'BCV EUR',
      value: gap.bcvEurVes,
      meta: `${gap.eurVsUsdPct >= 0 ? '+' : ''}${gap.eurVsUsdPct}% vs USD`,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Comparador de tasas BCV, paralelo y USDT"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-salda-surface border border-white/[0.1] p-5 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-salda-accent" />
              Comparador de tasas
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Brecha cambiaria real entre BCV, paralelo y USDT.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {onSyncRates && (
              <button
                type="button"
                onClick={onSyncRates}
                disabled={rateSyncing}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-salda-bg border border-white/[0.08] hover:border-salda-accent/50 text-[11px] font-medium text-slate-200 disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${rateSyncing ? 'animate-spin' : ''}`} />
                Actualizar
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar comparador"
              className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Side-by-side rates */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {rateCards.map((card) => {
            const selectable = card.id !== 'eur' && Boolean(onSelectActiveSource);
            return (
              <button
                key={card.id}
                type="button"
                disabled={!selectable}
                onClick={() => {
                  if (selectable && card.id !== 'eur') {
                    onSelectActiveSource?.(card.id);
                  }
                }}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  card.active
                    ? 'bg-salda-surface-selected border-salda-accent'
                    : 'bg-salda-bg border-white/[0.08] hover:border-white/20 disabled:hover:border-white/[0.08]'
                }`}
              >
                <div className="text-[11px] text-slate-400">{card.label}</div>
                <div className="font-display font-bold tabular-nums text-base text-white mt-0.5">
                  Bs {card.value.toFixed(2)}
                </div>
                <div
                  className={`font-mono text-[10px] mt-0.5 ${
                    card.id === 'bcv' ? 'text-slate-400' : 'text-salda-accent'
                  }`}
                >
                  {card.meta}
                </div>
              </button>
            );
          })}
        </div>

        {/* Gap strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-salda-bg border border-white/[0.06] text-xs">
          <span className="text-slate-400">
            Diferencia Paralelo − BCV:{' '}
            <strong className="text-white font-display tabular-nums">
              Bs {Math.abs(gap.parallelVsBcvBs).toLocaleString('es-VE')}
            </strong>
          </span>
          <span className="font-mono text-[11px] text-amber-300">
            Brecha {gap.parallelVsBcvPct}%
          </span>
        </div>

        {/* Best currency payment simulator */}
        <div className="rounded-xl bg-salda-bg border border-white/[0.08] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-white">
                ¿En qué moneda te conviene pagar?
              </h3>
              <p className="text-[11px] text-slate-400">
                Si un comercio marca un precio en $, compara cuánto equivale realmente.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-slate-400">$</span>
              <input
                type="number"
                min="0"
                step="1"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                aria-label="Monto en dólares a comparar"
                className="w-24 rounded-lg bg-salda-surface border border-white/[0.12] focus:border-salda-accent px-2.5 py-1.5 font-display font-bold tabular-nums text-sm text-white outline-none text-right"
              />
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] text-xs">
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-slate-300">En Bs a tasa BCV</span>
              <span className="font-display font-bold tabular-nums text-white">
                {formatMoney(comparison.costInBsAtBcv, 'VES')}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-slate-300">En Bs a tasa Paralelo</span>
              <span className="font-display font-bold tabular-nums text-slate-200">
                {formatMoney(comparison.costInBsAtParallel, 'VES')}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-slate-300">Si cambias USDT para pagar a BCV</span>
              <span className="font-display font-bold tabular-nums text-emerald-300">
                ≈ {formatMoney(comparison.effectiveUsdSellingUsdt, 'USD')}
              </span>
            </div>
            <div className="py-2 flex items-center justify-between gap-2">
              <span className="text-slate-300">Si cambias $ efectivo para pagar a BCV</span>
              <span className="font-display font-bold tabular-nums text-salda-accent">
                ≈ {formatMoney(comparison.effectiveUsdSellingParallel, 'USD')}
              </span>
            </div>
          </div>

          <div className="text-xs text-emerald-300 font-medium pt-1">
            Recomendación: {comparison.bestOptionLabel}
            {comparison.savingsVsUsdPercent > 0
              ? ` (ahorras ≈ ${comparison.savingsVsUsdPercent}% frente a pagar en divisas)`
              : ''}
          </div>
        </div>

        {/* Real local history */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-200">
              <TrendingUp className="w-3.5 h-3.5 text-salda-accent" />
              Historial guardado en este equipo
            </span>
            <span className="text-[11px] text-slate-400">
              {history.length} {history.length === 1 ? 'registro' : 'registros'}
            </span>
          </div>
          {history.length <= 1 ? (
            <p className="text-[11px] text-slate-400">
              Se guardará automáticamente una instantánea real cada día que abras Salda para comparar la evolución.
            </p>
          ) : (
            <div className="grid grid-cols-7 sm:grid-cols-10 gap-1.5 items-end h-20 pt-2">
              {history.slice(-10).map((snap) => {
                const hBcv = Math.max(8, Math.round((snap.bcvUsdVes / maxHistRate) * 100));
                const hPar = Math.max(8, Math.round((snap.parallelUsdVes / maxHistRate) * 100));
                return (
                  <div
                    key={snap.date}
                    className="flex flex-col items-center gap-1 h-full justify-end"
                    title={`${formatShortDate(snap.date)} · BCV Bs ${snap.bcvUsdVes.toFixed(2)} · Par Bs ${snap.parallelUsdVes.toFixed(2)}`}
                  >
                    <div className="flex items-end gap-0.5 h-12 w-full justify-center">
                      <span
                        className="w-1.5 rounded-t bg-salda-accent/85"
                        style={{ height: `${hBcv}%` }}
                      />
                      <span
                        className="w-1.5 rounded-t bg-amber-400/80"
                        style={{ height: `${hPar}%` }}
                      />
                    </div>
                    <span className="text-[9px] text-slate-500 font-mono">
                      {snap.date.slice(8, 10)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
