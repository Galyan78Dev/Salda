import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  ChevronRight,
  Eye,
  EyeOff,
  LayoutGrid,
  PieChart,
  PiggyBank,
  Plus,
  RefreshCw,
  Repeat,
  Wallet,
  X,
} from 'lucide-react';
import type {
  BcvRateInfo,
  CurrencyCode,
  DebtItem,
  ExchangeRates,
  FinancialAccount,
  MovementRecord,
  MovementType,
  PaydaySchedule,
  PaymentRecord,
  PayoffStrategy,
  RateSourceMode,
  RecurringExpense,
} from '../types/finance';
import {
  fromUsdWithRates,
  simulateDebtPayoff,
  toUsdBalance,
} from '../utils/debtEngine';
import { computeMonthlyBalanceSummary } from '../utils/monthlyBalance';
import type { EarlyPaydayCollection } from '../utils/earlyPayday';
import {
  formatDisplayMoney,
  formatMoney,
  formatMonthYear,
  formatShortDate,
} from '../utils/formatters';
import { BankBrandEmblem } from './BankBrandEmblem';

const HERO_BALANCE_MODE_KEY = 'salda_hero_balance_mode_v1';

interface HomeHeroSectionProps {
  debts: DebtItem[];
  accounts: FinancialAccount[];
  paydays: PaydaySchedule[];
  movements?: MovementRecord[];
  payments?: PaymentRecord[];
  recurrings?: RecurringExpense[];
  earlyCollections?: EarlyPaydayCollection[];
  monthlyExtraBudget: number;
  strategy: PayoffStrategy;
  todayStr: string;
  currency: CurrencyCode;
  exchangeRate: number;
  exchangeRates?: ExchangeRates;
  rateMode?: RateSourceMode;
  bcvMeta?: BcvRateInfo | null;
  rateSyncing?: boolean;
  masked: boolean;
  onToggleMask: () => void;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onChangeExchangeRate: (rate: number) => void;
  onSaveExchangeRates?: (next: ExchangeRates) => void;
  onSyncBcvRate?: () => void;
  onQuickMovement?: (type: MovementType) => void;
  onOpenMovements: () => void;
  onOpenAccounts: () => void;
  onOpenCalendar?: () => void;
  onOpenAddPayday: () => void;
  onOpenRecurrings?: () => void;
  onOpenCustomizeWidgets: () => void;
  onOpenDebts: () => void;
  onOpenBudgets?: () => void;
  onOpenGoals?: () => void;
  onEditAccount: (acc: FinancialAccount) => void;
  onAddAccount: () => void;
  onOpenRateComparator?: () => void;
}

