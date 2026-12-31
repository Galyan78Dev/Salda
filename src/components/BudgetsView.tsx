import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CreditCard,
  HelpCircle,
  Pencil,
  PieChart,
  Plus,
  ShoppingBag,
  Sparkles,
  Trash2,
  Utensils,
  Car,
  Zap,
  HeartPulse,
  X,
} from 'lucide-react';
import type {
  ExchangeRates,
  FinancialAccount,
  MonthlyBudget,
  MonthlyBudgetCategory,
  MovementRecord,
  PaymentRecord,
  RecurringExpense,
} from '../types/finance';
import {
  BUDGET_CATEGORY_PRESETS,
  computeMonthlyBudgetSummary,
  findPreviousMonthBudget,
  formatMonthKey,
} from '../utils/budgetGoalsEngine';
import { parseLocalDate, toUsdWithRates } from '../utils/debtEngine';
import {
  computeRecurringPendingByCategory,
  generateRecurringForMonth,
} from '../utils/recurringEngine';
import { formatDisplayMoney, formatMoney, formatShortDate } from '../utils/formatters';

interface BudgetsViewProps {
  budgets: MonthlyBudget[];
  movements: MovementRecord[];
  payments: PaymentRecord[];
  recurrings?: RecurringExpense[];
  accounts: FinancialAccount[];
  todayStr: string;
  currency: 'USD' | 'VES';
  exchangeRate: number;
  exchangeRates?: Partial<ExchangeRates>;
  masked: boolean;
  onBackHome: () => void;
  onSaveBudget: (monthKey: string, categories: MonthlyBudgetCategory[]) => void;
  onCopyPreviousBudget: (targetMonthKey: string, sourceBudget: MonthlyBudget) => void;
  onDeleteBudget: (budgetId: string) => void;
  onQuickExpense: (prefillCategory?: string) => void;
}

const SPANISH_MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function CategoryIcon({ icon, className }: { icon?: string; className?: string }) {
  switch (icon) {
    case 'utensils':
      return <Utensils className={className} />;
    case 'car':
      return <Car className={className} />;
    case 'bolt':
      return <Zap className={className} />;
    case 'heart':
      return <HeartPulse className={className} />;
    case 'card':
      return <CreditCard className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    default:
      return <ShoppingBag className={className} />;
  }
}

