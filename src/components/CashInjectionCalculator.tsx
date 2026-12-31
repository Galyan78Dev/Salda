import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Calculator,
  CalendarCheck,
  CheckCircle2,
  RotateCcw,
  Sparkles,
  TrendingDown,
} from 'lucide-react';
import type { DebtItem, PayoffStrategy } from '../types/finance';
import {
  simulateCashInjection,
  type CashInjectionMode,
} from '../utils/cashInjection';
import { formatMoney, formatMonthYear, getProviderLabel } from '../utils/formatters';

interface CashInjectionCalculatorProps {
  debts: DebtItem[];
  exchangeRate?: number;
  monthlyExtraBudget: number;
  strategy: PayoffStrategy;
  todayStr: string;
}

const MODE_OPTIONS: { id: CashInjectionMode; label: string; hint: string }[] = [
  {
    id: 'seleccionadas',
    label: 'Específicas',
    hint: 'Elige exactamente a qué deudas aplicar el dinero.',
  },
  {
    id: 'avalancha',
    label: 'Avalancha',
    hint: 'Prioriza la tasa de interés más alta.',
  },
  {
    id: 'bola_de_nieve',
    label: 'Bola de Nieve',
    hint: 'Liquida primero el saldo más pequeño.',
  },
  {
    id: 'igual',
    label: 'Reparto igual',
    hint: 'Divide el abono entre todas las deudas activas.',
  },
];

const USD_PRESETS = [50, 100, 250, 500];

