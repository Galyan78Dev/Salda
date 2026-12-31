import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowUpDown,
  Calendar,
  CreditCard,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { FinancialAccount, PaydaySchedule, RateSourceMode } from '../types/finance';
import { getInstitutionById, inferInstitutionId } from '../data/venezuelaInstitutions';
import {
  computeAccountTotalsSummary,
  fromUsdToCurrency,
  toUsdBalance,
} from '../utils/debtEngine';
import {
  formatAccountDualCurrency,
  formatMoney,
  getAccountKindLabel,
  getFrequencyLabel,
} from '../utils/formatters';
import { BankBrandEmblem } from './BankBrandEmblem';

type AccountFilter = 'todas' | 'VES' | 'USD' | 'tarjetas';
type AccountSort = 'mayor_saldo' | 'menor_saldo' | 'favoritas' | 'nombre';

interface AccountsScreenViewProps {
  accounts: FinancialAccount[];
  paydays: PaydaySchedule[];
  currency: 'USD' | 'VES';
  exchangeRate: number;
  rateMode?: RateSourceMode;
  rateSyncing?: boolean;
  masked: boolean;
  onBackHome: () => void;
  onToggleMask: () => void;
  onChangeCurrency: (currency: 'USD' | 'VES') => void;
  onChangeExchangeRate: (rate: number) => void;
  onSyncBcvRate?: () => void;
  onAddAccount: () => void;
  onEditAccount: (acc: FinancialAccount) => void;
  onDeleteAccount: (accountId: string) => void;
  onToggleFavoriteAccount: (acc: FinancialAccount) => void;
  onPayCard?: (card: FinancialAccount) => void;
  onAddPayday: () => void;
  onEditPayday: (payday: PaydaySchedule) => void;
  onDeletePayday: (paydayId: string) => void;
}

const SORT_LABELS: Record<AccountSort, string> = {
  mayor_saldo: 'Mayor saldo',
  menor_saldo: 'Menor saldo',
  favoritas: 'Favoritas',
  nombre: 'Nombre A-Z',
};

const SORT_ORDER: AccountSort[] = ['mayor_saldo', 'menor_saldo', 'favoritas', 'nombre'];