export const HomeHeroSection: React.FC<HomeHeroSectionProps> = ({
  debts,
  accounts,
  paydays,
  movements = [],
  payments = [],
  recurrings = [],
  earlyCollections = [],
  monthlyExtraBudget,
  strategy,
  todayStr,
  currency,
  exchangeRate,
  exchangeRates,
  rateMode = 'bcv',
  bcvMeta = null,
  rateSyncing = false,
  masked,
  onToggleMask,
  onChangeCurrency,
  onChangeExchangeRate,
  onSaveExchangeRates,
  onSyncBcvRate,
  onQuickMovement,
  onOpenMovements,
  onOpenAccounts,
  onOpenCalendar,
  onOpenAddPayday,
  onOpenRecurrings,
  onOpenCustomizeWidgets,
  onOpenDebts,
  onOpenBudgets,
  onOpenGoals,
  onEditAccount,
  onAddAccount,
  onOpenRateComparator,
}) => {
  const [editingRate, setEditingRate] = useState(false);
  const [rateInput, setRateInput] = useState(() => String(exchangeRate));
  const [draftParallel, setDraftParallel] = useState(() =>
    String(exchangeRates?.parallelUsdVes ?? exchangeRate)
  );
  const [draftUsdt, setDraftUsdt] = useState(() =>
    String(exchangeRates?.usdtVes ?? exchangeRate)
  );
  const [draftEur, setDraftEur] = useState(() =>
    String(exchangeRates?.bcvEurVes ?? Number((exchangeRate * 1.085).toFixed(2)))
  );
  const [draftSource, setDraftSource] = useState<RateSourceMode>(
    exchangeRates?.activeRateSource ?? rateMode
  );

  const [balanceView, setBalanceView] = useState<'hoy' | 'mes'>(() => {
    try {
      const saved = localStorage.getItem(HERO_BALANCE_MODE_KEY);
      return saved === 'mes' ? 'mes' : 'hoy';
    } catch {
      return 'hoy';
    }
  });

  const handleSelectBalanceView = (mode: 'hoy' | 'mes') => {
    setBalanceView(mode);
    try {
      localStorage.setItem(HERO_BALANCE_MODE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  const monthly = useMemo(
    () =>
      computeMonthlyBalanceSummary({
        accounts,
        debts,
        paydays,
        movements,
        payments,
        recurrings,
        earlyCollections,
        todayStr,
        exchangeRate,
        rates: exchangeRates,
      }),
    [
      accounts,
      debts,
      paydays,
      movements,
      payments,
      recurrings,
      earlyCollections,
      todayStr,
      exchangeRate,
      exchangeRates,
    ]
  );

  const sim = useMemo(
    () => simulateDebtPayoff(debts, monthlyExtraBudget, strategy, todayStr, exchangeRate),
    [debts, monthlyExtraBudget, strategy, todayStr, exchangeRate]
  );

  const fmt = (usd: number, showPlusSign = false) =>
    formatDisplayMoney(usd, {
      currency,
      exchangeRate,
      rates: exchangeRates,
      masked,
      showPlusSign,
    });

  // Build crisp trajectory line coordinates from payoff timeline (shows net improvement toward 0 debt)
  const sparkPoints = useMemo(() => {
    const timeline = sim.timeline;
    if (timeline.length <= 1) {
      return {
        path: 'M 0 38 L 320 38',
        endX: 320,
        endY: 38,
      };
    }
    const maxDebt = Math.max(1, ...timeline.map((p) => p.remainingTotal));
    const width = 320;
    const height = 44;
    const coords = timeline.map((p, idx) => {
      const x = (idx / (timeline.length - 1)) * (width - 8);
      // Higher curve as debt decreases (progress toward freedom)
      const progress = 1 - p.remainingTotal / maxDebt;
      const y = height - 6 - progress * (height - 14);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    });
    const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const last = coords[coords.length - 1];
    return { path, endX: last.x, endY: last.y };
  }, [sim.timeline]);

  const handleSaveRate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedManual = Number(rateInput.replace(',', '.'));
    const parsedParallel = Number(draftParallel.replace(',', '.'));
    const parsedUsdt = Number(draftUsdt.replace(',', '.'));
    const parsedEur = Number(draftEur.replace(',', '.'));

    if (onSaveExchangeRates && exchangeRates) {
      onSaveExchangeRates({
        ...exchangeRates,
        bcvEurVes:
          Number.isFinite(parsedEur) && parsedEur > 0 ? parsedEur : exchangeRates.bcvEurVes,
        parallelUsdVes:
          Number.isFinite(parsedParallel) && parsedParallel > 0
            ? parsedParallel
            : exchangeRates.parallelUsdVes,
        usdtVes:
          Number.isFinite(parsedUsdt) && parsedUsdt > 0 ? parsedUsdt : exchangeRates.usdtVes,
        manualUsdVes:
          Number.isFinite(parsedManual) && parsedManual > 0
            ? parsedManual
            : exchangeRates.manualUsdVes,
        activeRateSource: draftSource,
      });
    } else if (Number.isFinite(parsedManual) && parsedManual > 0) {
      onChangeExchangeRate(parsedManual);
    } else {
      setRateInput(String(exchangeRate));
    }
    setEditingRate(false);
  };

  const quickActions = [
    {
      id: 'movements',
      label: 'Movimientos',
      icon: ArrowUpDown,
      onClick: onOpenMovements,
    },
    {
      id: 'accounts',
      label: 'Cuentas',
      icon: Wallet,
      onClick: onOpenAccounts,
    },
    {
      id: 'recurrings',
      label: 'Recurrentes',
      icon: Repeat,
      onClick: onOpenRecurrings ?? onOpenAddPayday,
    },
    {
      id: 'widgets',
      label: 'Widgets',
      icon: LayoutGrid,
      onClick: onOpenCustomizeWidgets,
    },
  ];

  const activeSourceLabel =
    rateMode === 'paralelo'
      ? 'Paralelo'
      : rateMode === 'usdt'
        ? 'USDT'
        : rateMode === 'manual'
          ? 'Manual'
          : 'BCV';

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      aria-label="Resumen principal de balance, ingresos y deudas"
      className="space-y-6"
    >
      {/* Atmospheric Hero */}
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.08] bg-salda-surface">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 salda-hero-glow"
        />

        <div className="relative z-10 p-4 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-center">
          {/* Left / Center Balance Showcase */}
          <div className="lg:col-span-7 flex flex-col items-center lg:items-start text-center lg:text-left space-y-3 sm:space-y-3.5">
            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
              <span className="text-sm font-medium text-slate-300/90">Mi balance</span>
              <div
                role="tablist"
                aria-label="Modo de visualización de balance"
                className="inline-flex items-center p-0.5 rounded-full bg-black/35 border border-white/[0.08]"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={balanceView === 'hoy'}
                  data-testid="balance-mode-hoy"
                  onClick={() => handleSelectBalanceView('hoy')}
                  className={`min-h-[28px] px-3 py-0.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                    balanceView === 'hoy'
                      ? 'bg-white text-salda-accent-ink'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Hoy
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={balanceView === 'mes'}
                  data-testid="balance-mode-mes"
                  onClick={() => handleSelectBalanceView('mes')}
                  className={`min-h-[28px] px-3 py-0.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap ${
                    balanceView === 'mes'
                      ? 'bg-white text-salda-accent-ink'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Fin de mes
                </button>
              </div>
              <button
                type="button"
                onClick={onToggleMask}
                aria-label={masked ? 'Mostrar montos' : 'Ocultar montos'}
                className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-full text-slate-300/80 hover:text-white hover:bg-white/[0.08] transition-colors"
              >
                {masked ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <div
              data-testid="hero-net-balance"
              className="font-display tabular-nums text-4xl sm:text-5xl font-bold tracking-tight text-white"
            >
              {balanceView === 'hoy'
                ? fmt(monthly.liquidTodayUsd)
                : fmt(monthly.projectedMonthEndUsd, monthly.projectedMonthEndUsd > 0)}
            </div>

            <div className="space-y-1">
              <div className="text-xs sm:text-sm font-medium flex flex-wrap items-center justify-center lg:justify-start gap-2">
                {balanceView === 'hoy' ? (
                  <>
                    <span className="text-salda-accent">Dinero real en tus cuentas</span>
                    <span aria-hidden="true" className="text-slate-500 hidden sm:inline">
                      ·
                    </span>
                    <span className="text-slate-300">
                      {sim.totalCurrentDebt <= 0
                        ? 'Libre de deudas'
                        : `Libre en ${sim.monthsToDebtFree} ${sim.monthsToDebtFree === 1 ? 'mes' : 'meses'} (${formatMonthYear(sim.debtFreeDate)})`}
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      className={
                        monthly.monthStatus === 'sobra'
                          ? 'text-emerald-400'
                          : monthly.monthStatus === 'justo'
                            ? 'text-amber-400'
                            : 'text-rose-400'
                      }
                    >
                      {monthly.monthStatus === 'sobra'
                        ? `↑ Te alcanza ${monthly.monthNameLabel}`
                        : monthly.monthStatus === 'justo'
                          ? `• Cierre justo en ${monthly.monthNameLabel}`
                          : `↓ Te faltan ${fmt(Math.abs(monthly.projectedMonthEndUsd))} en ${monthly.monthNameLabel}`}
                    </span>
                    <span aria-hidden="true" className="text-slate-500 hidden sm:inline">
                      ·
                    </span>
                    <span className="text-slate-400">
                      Base hoy: {fmt(monthly.liquidTodayUsd)}
                    </span>
                  </>
                )}
              </div>

              <div className="text-xs text-slate-400 flex flex-wrap items-center justify-center lg:justify-start gap-2">
                {editingRate ? (
                  <form
                    onSubmit={handleSaveRate}
                    data-testid="hero-rates-popover"
                    className="mt-2 w-full max-w-sm rounded-2xl bg-salda-surface-alt border border-salda-accent/35 p-3 space-y-2.5 text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-white">
                        Tasas de cambio (Bs)
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingRate(false)}
                        aria-label="Cerrar editor de tasas"
                        className="p-1 text-slate-400 hover:text-white"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {(
                        [
                          { id: 'bcv', label: 'BCV' },
                          { id: 'paralelo', label: 'Paralelo' },
                          { id: 'usdt', label: 'USDT' },
                          { id: 'manual', label: 'Manual' },
                        ] as const
                      ).map((mode) => (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => setDraftSource(mode.id)}
                          className={`py-1 rounded-lg text-[10px] font-semibold border ${
                            draftSource === mode.id
                              ? 'bg-salda-surface-selected border-salda-accent text-salda-accent-hover'
                              : 'bg-salda-bg border-white/[0.08] text-slate-400'
                          }`}
                        >
                          {mode.label}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[10px]">
                      <label className="space-y-0.5 text-slate-400">
                        <span>Manual Bs/$</span>
                        <input
                          type="number"
                          step="0.01"
                          min="1"
                          value={rateInput}
                          onChange={(e) => setRateInput(e.target.value)}
                          className="w-full px-2 py-1 rounded-lg bg-salda-bg border border-white/[0.1] font-mono text-xs text-white outline-none"
                        />
                      </label>
                      <label className="space-y-0.5 text-slate-400">
                        <span>Paralelo Bs/$</span>
                        <input
                          type="number"
                          step="0.01"
                          min="1"
                          value={draftParallel}
                          onChange={(e) => setDraftParallel(e.target.value)}
                          className="w-full px-2 py-1 rounded-lg bg-salda-bg border border-white/[0.1] font-mono text-xs text-white outline-none"
                        />
                      </label>
                      <label className="space-y-0.5 text-slate-400">
                        <span>USDT Bs/₮</span>
                        <input
                          type="number"
                          step="0.01"
                          min="1"
                          value={draftUsdt}
                          onChange={(e) => setDraftUsdt(e.target.value)}
                          className="w-full px-2 py-1 rounded-lg bg-salda-bg border border-white/[0.1] font-mono text-xs text-white outline-none"
                        />
                      </label>
                      <label className="space-y-0.5 text-slate-400">
                        <span>BCV EUR Bs/€</span>
                        <input
                          type="number"
                          step="0.01"
                          min="1"
                          value={draftEur}
                          onChange={(e) => setDraftEur(e.target.value)}
                          className="w-full px-2 py-1 rounded-lg bg-salda-bg border border-white/[0.1] font-mono text-xs text-white outline-none"
                        />
                      </label>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      {onSyncBcvRate ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSyncBcvRate();
                            setEditingRate(false);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-[10px] text-salda-accent-hover font-medium"
                        >
                          Sincronizar en vivo
                        </button>
                      ) : (
                        <span />
                      )}
                      <button
                        type="submit"
                        className="px-3 py-1 rounded-lg bg-salda-accent text-salda-accent-ink text-[11px] font-bold"
                      >
                        Aplicar
                      </button>
                    </div>
                  </form>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="hero-rate-button"
                      onClick={() => {
                        setRateInput(String(exchangeRates?.manualUsdVes ?? exchangeRate));
                        setDraftParallel(String(exchangeRates?.parallelUsdVes ?? exchangeRate));
                        setDraftUsdt(String(exchangeRates?.usdtVes ?? exchangeRate));
                        setDraftEur(
                          String(
                            exchangeRates?.bcvEurVes ?? Number((exchangeRate * 1.085).toFixed(2))
                          )
                        );
                        setDraftSource(exchangeRates?.activeRateSource ?? rateMode);
                        setEditingRate(true);
                      }}
                      title={
                        bcvMeta?.isLive
                          ? `Tasa ${activeSourceLabel} en vivo (${bcvMeta.source})`
                          : 'Toca para editar tasas de cambio'
                      }
                      className="hover:text-slate-200 underline decoration-white/20 underline-offset-2 transition-colors"
                    >
                      {activeSourceLabel} · Bs{' '}
                      {exchangeRate.toLocaleString('es-VE', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}{' '}
                      / $
                    </button>
                    {onSyncBcvRate && (
                      <button
                        type="button"
                        onClick={onSyncBcvRate}
                        disabled={rateSyncing}
                        aria-label="Sincronizar tasas en vivo"
                        title="Sincronizar tasas en vivo"
                        className="p-1 rounded-full text-slate-400 hover:text-salda-accent hover:bg-white/[0.08] disabled:opacity-50 transition-colors"
                      >
                        <RefreshCw className={`w-3 h-3 ${rateSyncing ? 'animate-spin' : ''}`} />
                      </button>
                    )}
                    {onOpenRateComparator && (
                      <>
                        <span aria-hidden="true" className="text-slate-600">
                          ·
                        </span>
                        <button
                          type="button"
                          data-testid="hero-open-comparator"
                          onClick={onOpenRateComparator}
                          className="text-salda-accent hover:text-salda-accent-hover font-medium transition-colors"
                        >
                          Brecha
                        </button>
                      </>
                    )}
                  </span>
                )}
              </div>
            </div>

            {/* Multi-Currency Segmented Switch */}
            <div
              role="group"
              aria-label="Moneda de visualización"
              className="flex flex-wrap items-center justify-center lg:justify-start gap-1 p-1 rounded-2xl sm:rounded-full bg-black/30 border border-white/[0.08] max-w-full"
            >
              {(
                [
                  { id: 'USD', label: '$ USD' },
                  { id: 'EUR', label: '€ EUR' },
                  { id: 'USDT', label: '₮ USDT' },
                  { id: 'VES', label: 'Bs VES' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`currency-pill-${opt.id}`}
                  onClick={() => onChangeCurrency(opt.id)}
                  className={`min-h-[32px] px-3 py-1 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    currency === opt.id
                      ? 'bg-white text-salda-accent-ink'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* 3-line Monthly Breakdown */}
            <div
              data-testid="hero-monthly-breakdown"
              className="w-full max-w-md rounded-2xl bg-black/25 border border-white/[0.08] px-3.5 py-2.5 text-left space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-300 inline-flex items-center gap-1.5 min-w-0">
                  <span className="text-emerald-400 font-bold w-3 text-center">+</span>
                  <span className="truncate">Por cobrar este mes</span>
                  {monthly.pendingIncomeCount > 0 && (
                    <span className="text-[10px] text-slate-500 shrink-0">
                      ({monthly.pendingIncomeCount})
                    </span>
                  )}
                </span>
                <span className="font-mono tabular-nums font-semibold text-emerald-400 whitespace-nowrap shrink-0">
                  {fmt(monthly.pendingIncomeMonthUsd, monthly.pendingIncomeMonthUsd > 0)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-300 inline-flex items-center gap-1.5 min-w-0">
                  <span className="text-rose-400 font-bold w-3 text-center">−</span>
                  <span className="truncate">Cuotas y fijos pendientes</span>
                  {monthly.pendingDebtsCount + monthly.pendingRecurringsCount > 0 && (
                    <span className="text-[10px] text-slate-500 shrink-0">
                      ({monthly.pendingDebtsCount + monthly.pendingRecurringsCount})
                    </span>
                  )}
                </span>
                <span className="font-mono tabular-nums font-semibold text-rose-300 whitespace-nowrap shrink-0">
                  {monthly.pendingObligationsMonthUsd > 0
                    ? fmt(-monthly.pendingObligationsMonthUsd)
                    : fmt(0)}
                </span>
              </div>

              <div className="border-t border-white/[0.08] pt-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-100 font-semibold inline-flex items-center gap-1.5 min-w-0">
                  <span className="text-slate-400 font-bold w-3 text-center">=</span>
                  <span className="truncate">Cierre estimado</span>
                </span>
                <span
                  data-testid="hero-breakdown-closing"
                  className={`font-mono tabular-nums font-bold whitespace-nowrap shrink-0 ${
                    monthly.monthStatus === 'sobra'
                      ? 'text-emerald-400'
                      : monthly.monthStatus === 'justo'
                        ? 'text-amber-400'
                        : 'text-rose-400'
                  }`}
                >
                  {fmt(monthly.projectedMonthEndUsd, monthly.projectedMonthEndUsd > 0)}
                </span>
              </div>
            </div>

            {/* Informational Month-to-Date Footer (separate from projection math) */}
            <div
              data-testid="hero-month-summary-footer"
              className="w-full max-w-md flex flex-wrap items-center justify-center lg:justify-start gap-x-2.5 gap-y-1 text-[11px] text-slate-400"
            >
              <span className="text-slate-500 font-medium">
                Así va tu mes:
              </span>
              <span className="whitespace-nowrap">
                Entró{' '}
                <strong className="font-mono tabular-nums text-emerald-300 font-semibold">
                  {fmt(monthly.receivedThisMonthUsd, monthly.receivedThisMonthUsd > 0)}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-600 hidden sm:inline">
                ·
              </span>
              <span className="whitespace-nowrap">
                Salió{' '}
                <strong className="font-mono tabular-nums text-rose-300 font-semibold">
                  {monthly.spentThisMonthUsd > 0 ? fmt(-monthly.spentThisMonthUsd) : fmt(0)}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-600 hidden sm:inline">
                ·
              </span>
              <span className="whitespace-nowrap">
                Deuda total{' '}
                <strong className="font-mono tabular-nums text-slate-200 font-semibold">
                  {fmt(monthly.totalDebtRemainingUsd)}
                </strong>
              </span>
            </div>

            {/* Minimal Trajectory Sparkline matching reference aesthetic */}
            <div className="w-full max-w-md pt-0.5 hidden sm:block">
              <svg
                viewBox="0 0 328 44"
                className="w-full h-9 overflow-visible"
                role="img"
                aria-label="Tendencia de reducción de deuda hacia saldo cero"
              >
                <path
                  d={sparkPoints.path}
                  fill="none"
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <circle
                  cx={sparkPoints.endX}
                  cy={sparkPoints.endY}
                  r="4"
                  fill="#FFFFFF"
                />
              </svg>
            </div>
          </div>

          {/* Right Column: Quick Actions + Positive vs Negative Cards */}
          <div className="lg:col-span-5 space-y-4 sm:space-y-5">
            {/* 4 Circular Quick Actions */}
            <div className="grid grid-cols-4 gap-2 sm:gap-3">
              {quickActions.map((action) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.id}
                    type="button"
                    onClick={action.onClick}
                    className="group flex flex-col items-center gap-1.5 sm:gap-2 focus:outline-none"
                  >
                    <span className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-salda-surface-hover group-hover:bg-salda-surface-strong border border-white/[0.1] group-focus-visible:ring-2 group-focus-visible:ring-salda-accent flex items-center justify-center transition-colors">
                      <Icon className="w-5 h-5 text-slate-100" />
                    </span>
                    <span className="text-[11px] sm:text-xs font-medium text-slate-300 group-hover:text-white whitespace-nowrap">
                      {action.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Side-by-Side Saldo Positivo vs Saldo Negativo Cards */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={onOpenCalendar ?? onOpenAccounts}
                data-testid="card-saldo-positivo"
                className="text-left rounded-2xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 transition-colors min-h-[100px] sm:min-h-[108px]"
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
                      <ArrowUp className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-salda-accent-ink stroke-[2.5]" />
                    </span>
                    <span className="text-[11px] sm:text-sm font-medium text-slate-200 whitespace-nowrap">
                      Saldo positivo
                    </span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500 shrink-0 hidden sm:block" />
                </div>

                <div>
                  <div className="font-mono tabular-nums text-lg sm:text-xl font-bold text-white">
                    {fmt(monthly.pendingIncomeMonthUsd, monthly.pendingIncomeMonthUsd > 0)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {monthly.nextPendingPayday
                      ? `Por cobrar · ${formatShortDate(monthly.nextPendingPayday.date)}`
                      : 'Sin cobros pendientes'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={onOpenDebts}
                data-testid="card-saldo-negativo"
                className="text-left rounded-2xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] p-3 sm:p-4 flex flex-col justify-between gap-2.5 sm:gap-3 transition-colors min-h-[100px] sm:min-h-[108px]"
              >
                <div className="flex items-center justify-between gap-1 w-full">
                  <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                    <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-rose-500 flex items-center justify-center shrink-0">
                      <ArrowDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-white stroke-[2.5]" />
                    </span>
                    <span className="text-[11px] sm:text-sm font-medium text-slate-200 whitespace-nowrap">
                      Saldo negativo
                    </span>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-500 shrink-0 hidden sm:block" />
                </div>

                <div>
                  <div className="font-mono tabular-nums text-lg sm:text-xl font-bold text-white">
                    {monthly.totalDebtRemainingUsd > 0
                      ? fmt(-monthly.totalDebtRemainingUsd)
                      : fmt(0)}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                    {monthly.activeDebtsCount}{' '}
                    {monthly.activeDebtsCount === 1 ? 'deuda activa' : 'deudas activas'}
                  </div>
                </div>
              </button>
            </div>

            {onQuickMovement && (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onQuickMovement('ingreso')}
                  className="py-2.5 px-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-xs font-semibold text-emerald-300 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5 shrink-0" />
                  <span className="sm:hidden">+ Ingreso</span>
                  <span className="hidden sm:inline">+ Registrar ingreso</span>
                </button>
                <button
                  type="button"
                  onClick={() => onQuickMovement('gasto')}
                  className="py-2.5 px-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-xs font-semibold text-rose-300 inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  - Gasto / POS
                </button>
              </div>
            )}

            {(onOpenBudgets || onOpenGoals) && (
              <div className="grid grid-cols-2 gap-3">
                {onOpenBudgets && (
                  <button
                    type="button"
                    onClick={onOpenBudgets}
                    className="py-2.5 px-3 rounded-xl bg-salda-surface hover:bg-[#1E221A] border border-white/[0.08] text-xs font-medium text-slate-200 inline-flex items-center justify-between gap-2 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <PieChart className="w-3.5 h-3.5 text-salda-accent shrink-0" />
                      Presupuestos
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  </button>
                )}
                {onOpenGoals && (
                  <button
                    type="button"
                    onClick={onOpenGoals}
                    className="py-2.5 px-2.5 sm:px-3 rounded-xl bg-salda-surface hover:bg-[#1E221A] border border-white/[0.08] text-[11px] sm:text-xs font-medium text-slate-200 inline-flex items-center justify-between gap-1.5 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <PiggyBank className="w-3.5 h-3.5 text-[#F07178] shrink-0" />
                      Metas y Ahorros
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* "Mis balances" Account Cards Row (Matching bottom reference strip) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg sm:text-xl font-semibold text-white">Mis balances</h2>
          <button
            type="button"
            onClick={onAddAccount}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-salda-accent hover:text-salda-accent-hover transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Agregar cuenta
          </button>
        </div>

        {accounts.length === 0 ? (
          <div className="rounded-2xl bg-salda-surface border border-white/[0.08] p-5 text-xs text-slate-400 flex items-center justify-between gap-3">
            <span>Agrega tus cuentas bancarias, billetera UBII o tarjetas de crédito.</span>
            <button
              type="button"
              onClick={onAddAccount}
              className="px-3 py-1.5 rounded-lg bg-salda-accent text-salda-accent-ink font-semibold whitespace-nowrap"
            >
              Crear cuenta
            </button>
          </div>
        ) : (
          <div className="flex lg:grid lg:grid-cols-4 gap-3 overflow-x-auto pb-1 snap-x snap-mandatory">
            {accounts.map((acc) => {
              const isCard = acc.kind === 'tarjeta_credito';
              const usdVal = toUsdBalance(acc.balance, acc.currency, exchangeRate);
              const displayAmountUsd = isCard ? -Math.abs(usdVal) : usdVal;
              const secondaryText = masked
                ? currency === 'VES'
                  ? '$ ••••'
                  : 'Bs ••••••'
                : currency === 'VES'
                  ? formatMoney(displayAmountUsd, 'USD')
                  : formatMoney(
                      fromUsdWithRates(displayAmountUsd, 'VES', exchangeRate, exchangeRates),
                      'VES'
                    );
              const limitUsd = toUsdBalance(acc.creditLimit, acc.currency, exchangeRate);
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => onEditAccount(acc)}
                  className="min-w-[205px] lg:min-w-0 snap-start text-left rounded-2xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] p-4 flex flex-col justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BankBrandEmblem account={acc} size="sm" />
                    <span className="text-sm font-medium text-slate-100 truncate">
                      {acc.name}
                    </span>
                  </div>

                  <div>
                    <div
                      className={`font-mono tabular-nums text-lg font-bold ${
                        isCard ? 'text-rose-300' : 'text-white'
                      }`}
                    >
                      {fmt(displayAmountUsd)}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5 truncate">
                      {isCard
                        ? `Límite ${fmt(limitUsd)} · Corte ${acc.cutoffDay || '-'}`
                        : `≈ ${secondaryText}`}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </motion.section>
  );
};