export const CashInjectionCalculator: React.FC<CashInjectionCalculatorProps> = ({
  debts,
  exchangeRate = 52,
  monthlyExtraBudget,
  strategy,
  todayStr,
}) => {
  const activeDebts = useMemo(
    () => debts.filter((d) => d.status === 'activa' && d.remainingAmount > 0),
    [debts]
  );

  const [inputCurrency, setInputCurrency] = useState<'USD' | 'VES'>('USD');
  const [cashInput, setCashInput] = useState<string>('100');
  const [mode, setMode] = useState<CashInjectionMode>('seleccionadas');
  const [selectedDebtIds, setSelectedDebtIds] = useState<string[]>(() =>
    activeDebts[0] ? [activeDebts[0].id] : []
  );
  const [customAllocInputs, setCustomAllocInputs] = useState<Record<string, string>>({});

  // Keep selected IDs synced when debts change (remove settled/deleted IDs)
  const validSelectedIds = useMemo(() => {
    const activeIds = new Set(activeDebts.map((d) => d.id));
    const filtered = selectedDebtIds.filter((id) => activeIds.has(id));
    if (filtered.length === 0 && mode === 'seleccionadas' && selectedDebtIds.length === 0 && activeDebts[0]) {
      return [activeDebts[0].id];
    }
    return filtered;
  }, [activeDebts, selectedDebtIds, mode]);

  const parsedInput = useMemo(() => {
    const n = Number(cashInput.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : 0;
  }, [cashInput]);

  const safeRate = Number.isFinite(exchangeRate) && exchangeRate > 0 ? exchangeRate : 52;
  const cashAmountUsd = inputCurrency === 'VES' ? parsedInput / safeRate : parsedInput;

  const customAllocationsUsd = useMemo(() => {
    const map: Record<string, number> = {};
    for (const [id, raw] of Object.entries(customAllocInputs)) {
      const n = Number(raw.replace(',', '.'));
      if (Number.isFinite(n) && n > 0) {
        map[id] = inputCurrency === 'VES' ? n / safeRate : n;
      }
    }
    return map;
  }, [customAllocInputs, inputCurrency, safeRate]);

  const result = useMemo(
    () =>
      simulateCashInjection({
        debts: activeDebts,
        cashAmountUsd,
        mode,
        selectedDebtIds: validSelectedIds,
        customAllocationsUsd:
          mode === 'seleccionadas' && Object.keys(customAllocationsUsd).length > 0
            ? customAllocationsUsd
            : undefined,
        monthlyExtraBudget,
        strategy,
        todayStr,
        exchangeRate: safeRate,
      }),
    [
      activeDebts,
      cashAmountUsd,
      mode,
      validSelectedIds,
      customAllocationsUsd,
      monthlyExtraBudget,
      strategy,
      todayStr,
      safeRate,
    ]
  );

  const toggleDebt = (id: string) => {
    setSelectedDebtIds((prev) => {
      const base = prev.length === 0 && validSelectedIds.length > 0 ? validSelectedIds : prev;
      return base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
    });
  };

  const selectAllDebts = () => {
    setSelectedDebtIds(activeDebts.map((d) => d.id));
  };

  const handleReset = () => {
    setCashInput('100');
    setInputCurrency('USD');
    setMode('seleccionadas');
    setSelectedDebtIds(activeDebts[0] ? [activeDebts[0].id] : []);
    setCustomAllocInputs({});
  };

  const activeModeMeta = MODE_OPTIONS.find((m) => m.id === mode)!;

  return (
    <motion.section
      id="cash-injection-calculator"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      aria-labelledby="cash-calc-title"
      className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 flex flex-col gap-5 scroll-mt-20"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <span className="w-10 h-10 rounded-xl bg-salda-accent/15 border border-salda-accent/30 flex items-center justify-center text-salda-accent shrink-0">
            <Calculator className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h2 id="cash-calc-title" className="text-base sm:text-lg font-semibold text-white leading-tight">
              Calculadora de abono extra
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Simula el impacto de inyectar efectivo extra hoy a deudas específicas sin alterar tus saldos reales.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleReset}
          aria-label="Reiniciar simulación"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-salda-bg hover:bg-white/[0.06] border border-white/[0.08] text-xs font-medium text-slate-300 transition-colors shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Reiniciar</span>
        </button>
      </div>

      {activeDebts.length === 0 ? (
        <div className="py-8 text-center space-y-2 border border-dashed border-white/[0.08] rounded-2xl">
          <CalendarCheck className="w-8 h-8 text-emerald-400 mx-auto" />
          <p className="text-sm font-medium text-slate-200">
            No tienes deudas activas para simular.
          </p>
          <p className="text-xs text-slate-400">
            Agrega una deuda o tarjeta para probar distintos escenarios de abono extra.
          </p>
        </div>
      ) : (
        <>
          {/* Controls: Cash amount + currency + quick presets */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-5 space-y-1.5">
              <label htmlFor="cash-injection-amount" className="block text-xs font-medium text-slate-300">
                Monto extra disponible hoy
              </label>
              <div className="flex items-stretch gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono font-semibold text-salda-accent">
                    {inputCurrency === 'USD' ? '$' : 'Bs'}
                  </span>
                  <input
                    id="cash-injection-amount"
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    value={cashInput}
                    onChange={(e) => setCashInput(e.target.value)}
                    placeholder="100"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-salda-bg border border-white/[0.1] focus:border-salda-accent text-base font-mono font-semibold tabular-nums text-white outline-none"
                  />
                </div>
                <div
                  role="group"
                  aria-label="Moneda del abono"
                  className="inline-flex p-1 rounded-xl bg-salda-bg border border-white/[0.08] shrink-0"
                >
                  {(['USD', 'VES'] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => {
                        if (curr === inputCurrency) return;
                        const converted =
                          curr === 'VES'
                            ? Math.round(parsedInput * safeRate * 100) / 100
                            : Math.round((parsedInput / safeRate) * 100) / 100;
                        setInputCurrency(curr);
                        setCashInput(converted > 0 ? String(converted) : '');
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        inputCurrency === curr
                          ? 'bg-salda-accent text-salda-accent-ink'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {curr === 'USD' ? '$' : 'Bs'}
                    </button>
                  ))}
                </div>
              </div>
              {inputCurrency === 'VES' && parsedInput > 0 && (
                <p className="text-[11px] font-mono tabular-nums text-slate-400">
                  Equivale a ≈ {formatMoney(cashAmountUsd, 'USD')} (tasa {safeRate.toFixed(2)} Bs/$)
                </p>
              )}
            </div>

            <div className="lg:col-span-7 space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">Montos rápidos</span>
              <div className="flex flex-wrap items-center gap-2">
                {USD_PRESETS.map((usdPreset) => {
                  const valueInCurr =
                    inputCurrency === 'VES'
                      ? Math.round(usdPreset * safeRate)
                      : usdPreset;
                  const active = Math.abs(cashAmountUsd - usdPreset) < 0.5;
                  return (
                    <button
                      key={usdPreset}
                      type="button"
                      onClick={() => setCashInput(String(valueInCurr))}
                      className={`px-3 py-2 rounded-xl border text-xs font-mono font-semibold tabular-nums transition-colors ${
                        active
                          ? 'bg-salda-surface-selected border-salda-accent text-salda-accent-hover'
                          : 'bg-salda-bg border-white/[0.08] text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {inputCurrency === 'USD' ? `$${usdPreset}` : `Bs ${valueInCurr.toLocaleString('es-VE')}`}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    const total =
                      inputCurrency === 'VES'
                        ? Math.round(result.totalDebtBeforeUsd * safeRate * 100) / 100
                        : result.totalDebtBeforeUsd;
                    setCashInput(String(total));
                  }}
                  className="px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold transition-colors"
                >
                  Liquidar todo
                </button>
              </div>
            </div>
          </div>

          {/* Distribution Mode Tabs */}
          <div className="space-y-2">
            <div
              role="tablist"
              aria-label="Modo de distribución del abono extra"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-salda-bg border border-white/[0.06] rounded-xl"
            >
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === opt.id}
                  onClick={() => setMode(opt.id)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    mode === opt.id
                      ? 'bg-salda-surface-selected text-salda-accent-hover border border-salda-accent/40'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400">{activeModeMeta.hint}</p>
          </div>

          {/* KPI Impact Summary */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-salda-bg border border-white/[0.07]">
              <div className="text-[11px] text-slate-400">Saldo tras abono</div>
              <div className="font-mono tabular-nums text-lg font-bold text-white mt-0.5">
                {formatMoney(result.totalDebtAfterUsd, 'USD')}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                de {formatMoney(result.totalDebtBeforeUsd, 'USD')}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-salda-bg border border-white/[0.07]">
              <div className="text-[11px] text-slate-400">Meses ahorrados</div>
              <div className="font-mono tabular-nums text-lg font-bold text-salda-accent mt-0.5">
                {result.monthsSaved} {result.monthsSaved === 1 ? 'mes' : 'meses'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                {result.totalDebtAfterUsd <= 0.01
                  ? '¡Deuda cero hoy!'
                  : `Libre: ${formatMonthYear(result.debtFreeDateAfter)}`}
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-salda-bg border border-white/[0.07]">
              <div className="text-[11px] text-slate-400">Interés ahorrado</div>
              <div className="font-mono tabular-nums text-lg font-bold text-emerald-400 mt-0.5">
                {formatMoney(result.interestSaved, 'USD')}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                {formatMoney(result.projected.totalInterestProjected, 'USD')} restante
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-salda-bg border border-white/[0.07]">
              <div className="text-[11px] text-slate-400">Liquidadas hoy</div>
              <div className="font-mono tabular-nums text-lg font-bold text-sky-400 mt-0.5">
                {result.paidOffDebtIds.length} / {activeDebts.length}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                Aplicado: {formatMoney(result.totalAppliedUsd, 'USD')}
              </div>
            </div>
          </div>

          {result.unallocatedUsd > 0.01 && (
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 shrink-0 text-amber-300" />
              <span>
                Te sobrarían{' '}
                <strong className="font-mono tabular-nums">
                  {formatMoney(result.unallocatedUsd, 'USD')}
                </strong>{' '}
                {mode === 'seleccionadas'
                  ? 'después de cubrir las deudas seleccionadas.'
                  : 'tras liquidar todas tus deudas activas.'}
              </span>
            </div>
          )}

          {/* Per-debt selection & impact breakdown */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                <TrendingDown className="w-3.5 h-3.5 text-salda-accent" />
                Impacto por deuda ({activeDebts.length})
              </span>
              {mode === 'seleccionadas' && (
                <button
                  type="button"
                  onClick={selectAllDebts}
                  className="text-salda-accent hover:underline font-medium"
                >
                  Seleccionar todas
                </button>
              )}
            </div>

            <div className="space-y-2">
              {result.debtImpacts.map((impact) => {
                const isSelected = validSelectedIds.includes(impact.debtId);
                const providerLabel = impact.customProviderName || getProviderLabel(impact.provider);

                return (
                  <div
                    key={impact.debtId}
                    className={`p-3.5 rounded-2xl border transition-colors ${
                      impact.paidOffNow
                        ? 'bg-emerald-500/10 border-emerald-400/35'
                        : impact.appliedUsd > 0
                          ? 'bg-[#1D2118] border-salda-accent/30'
                          : 'bg-salda-bg border-white/[0.06]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {mode === 'seleccionadas' && (
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleDebt(impact.debtId)}
                            aria-label={`Incluir ${impact.title} en la simulación`}
                            className="w-4 h-4 accent-salda-accent rounded cursor-pointer shrink-0"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-semibold text-white truncate">
                              {impact.title}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {providerLabel}
                              {impact.apr > 0 ? ` · ${impact.apr}% APR` : ''}
                            </span>
                            {impact.paidOffNow && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" />
                                Liquidada hoy
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">
                            {formatMoney(impact.balanceBeforeUsd, 'USD')} →{' '}
                            <span className={impact.paidOffNow ? 'text-emerald-300 font-semibold' : 'text-slate-200'}>
                              {formatMoney(impact.balanceAfterUsd, 'USD')}
                            </span>
                            {impact.appliedUsd > 0 && (
                              <>
                                {' · '}
                                <span className="text-salda-accent">
                                  -{formatMoney(impact.appliedUsd, 'USD')} ({impact.percentReduced}%)
                                </span>
                                {impact.installmentsCoveredApprox > 0 && (
                                  <span className="text-slate-400">
                                    {' '}≈ {impact.installmentsCoveredApprox} cuotas
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      {mode === 'seleccionadas' && isSelected && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <label
                            htmlFor={`alloc-${impact.debtId}`}
                            className="text-[11px] text-slate-400"
                          >
                            Fijar ({inputCurrency === 'USD' ? '$' : 'Bs'})
                          </label>
                          <input
                            id={`alloc-${impact.debtId}`}
                            type="number"
                            min={0}
                            step="any"
                            inputMode="decimal"
                            value={customAllocInputs[impact.debtId] ?? ''}
                            onChange={(e) =>
                              setCustomAllocInputs((prev) => ({
                                ...prev,
                                [impact.debtId]: e.target.value,
                              }))
                            }
                            placeholder="Auto"
                            className="w-20 px-2 py-1 rounded-lg bg-salda-bg border border-white/[0.12] focus:border-salda-accent text-xs font-mono tabular-nums text-white outline-none text-right"
                          />
                        </div>
                      )}
                    </div>

                    {/* Visual before/after progress bar */}
                    <div className="mt-2.5 h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          impact.paidOffNow ? 'bg-emerald-400' : 'bg-salda-accent'
                        }`}
                        style={{ width: `${Math.max(0, Math.min(100, impact.percentReduced))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </motion.section>
  );
};