export const AccountsScreenView: React.FC<AccountsScreenViewProps> = ({
  accounts,
  paydays,
  currency,
  exchangeRate,
  rateMode = 'bcv',
  rateSyncing = false,
  masked,
  onBackHome,
  onToggleMask,
  onChangeCurrency,
  onChangeExchangeRate,
  onSyncBcvRate,
  onAddAccount,
  onEditAccount,
  onDeleteAccount,
  onToggleFavoriteAccount,
  onPayCard,
  onAddPayday,
  onEditPayday,
  onDeletePayday,
}) => {
  const [filter, setFilter] = useState<AccountFilter>('todas');
  const [sortBy, setSortBy] = useState<AccountSort>('mayor_saldo');
  const [editingRate, setEditingRate] = useState(false);
  const [rateInput, setRateInput] = useState(() => String(exchangeRate));

  const resolveAccountColor = (acc: FinancialAccount): string => {
    const inst = getInstitutionById(inferInstitutionId(acc));
    return inst?.primaryColor || '#38BDF8';
  };

  const totals = useMemo(
    () => computeAccountTotalsSummary(accounts, exchangeRate, resolveAccountColor),
    [accounts, exchangeRate]
  );

  const filteredAndSortedAccounts = useMemo(() => {
    const filtered = accounts.filter((acc) => {
      if (filter === 'VES') return acc.currency === 'VES';
      if (filter === 'USD') return acc.currency === 'USD';
      if (filter === 'tarjetas') return acc.kind === 'tarjeta_credito';
      return true;
    });

    return filtered.slice().sort((a, b) => {
      if (sortBy === 'favoritas') {
        const favDiff = Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite));
        if (favDiff !== 0) return favDiff;
      }
      if (sortBy === 'nombre') {
        return a.name.localeCompare(b.name, 'es');
      }
      const aUsd = toUsdBalance(a.balance, a.currency, exchangeRate);
      const bUsd = toUsdBalance(b.balance, b.currency, exchangeRate);
      if (sortBy === 'menor_saldo') return aUsd - bUsd;
      return bUsd - aUsd;
    });
  }, [accounts, filter, sortBy, exchangeRate]);

  // SVG Donut Ring geometry
  const donutSegments = useMemo(() => {
    const radius = 64;
    const circumference = 2 * Math.PI * radius;
    const slices = totals.slices;
    const sumUsd = slices.reduce((s, item) => s + item.usdValue, 0);
    if (sumUsd <= 0) return [];

    let cumulative = 0;
    const gap = slices.length > 1 ? 6 : 0;
    return slices.map((slice) => {
      const fraction = slice.usdValue / sumUsd;
      const rawLength = fraction * circumference;
      const strokeLength = Math.max(8, rawLength - gap);
      const offset = -cumulative * circumference;
      cumulative += fraction;
      return {
        ...slice,
        radius,
        circumference,
        strokeLength,
        offset,
      };
    });
  }, [totals.slices]);

  const cycleSort = () => {
    const idx = SORT_ORDER.indexOf(sortBy);
    setSortBy(SORT_ORDER[(idx + 1) % SORT_ORDER.length]);
  };

  const handleSaveRate = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(rateInput.replace(',', '.'));
    if (Number.isFinite(parsed) && parsed > 0) {
      onChangeExchangeRate(parsed);
    } else {
      setRateInput(String(exchangeRate));
    }
    setEditingRate(false);
  };

  const primaryTotalFormatted = masked
    ? currency === 'VES'
      ? 'Bs ••••••'
      : '$ ••••'
    : currency === 'USD'
      ? formatMoney(totals.totalAvailableUsd, 'USD')
      : formatMoney(totals.totalAvailableVes, 'VES');

  const secondaryTotalFormatted = masked
    ? currency === 'USD'
      ? '≈ Bs ••••••'
      : '≈ $ ••••'
    : currency === 'USD'
      ? `≈ ${formatMoney(totals.totalAvailableVes, 'VES')}`
      : `≈ ${formatMoney(totals.totalAvailableUsd, 'USD')}`;

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      aria-label="Cuentas bancarias, billeteras y tarjetas de crédito"
      className="space-y-5"
    >
      {/* Top Bar inspired by screenshot (< Cuentas + Add CTA) */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Volver a Inicio"
            className="w-10 h-10 rounded-full bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center text-slate-200 transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white leading-tight">
              Cuentas
            </h1>
            <p className="text-xs text-slate-400">
              Bancos de Venezuela, Ubii, billeteras y tarjetas en Bs y $
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAddAccount}
          className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Agregar cuenta
        </button>
      </div>

      {/* Segmented Currency / Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filtrar cuentas por moneda o tipo"
        className="flex items-center gap-1 p-1 rounded-2xl bg-salda-surface border border-white/[0.08] w-full sm:w-fit overflow-x-auto"
      >
        {(
          [
            { id: 'todas', label: 'Todas' },
            { id: 'VES', label: 'Bs Bolívares' },
            { id: 'USD', label: '$ Dólares' },
            { id: 'tarjetas', label: 'Tarjetas' },
          ] as const
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] flex-1 sm:flex-none px-4 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#282C23] text-white border border-white/[0.08]'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Content Grid: Donut + Accounts List (Left/Main) and Paydays (Right/Bottom) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-4 min-w-0">
          {/* Donut + Balance Total Hero Card matching reference */}
          <div className="rounded-3xl bg-salda-surface-alt border border-white/[0.08] p-4 sm:p-6">
            <div className="flex flex-row items-center gap-4 sm:gap-7">
              {/* Donut Distribution Ring */}
              <div className="relative w-[132px] h-[132px] sm:w-[156px] sm:h-[156px] shrink-0">
                <svg
                  viewBox="0 0 160 160"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label="Distribución de saldo entre tus cuentas"
                >
                  <circle
                    cx="80"
                    cy="80"
                    r="64"
                    fill="none"
                    stroke="rgba(255,255,255,0.06)"
                    strokeWidth="22"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.accountId}
                      cx="80"
                      cy="80"
                      r={seg.radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="22"
                      strokeLinecap="butt"
                      strokeDasharray={`${seg.strokeLength} ${seg.circumference}`}
                      strokeDashoffset={seg.offset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <Wallet className="w-4 h-4 text-slate-400 mb-0.5" />
                  <span className="text-[11px] font-mono tabular-nums text-slate-300">
                    {accounts.length} {accounts.length === 1 ? 'cta' : 'ctas'}
                  </span>
                </div>
              </div>

              {/* Balance Summary & Currency Switcher */}
              <div className="flex-1 min-w-0 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-400">
                    <span>Balance total</span>
                    <button
                      type="button"
                      onClick={onToggleMask}
                      aria-label={masked ? 'Mostrar montos' : 'Ocultar montos'}
                      className="p-1.5 rounded-full hover:bg-white/[0.08] text-slate-400 hover:text-white transition-colors"
                    >
                      {masked ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <div
                    data-testid="accounts-total-balance"
                    className="font-display tabular-nums text-2xl sm:text-4xl font-bold text-white tracking-tight truncate"
                  >
                    {primaryTotalFormatted}
                  </div>
                  <div
                    data-testid="accounts-total-equivalent"
                    className="font-mono tabular-nums text-xs sm:text-sm text-slate-400 mt-0.5"
                  >
                    {secondaryTotalFormatted}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <div
                    role="group"
                    aria-label="Cambiar moneda principal"
                    className="inline-flex items-center gap-1 p-1 rounded-full bg-black/40 border border-white/[0.08]"
                  >
                    <button
                      type="button"
                      onClick={() => onChangeCurrency('USD')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                        currency === 'USD'
                          ? 'bg-white text-salda-accent-ink'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      $ USD
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeCurrency('VES')}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                        currency === 'VES'
                          ? 'bg-white text-salda-accent-ink'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Bs. VES
                    </button>
                  </div>

                  {editingRate ? (
                    <form onSubmit={handleSaveRate} className="inline-flex items-center gap-1">
                      <label htmlFor="accounts-rate-input" className="sr-only">
                        Tasa Bs por USD
                      </label>
                      <input
                        id="accounts-rate-input"
                        type="number"
                        step="0.01"
                        min="1"
                        value={rateInput}
                        onChange={(e) => setRateInput(e.target.value)}
                        className="w-20 px-2 py-1 rounded-lg bg-salda-bg border border-salda-accent/50 text-xs font-mono text-white outline-none"
                        autoFocus
                      />
                      <button
                        type="submit"
                        className="px-2 py-1 rounded-lg bg-salda-accent text-salda-accent-ink text-[11px] font-bold"
                      >
                        OK
                      </button>
                      {onSyncBcvRate && (
                        <button
                          type="button"
                          onClick={() => {
                            onSyncBcvRate();
                            setEditingRate(false);
                          }}
                          className="px-2 py-1 rounded-lg bg-white/[0.08] text-salda-accent-hover text-[11px] font-medium"
                        >
                          BCV
                        </button>
                      )}
                    </form>
                  ) : (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRateInput(String(exchangeRate));
                          setEditingRate(true);
                        }}
                        className="text-[11px] text-slate-400 hover:text-slate-200 underline decoration-white/20 underline-offset-2"
                      >
                        {rateMode === 'manual'
                          ? 'Manual'
                          : rateMode === 'paralelo'
                            ? 'Paralelo'
                            : rateMode === 'usdt'
                              ? 'USDT'
                              : 'BCV'}
                        : Bs{' '}
                        {exchangeRate.toLocaleString('es-VE', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </button>
                      {onSyncBcvRate && (
                        <button
                          type="button"
                          onClick={onSyncBcvRate}
                          disabled={rateSyncing}
                          aria-label="Sincronizar tasa BCV"
                          className="p-1 rounded-full text-slate-400 hover:text-salda-accent disabled:opacity-50"
                        >
                          <RefreshCw className={`w-3 h-3 ${rateSyncing ? 'animate-spin' : ''}`} />
                        </button>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Dual-currency bucket summary bar */}
            <div className="mt-4 pt-3.5 border-t border-white/[0.06] grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-[11px] text-slate-400">En Bolívares</div>
                <div className="font-mono tabular-nums font-semibold text-slate-100 mt-0.5 truncate">
                  {masked ? 'Bs ••••' : formatMoney(totals.totalVesBucketRaw, 'VES')}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">En Dólares</div>
                <div className="font-mono tabular-nums font-semibold text-slate-100 mt-0.5 truncate">
                  {masked ? '$ •••' : formatMoney(totals.totalUsdBucketRaw, 'USD')}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Deuda Tarjetas</div>
                <div className="font-mono tabular-nums font-semibold text-rose-300 mt-0.5 truncate">
                  {masked ? '$ •••' : formatMoney(totals.totalCardDebtUsd, 'USD')}
                </div>
              </div>
            </div>
          </div>

          {/* Count & Sort Toolbar matching screenshot */}
          <div className="flex items-center justify-between gap-3 px-1">
            <span data-testid="accounts-count-label" className="text-xs sm:text-sm text-slate-400 font-medium">
              {filteredAndSortedAccounts.length}{' '}
              {filteredAndSortedAccounts.length === 1 ? 'cuenta' : 'cuentas'}
            </span>

            <button
              type="button"
              onClick={cycleSort}
              aria-label={`Ordenar cuentas: ${SORT_LABELS[sortBy]}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-salda-accent" />
              <span>{SORT_LABELS[sortBy]}</span>
            </button>
          </div>

          {/* Accounts List Card */}
          <div className="rounded-3xl bg-salda-surface border border-white/[0.08] overflow-hidden">
            {filteredAndSortedAccounts.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm text-slate-300">
                  No hay cuentas en esta vista todavía.
                </p>
                <button
                  type="button"
                  onClick={onAddAccount}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-salda-accent text-salda-accent-ink text-xs font-bold"
                >
                  <Plus className="w-4 h-4" />
                  Agregar cuenta
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {filteredAndSortedAccounts.map((acc) => {
                  const isCard = acc.kind === 'tarjeta_credito';
                  const dual = formatAccountDualCurrency(acc.balance, acc.currency, exchangeRate, masked);
                  const util =
                    isCard && acc.creditLimit > 0
                      ? Math.min(100, Math.round((acc.balance / acc.creditLimit) * 100))
                      : 0;
                  const availableUsd = isCard
                    ? toUsdBalance(Math.max(0, acc.creditLimit - acc.balance), acc.currency, exchangeRate)
                    : 0;
                  const availableVes = fromUsdToCurrency(availableUsd, 'VES', exchangeRate);

                  return (
                    <div
                      key={acc.id}
                      data-testid={`account-row-${acc.id}`}
                      className="p-4 hover:bg-white/[0.02] transition-colors space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        {/* Left: Brand Emblem + Name + Dual Currency */}
                        <div className="flex items-center gap-3 min-w-0">
                          <BankBrandEmblem account={acc} size="md" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="text-sm sm:text-base font-semibold text-white leading-tight">
                                {acc.name}
                              </span>
                              {acc.tag && (
                                <span className="text-[11px] font-medium text-slate-400 bg-white/[0.05] px-2 py-0.5 rounded-md truncate shrink-0">
                                  {acc.tag}
                                </span>
                              )}
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-mono tabular-nums">
                              <span
                                className={
                                  isCard
                                    ? 'text-rose-300 font-semibold'
                                    : 'text-slate-200 font-semibold'
                                }
                              >
                                {dual.primary}
                              </span>
                              <span className="text-slate-500">≈</span>
                              <span className="text-slate-400">{dual.secondary}</span>
                            </div>

                            <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>{getAccountKindLabel(acc.kind)}</span>
                              {isCard && acc.last4 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">•••• {acc.last4}</span>
                                </>
                              )}
                              {isCard && acc.cutoffDay > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Corte {acc.cutoffDay}</span>
                                </>
                              )}
                              {isCard && acc.dueDay > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Pago {acc.dueDay}</span>
                                </>
                              )}
                              {isCard && typeof acc.minPayment === 'number' && acc.minPayment > 0 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    Mín: {masked ? '••••' : formatMoney(acc.minPayment, acc.currency)}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Right: Star Favorite + Edit + Delete */}
                        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onToggleFavoriteAccount(acc)}
                            aria-label={
                              acc.isFavorite
                                ? `Quitar ${acc.name} de favoritas`
                                : `Marcar ${acc.name} como favorita`
                            }
                            aria-pressed={Boolean(acc.isFavorite)}
                            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-lg flex items-center justify-center transition-colors ${
                              acc.isFavorite
                                ? 'text-amber-400 hover:bg-amber-400/10'
                                : 'text-slate-500 hover:text-slate-200 hover:bg-white/[0.06]'
                            }`}
                          >
                            <Star
                              className="w-4 h-4"
                              fill={acc.isFavorite ? 'currentColor' : 'none'}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => onEditAccount(acc)}
                            aria-label={`Editar cuenta ${acc.name}`}
                            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDeleteAccount(acc.id)}
                            aria-label={`Eliminar cuenta ${acc.name}`}
                            className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {isCard && (acc.creditLimit > 0 || onPayCard) && (
                        <div className="pl-0 sm:pl-14 space-y-2 pt-1">
                          {acc.creditLimit > 0 && (
                            <div className="space-y-1">
                              <div className="h-1.5 w-full bg-black/50 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all ${
                                    util >= 75
                                      ? 'bg-rose-500'
                                      : util >= 45
                                        ? 'bg-amber-500'
                                        : 'bg-salda-accent'
                                  }`}
                                  style={{ width: `${util}%` }}
                                />
                              </div>
                              <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-400 font-mono tabular-nums">
                                <span>Uso: {util}%</span>
                                <span>
                                  Disp: {masked ? '$ •••' : `${formatMoney(availableUsd, 'USD')} ≈ ${formatMoney(availableVes, 'VES')}`}
                                </span>
                              </div>
                            </div>
                          )}
                          {onPayCard && (
                            <div className="flex items-center justify-start sm:justify-end">
                              <button
                                type="button"
                                data-testid={`pay-card-btn-${acc.id}`}
                                onClick={() => onPayCard(acc)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-salda-accent/15 hover:bg-salda-accent text-salda-accent-hover hover:text-salda-accent-ink border border-salda-accent/35 text-[11px] font-bold transition-colors"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                Pagar tarjeta
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Paydays & Income Schedule */}
        <div className="lg:col-span-5 space-y-4 min-w-0">
          <div className="rounded-3xl bg-salda-surface border border-white/[0.08] p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-semibold text-white">
                  Días de Cobro e Ingresos
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Sincroniza quincenas y cobros para cubrir cuotas sin retrasos.
                </p>
              </div>
              <button
                type="button"
                onClick={onAddPayday}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-salda-surface-hover hover:bg-[#2A2F24] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-salda-accent" />
                Agregar cobro
              </button>
            </div>

            {paydays.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 border-t border-white/[0.06]">
                Configura tus días de cobro (ej. 15 y 30) para planificar tus pagos.
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {paydays.map((p) => {
                  const targetAcc = accounts.find((a) => a.id === p.accountId);
                  const dayText =
                    p.frequency === 'quincenal'
                      ? `Días ${p.dayOne} y ${p.dayTwo}`
                      : p.frequency === 'mensual'
                        ? `Día ${p.dayOne} de cada mes`
                        : `Cada semana (día ${p.dayOne})`;
                  const vesEquiv = fromUsdToCurrency(p.amount, 'VES', exchangeRate);

                  return (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {targetAcc ? (
                          <BankBrandEmblem account={targetAcc} size="sm" />
                        ) : (
                          <span className="w-9 h-9 rounded-xl bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center shrink-0">
                            <Calendar className="w-4 h-4 text-salda-accent" />
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-100 truncate">
                            {p.label}
                          </div>
                          <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5">
                            <span>{getFrequencyLabel(p.frequency)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{dayText}</span>
                            {targetAcc && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="truncate">{targetAcc.name}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="text-right mr-1">
                          <div className="font-mono tabular-nums text-sm font-semibold text-salda-accent">
                            {masked ? '+$ •••' : `+${formatMoney(p.amount, 'USD')}`}
                          </div>
                          <div className="font-mono tabular-nums text-[11px] text-slate-400">
                            {masked ? 'Bs •••' : `≈ ${formatMoney(vesEquiv, 'VES')}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onEditPayday(p)}
                          aria-label={`Editar cobro ${p.label}`}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePayday(p.id)}
                          aria-label={`Eliminar cobro ${p.label}`}
                          className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  );
};