export const BudgetsView: React.FC<BudgetsViewProps> = ({
  budgets,
  movements,
  payments,
  recurrings = [],
  accounts,
  todayStr,
  currency,
  exchangeRate,
  exchangeRates,
  masked,
  onBackHome,
  onSaveBudget,
  onCopyPreviousBudget,
  onDeleteBudget,
  onQuickExpense,
}) => {
  const initialDate = useMemo(() => parseLocalDate(todayStr), [todayStr]);
  const [viewYear, setViewYear] = useState(() => initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => initialDate.getMonth());
  const [showHelp, setShowHelp] = useState(false);
  const [expandedCatId, setExpandedCatId] = useState<string | null>(null);

  // Planner / Category Editor Modal State
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [draftCategories, setDraftCategories] = useState<MonthlyBudgetCategory[]>([]);
  const [customName, setCustomName] = useState('');
  const [customLimit, setCustomLimit] = useState('');
  const [customCurr, setCustomCurr] = useState<'USD' | 'VES'>('USD');
  const [customIncludeDebt, setCustomIncludeDebt] = useState(false);
  const [plannerError, setPlannerError] = useState<string | null>(null);

  const monthKey = useMemo(() => formatMonthKey(viewYear, viewMonth), [viewYear, viewMonth]);
  const currentYear = initialDate.getFullYear();
  const monthTitle =
    viewYear === currentYear
      ? SPANISH_MONTHS[viewMonth] ?? 'Mes'
      : `${SPANISH_MONTHS[viewMonth] ?? 'Mes'} ${viewYear}`;

  const activeBudget = useMemo(
    () => budgets.find((b) => b.monthKey === monthKey) ?? null,
    [budgets, monthKey]
  );

  const previousBudget = useMemo(
    () => findPreviousMonthBudget(budgets, monthKey),
    [budgets, monthKey]
  );

  const summary = useMemo(
    () =>
      computeMonthlyBudgetSummary({
        budget: activeBudget,
        movements,
        payments,
        monthKey,
        exchangeRate,
        rates: exchangeRates,
      }),
    [activeBudget, movements, payments, monthKey, exchangeRate, exchangeRates]
  );

  const pendingRecurringByCategory = useMemo(() => {
    if (!recurrings.length) return {};
    const occs = generateRecurringForMonth(
      recurrings,
      viewYear,
      viewMonth,
      todayStr,
      exchangeRate,
      exchangeRates
    );
    return computeRecurringPendingByCategory(occs);
  }, [recurrings, viewYear, viewMonth, todayStr, exchangeRate, exchangeRates]);

  const fmt = (usd: number, showPlus = false) =>
    formatDisplayMoney(usd, {
      currency,
      exchangeRate,
      rates: exchangeRates,
      masked,
      showPlusSign: showPlus,
    });

  const navigateMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1, 12, 0, 0, 0);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
    setExpandedCatId(null);
  };

  const openPlanner = (prefillCategoryName?: string) => {
    setPlannerError(null);
    setCustomName(prefillCategoryName || '');
    setCustomLimit(prefillCategoryName ? '50' : '');
    setCustomCurr('USD');
    setCustomIncludeDebt(false);

    if (activeBudget && activeBudget.categories.length > 0) {
      setDraftCategories(activeBudget.categories.map((c) => ({ ...c })));
    } else {
      // Seed friendly starter selections from presets
      setDraftCategories(
        BUDGET_CATEGORY_PRESETS.slice(0, 4).map((p, idx) => ({
          id: `draft-${idx}-${p.categoryKey}`,
          name: p.name,
          categoryKey: p.categoryKey,
          limitAmount: p.suggestedUsd,
          currency: 'USD',
          color: p.color,
          icon: p.icon,
          includeDebtPayments: p.includeDebtPayments,
        }))
      );
    }
    setPlannerOpen(true);
  };

  const handleTogglePreset = (preset: (typeof BUDGET_CATEGORY_PRESETS)[number]) => {
    const exists = draftCategories.some(
      (c) => c.categoryKey.toLowerCase() === preset.categoryKey.toLowerCase()
    );
    if (exists) {
      setDraftCategories((prev) =>
        prev.filter((c) => c.categoryKey.toLowerCase() !== preset.categoryKey.toLowerCase())
      );
    } else {
      setDraftCategories((prev) => [
        ...prev,
        {
          id: `draft-${Date.now()}-${preset.categoryKey}`,
          name: preset.name,
          categoryKey: preset.categoryKey,
          limitAmount: preset.suggestedUsd,
          currency: 'USD',
          color: preset.color,
          icon: preset.icon,
          includeDebtPayments: preset.includeDebtPayments,
        },
      ]);
    }
  };

  const handleAddCustomCategory = () => {
    const cleanName = customName.trim();
    const numericLimit = Number(customLimit);
    if (!cleanName) {
      setPlannerError('Escribe un nombre para la categoría.');
      return;
    }
    if (!Number.isFinite(numericLimit) || numericLimit <= 0) {
      setPlannerError('Ingresa un tope mensual mayor a cero.');
      return;
    }
    setDraftCategories((prev) => [
      ...prev,
      {
        id: `draft-${Date.now()}-${prev.length}`,
        name: cleanName.slice(0, 50),
        categoryKey: cleanName.split(' ')[0].slice(0, 40),
        limitAmount: numericLimit,
        currency: customCurr,
        color: '#38BDF8',
        icon: customIncludeDebt ? 'card' : 'bag',
        includeDebtPayments: customIncludeDebt,
      },
    ]);
    setCustomName('');
    setCustomLimit('');
    setCustomIncludeDebt(false);
    setPlannerError(null);
  };

  const handleCommitPlanner = (e: React.FormEvent) => {
    e.preventDefault();
    const valid = draftCategories.filter(
      (c) => c.name.trim().length > 0 && Number.isFinite(c.limitAmount) && c.limitAmount > 0
    );
    if (valid.length === 0) {
      setPlannerError('Agrega al menos una categoría con monto mayor a cero.');
      return;
    }
    onSaveBudget(monthKey, valid);
    setPlannerOpen(false);
  };

  const hasBudgetCategories = Boolean(activeBudget && activeBudget.categories.length > 0);

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      aria-label="Presupuestos del mes"
      className="space-y-5 max-w-4xl mx-auto"
    >
      {/* Top Action Bar matching Rial screenshot */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          aria-label="Volver a Inicio"
          className="w-10 h-10 rounded-full bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center text-slate-200 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setShowHelp((prev) => !prev)}
          aria-label="Ayuda sobre presupuestos"
          aria-expanded={showHelp}
          className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
            showHelp
              ? 'bg-salda-surface-selected border-salda-accent text-salda-accent'
              : 'bg-salda-surface hover:bg-salda-surface-hover border-white/[0.08] text-slate-200'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
        </button>
      </div>

      {showHelp && (
        <div
          role="note"
          className="rounded-2xl bg-[#161913] border border-salda-accent/30 p-4 text-xs text-slate-300 leading-relaxed flex items-start justify-between gap-3"
        >
          <div>
            <span className="font-semibold text-salda-accent-hover">¿Cómo funciona Presupuestos?</span>{' '}
            Define topes mensuales por categoría en $ USD o Bs. Cada gasto que registres con tu tarjeta en punto de venta (POS), pago móvil o efectivo se descuenta automáticamente de la categoría correspondiente del mes.
          </div>
          <button
            type="button"
            onClick={() => setShowHelp(false)}
            className="text-slate-400 hover:text-white shrink-0"
            aria-label="Cerrar ayuda"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Month Pill Selector matching Rial screenshot */}
      <div className="rounded-full bg-salda-surface border border-white/[0.08] p-1.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateMonth(-1)}
          aria-label="Mes anterior en presupuestos"
          className="w-10 h-10 rounded-full bg-salda-surface-hover hover:bg-salda-surface-strong border border-white/[0.06] flex items-center justify-center text-slate-200 transition-colors shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div
          data-testid="budgets-month-label"
          className="font-display text-sm sm:text-base font-semibold text-white tracking-tight"
        >
          {monthTitle}
        </div>

        <button
          type="button"
          onClick={() => navigateMonth(1)}
          aria-label="Mes siguiente en presupuestos"
          className="w-10 h-10 rounded-full bg-salda-surface-hover hover:bg-salda-surface-strong border border-white/[0.06] flex items-center justify-center text-slate-200 transition-colors shrink-0"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Large Heading matching Rial screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Presupuestos
        </h1>
        {hasBudgetCategories && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onQuickExpense()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-200 transition-colors whitespace-nowrap"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Registrar gasto / POS
            </button>
            <button
              type="button"
              onClick={() => openPlanner()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Editar plan
            </button>
          </div>
        )}
      </div>

      {!hasBudgetCategories ? (
        <div className="space-y-4">
          {/* Exact Empty State Card matching Screenshot 2 */}
          <div
            data-testid="budgets-empty-card"
            className="rounded-3xl bg-salda-surface border border-white/[0.08] px-6 py-10 sm:py-12 text-center space-y-5"
          >
            <div className="w-12 h-12 rounded-full bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center mx-auto text-slate-300">
              <PieChart className="w-5 h-5" />
            </div>

            <div className="space-y-2 max-w-md mx-auto">
              <h2 className="text-lg sm:text-xl font-bold text-white">Sin presupuesto</h2>
              <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
                Aún no has creado un presupuesto para este mes. Crea uno para organizar tus egresos.
              </p>
            </div>

            <div className="flex flex-col items-center gap-3.5 pt-1">
              <button
                type="button"
                data-testid="budgets-start-planning-btn"
                onClick={() => openPlanner()}
                className="px-7 py-3 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-sm font-bold transition-colors shadow-lg shadow-salda-accent/10"
              >
                Comenzar a planificar
              </button>

              <button
                type="button"
                data-testid="budgets-copy-prev-btn"
                onClick={() => {
                  if (previousBudget) {
                    onCopyPreviousBudget(monthKey, previousBudget);
                  } else {
                    openPlanner();
                  }
                }}
                className="text-xs sm:text-sm font-medium text-white hover:text-salda-accent underline underline-offset-4 transition-colors"
              >
                Copiar del mes anterior
              </button>
            </div>
          </div>

          {summary.unbudgetedMovements.length > 0 && (
            <div className="rounded-2xl bg-salda-surface border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                Ya registraste{' '}
                <span className="font-mono font-semibold text-rose-300">
                  {fmt(summary.unbudgetedSpentUsd)}
                </span>{' '}
                en egresos de {monthTitle} ({summary.unbudgetedMovements.length} movimientos).
              </div>
              <button
                type="button"
                onClick={() => openPlanner()}
                className="text-xs font-semibold text-salda-accent hover:underline"
              >
                Asignar topes ahora
              </button>
            </div>
          )}
        </div>
      ) : (
        <div data-testid="budgets-active-view" className="space-y-4">
          {/* Overall Monthly Summary Card */}
          <div className="rounded-3xl bg-salda-surface border border-white/[0.08] p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs text-slate-400">Disponible del presupuesto ({monthTitle})</div>
                <div
                  className={`font-mono tabular-nums text-2xl sm:text-3xl font-bold mt-1 ${
                    summary.totalRemainingUsd < 0 ? 'text-rose-400' : 'text-white'
                  }`}
                >
                  {fmt(summary.totalRemainingUsd)}
                </div>
              </div>

              <div className="flex items-center gap-5 text-xs font-mono tabular-nums">
                <div>
                  <div className="text-slate-400 font-sans">Gastado</div>
                  <div className="text-rose-300 font-semibold text-sm mt-0.5">
                    {fmt(summary.totalSpentUsd)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 font-sans">Límite total</div>
                  <div className="text-slate-200 font-semibold text-sm mt-0.5">
                    {fmt(summary.totalLimitUsd)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 font-sans">Uso</div>
                  <div
                    className={`font-semibold text-sm mt-0.5 ${
                      summary.overallPercent >= 100
                        ? 'text-rose-400'
                        : summary.overallPercent >= 80
                          ? 'text-amber-300'
                          : 'text-salda-accent'
                    }`}
                  >
                    {summary.overallPercent}%
                  </div>
                </div>
              </div>
            </div>

            <div className="h-2.5 w-full rounded-full bg-salda-bg overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  summary.overallPercent >= 100
                    ? 'bg-rose-500'
                    : summary.overallPercent >= 80
                      ? 'bg-amber-400'
                      : 'bg-salda-accent'
                }`}
                style={{ width: `${Math.min(100, summary.overallPercent)}%` }}
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
              <span>{summary.categories.length} categorías activas</span>
              {activeBudget && (
                <button
                  type="button"
                  onClick={() => onDeleteBudget(activeBudget.id)}
                  className="text-slate-500 hover:text-rose-400 transition-colors"
                >
                  Reiniciar presupuesto de {monthTitle}
                </button>
              )}
            </div>
          </div>

          {/* Categories List */}
          <div className="space-y-3">
            {summary.categories.map((row) => {
              const isExpanded = expandedCatId === row.category.id;
              const barColor =
                row.status === 'excedido'
                  ? 'bg-rose-500'
                  : row.status === 'alerta'
                    ? 'bg-amber-400'
                    : 'bg-salda-accent';

              return (
                <div
                  key={row.category.id}
                  data-testid={`budget-cat-${row.category.categoryKey}`}
                  className="rounded-2xl bg-salda-surface border border-white/[0.08] overflow-hidden"
                >
                  <div className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2 sm:gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedCatId((curr) =>
                            curr === row.category.id ? null : row.category.id
                          )
                        }
                        className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left flex-1"
                      >
                        <span
                          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/[0.08]"
                          style={{
                            backgroundColor: `${row.category.color || '#38BDF8'}20`,
                            color: row.category.color || '#38BDF8',
                          }}
                        >
                          <CategoryIcon icon={row.category.icon} className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span className="text-[13px] sm:text-sm font-semibold text-white leading-snug">
                              {row.category.name}
                            </span>
                            {row.status === 'excedido' && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-[10px] font-semibold text-rose-300">
                                <AlertTriangle className="w-3 h-3" />
                                Excedido
                              </span>
                            )}
                            {row.status === 'alerta' && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-[10px] font-semibold text-amber-300">
                                {row.percentUsed}%
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] sm:text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span>{row.movementCount} {row.movementCount === 1 ? 'egreso' : 'egresos'}</span>
                            {row.category.includeDebtPayments && (
                              <span className="text-[10px] text-salda-accent-hover">· Incluye cuotas</span>
                            )}
                            {(() => {
                              const normKey = row.category.categoryKey
                                .trim()
                                .toLowerCase()
                                .normalize('NFD')
                                .replace(/[\u0300-\u036f]/g, '');
                              const pendingFixed = pendingRecurringByCategory[normKey] ?? 0;
                              return pendingFixed > 0 ? (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-[10px] font-mono text-amber-200">
                                  +{fmt(pendingFixed)} fijo pend.
                                </span>
                              ) : null;
                            })()}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1 sm:gap-2 shrink-0">
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-xs sm:text-sm font-bold text-white">
                            {fmt(row.spentUsd)}{' '}
                            <span className="text-[11px] sm:text-xs font-normal text-slate-400">
                              / {fmt(row.limitUsd)}
                            </span>
                          </div>
                          <div
                            className={`text-[10px] sm:text-[11px] ${
                              row.remainingUsd < 0 ? 'text-rose-400' : 'text-emerald-400/90'
                            }`}
                          >
                            {row.remainingUsd < 0
                              ? `Exceso ${fmt(Math.abs(row.remainingUsd))}`
                              : `Quedan ${fmt(row.remainingUsd)}`}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onQuickExpense(row.category.categoryKey)}
                          aria-label={`Registrar gasto en ${row.category.name}`}
                          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-[#1F231B] hover:bg-salda-accent-deep text-slate-300 hover:text-salda-accent border border-white/[0.08] flex items-center justify-center transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCatId((curr) =>
                              curr === row.category.id ? null : row.category.id
                            )
                          }
                          aria-label={`Ver detalle de ${row.category.name}`}
                          className="w-8 h-8 rounded-full text-slate-400 hover:text-white flex items-center justify-center"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="h-2 w-full rounded-full bg-salda-bg overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{ width: `${Math.min(100, row.percentUsed)}%` }}
                      />
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-white/[0.06] bg-salda-surface-alt px-4 py-3 space-y-2">
                      {row.matchingMovements.length === 0 && row.matchingPayments.length === 0 ? (
                        <div className="text-xs text-slate-400 flex items-center justify-between gap-2">
                          <span>Sin gastos registrados aún en esta categoría.</span>
                          <button
                            type="button"
                            onClick={() => onQuickExpense(row.category.categoryKey)}
                            className="text-salda-accent font-semibold hover:underline"
                          >
                            + Agregar gasto / POS
                          </button>
                        </div>
                      ) : (
                        <div className="divide-y divide-white/[0.05]">
                          {row.matchingMovements.map((m) => {
                            const accName =
                              accounts.find((a) => a.id === m.accountId)?.name || 'Cuenta';
                            const usd = toUsdWithRates(m.amount, m.currency, exchangeRate, exchangeRates);
                            return (
                              <div
                                key={m.id}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-100 flex items-center gap-1.5">
                                    <span className="truncate">{m.title}</span>
                                    {m.paymentMethod === 'pos_tarjeta' && (
                                      <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-mono">
                                        POS
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {formatShortDate(m.date)} · {accName}
                                  </div>
                                </div>
                                <div className="font-mono tabular-nums font-semibold text-rose-300 shrink-0">
                                  -{fmt(usd)}
                                </div>
                              </div>
                            );
                          })}
                          {row.matchingPayments.map((p) => {
                            const pCurr = p.currency === 'VES' ? 'VES' : 'USD';
                            const usd = toUsdWithRates(p.amount, pCurr, exchangeRate, exchangeRates);
                            return (
                              <div
                                key={p.id}
                                className="py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-100 truncate">
                                    {p.debtTitle} (Cuota #{p.installmentNumber})
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {formatShortDate(p.paidDate)} · Cuota pagada
                                  </div>
                                </div>
                                <div className="font-mono tabular-nums font-semibold text-salda-accent shrink-0">
                                  -{fmt(usd)}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {summary.unbudgetedMovements.length > 0 && (
            <div className="rounded-2xl bg-salda-surface border border-amber-500/20 p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-300">
                  Gastos fuera de presupuesto ({summary.unbudgetedMovements.length}) ·{' '}
                  {fmt(summary.unbudgetedSpentUsd)}
                </span>
                <button
                  type="button"
                  onClick={() => openPlanner(summary.unbudgetedMovements[0]?.category)}
                  className="text-xs font-semibold text-salda-accent hover:underline"
                >
                  + Crear categoría
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {summary.unbudgetedMovements.slice(0, 4).map((m) => (
                  <span
                    key={m.id}
                    className="text-[11px] px-2.5 py-1 rounded-full bg-salda-bg border border-white/[0.08] text-slate-300"
                  >
                    {m.title} ({m.category}) · {formatMoney(m.amount, m.currency)}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Budget Planner / Editor Modal */}
      {plannerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="budget-planner-title"
        >
          <div className="w-full max-w-lg bg-salda-surface border border-white/[0.1] rounded-3xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="budget-planner-title" className="text-lg font-bold text-white">
                  Planificar presupuesto · {monthTitle}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Activa categorías recomendadas o crea las tuyas propias en $ o Bs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlannerOpen(false)}
                aria-label="Cerrar planificador"
                className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCommitPlanner} className="space-y-4">
              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-300">
                  Categorías sugeridas (toca para activar o quitar)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {BUDGET_CATEGORY_PRESETS.map((preset) => {
                    const active = draftCategories.some(
                      (c) => c.categoryKey.toLowerCase() === preset.categoryKey.toLowerCase()
                    );
                    return (
                      <button
                        key={preset.categoryKey}
                        type="button"
                        onClick={() => handleTogglePreset(preset)}
                        className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                          active
                            ? 'bg-salda-surface-selected border-salda-accent text-salda-accent-hover'
                            : 'bg-salda-bg border-white/[0.08] text-slate-400 hover:text-white'
                        }`}
                      >
                        {preset.categoryKey}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Draft Categories Editable List */}
              <div className="space-y-2">
                <span className="text-xs font-medium text-slate-300">
                  Límites por categoría ({draftCategories.length})
                </span>
                <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                  {draftCategories.map((cat) => (
                    <div
                      key={cat.id}
                      className="rounded-xl bg-salda-bg border border-white/[0.08] p-2.5 flex items-center gap-2"
                    >
                      <input
                        type="text"
                        value={cat.name}
                        onChange={(e) =>
                          setDraftCategories((prev) =>
                            prev.map((item) =>
                              item.id === cat.id ? { ...item, name: e.target.value } : item
                            )
                          )
                        }
                        aria-label={`Nombre de categoría ${cat.name}`}
                        className="flex-1 min-w-0 bg-transparent text-xs font-medium text-white outline-none"
                      />
                      <select
                        value={cat.currency}
                        onChange={(e) =>
                          setDraftCategories((prev) =>
                            prev.map((item) =>
                              item.id === cat.id
                                ? { ...item, currency: e.target.value === 'VES' ? 'VES' : 'USD' }
                                : item
                            )
                          )
                        }
                        aria-label={`Moneda de ${cat.name}`}
                        className="bg-salda-surface border border-white/[0.08] rounded-lg px-2 py-1 text-[11px] font-mono text-slate-200 outline-none"
                      >
                        <option value="USD">$</option>
                        <option value="VES">Bs</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min="1"
                        value={cat.limitAmount}
                        onChange={(e) =>
                          setDraftCategories((prev) =>
                            prev.map((item) =>
                              item.id === cat.id
                                ? { ...item, limitAmount: Number(e.target.value) || 0 }
                                : item
                            )
                          )
                        }
                        aria-label={`Tope mensual para ${cat.name}`}
                        className="w-24 bg-salda-surface border border-white/[0.08] focus:border-salda-accent rounded-lg px-2 py-1 text-xs font-mono text-right text-white outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraftCategories((prev) => prev.filter((item) => item.id !== cat.id))
                        }
                        aria-label={`Quitar ${cat.name}`}
                        className="p-1.5 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Add Custom Category Row */}
              <div className="rounded-2xl bg-[#10120E] border border-white/[0.08] p-3 space-y-2.5">
                <div className="text-xs font-medium text-slate-300">Agregar categoría personalizada</div>
                <div className="grid grid-cols-12 gap-2">
                  <input
                    type="text"
                    placeholder="Ej: Mascotas, Café..."
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="col-span-6 bg-salda-bg border border-white/[0.1] rounded-xl px-2.5 py-1.5 text-xs text-white outline-none"
                  />
                  <select
                    value={customCurr}
                    onChange={(e) => setCustomCurr(e.target.value === 'VES' ? 'VES' : 'USD')}
                    className="col-span-2 bg-salda-bg border border-white/[0.1] rounded-xl px-1.5 py-1.5 text-xs text-slate-200 outline-none"
                  >
                    <option value="USD">$</option>
                    <option value="VES">Bs</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Tope"
                    value={customLimit}
                    onChange={(e) => setCustomLimit(e.target.value)}
                    className="col-span-4 bg-salda-bg border border-white/[0.1] rounded-xl px-2.5 py-1.5 text-xs font-mono text-white outline-none"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={customIncludeDebt}
                      onChange={(e) => setCustomIncludeDebt(e.target.checked)}
                      className="accent-salda-accent"
                    />
                    Incluir pagos de cuotas del mes
                  </label>
                  <button
                    type="button"
                    onClick={handleAddCustomCategory}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-salda-surface-hover hover:bg-salda-accent-deep text-salda-accent text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Añadir
                  </button>
                </div>
              </div>

              {plannerError && (
                <p role="alert" className="text-xs text-rose-400 font-medium">
                  {plannerError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPlannerOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
                >
                  Guardar presupuesto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.section>
  );
};
