import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Check, CheckCircle2, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import type {
  CustomFinancingApp,
  DebtItem,
  FinancialAccount,
  PaydaySchedule,
  PaymentRecord,
} from '../types/finance';
import {
  generatePendingInstallments,
  getDebtCurrency,
  getDebtDisplayMeta,
  getDueAlertInfo,
  toUsdBalance,
} from '../utils/debtEngine';
import {
  buildDebtWidgetTabs,
  computeDueSoonDebts,
  formatInstallmentProgressRatio,
  getDebtCoverageSummaryText,
  getDebtMethodKey,
  getDebtMethodLabel,
  groupSettledDebtsByDateAndMethod,
  type DebtTabId,
} from '../utils/debtsFilter';
import {
  formatMoney,
  formatMonthYear,
  formatShortDate,
  getFrequencyLabel,
} from '../utils/formatters';
import { ProviderBrandEmblem } from './ProviderBrandEmblem';

interface DebtsOverviewWidgetProps {
  debts: DebtItem[];
  accounts?: FinancialAccount[];
  paydays?: PaydaySchedule[];
  payments?: PaymentRecord[];
  customApps?: CustomFinancingApp[];
  exchangeRate?: number;
  alertDaysBefore: number;
  todayStr: string;
  onAddDebt: () => void;
  onEditDebt: (debt: DebtItem) => void;
  onDeleteDebt: (debtId: string) => void;
  onPayInstallment: (debtId: string, amount: number) => void;
}

export const DebtsOverviewWidget: React.FC<DebtsOverviewWidgetProps> = ({
  debts,
  accounts = [],
  paydays = [],
  payments = [],
  customApps = [],
  exchangeRate = 52,
  alertDaysBefore,
  todayStr,
  onAddDebt,
  onEditDebt,
  onDeleteDebt,
  onPayInstallment,
}) => {
  const [filter, setFilter] = useState<DebtTabId>('activas');
  const [expandedDebtId, setExpandedDebtId] = useState<string | null>(null);

  const dueSoonData = useMemo(
    () =>
      computeDueSoonDebts({
        debts,
        paydays,
        accounts,
        todayStr,
        alertDaysBefore,
        exchangeRate,
      }),
    [debts, paydays, accounts, todayStr, alertDaysBefore, exchangeRate]
  );

  const filterTabs = useMemo(
    () =>
      buildDebtWidgetTabs({
        debts,
        customApps,
        dueSoonCount: dueSoonData.debts.length,
      }),
    [debts, customApps, dueSoonData.debts.length]
  );

  // If the selected dynamic method tab disappears (e.g. debt deleted/settled), fall back cleanly to 'activas'
  useEffect(() => {
    if (!filterTabs.some((t) => t.id === filter)) {
      setFilter('activas');
    }
  }, [filterTabs, filter]);

  const settledGroups = useMemo(
    () => groupSettledDebtsByDateAndMethod(debts, payments, customApps),
    [debts, payments, customApps]
  );

  const filteredActiveDebts = useMemo(() => {
    if (filter === 'saldadas') return [];
    if (filter === 'por_vencer') return dueSoonData.debts;
    const active = debts
      .filter((d) => d.status === 'activa')
      .slice()
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
    if (filter === 'activas') return active;
    return active.filter((d) => getDebtMethodKey(d) === filter);
  }, [debts, filter, dueSoonData.debts]);

  const toggleExpand = (debtId: string) => {
    setExpandedDebtId((curr) => (curr === debtId ? null : debtId));
  };

  const renderDebtRow = (debt: DebtItem, options?: { settledDate?: string }) => {
    const isSettled = debt.status === 'saldada';
    const isExpanded = expandedDebtId === debt.id;
    const debtCurrency = getDebtCurrency(debt);
    const linkedAcc = accounts.find((a) => a.id === debt.linkedAccountId);
    const displayMeta = getDebtDisplayMeta(debt, customApps);
    const alert = getDueAlertInfo(debt.nextDueDate, todayStr, alertDaysBefore);
    const coverageText = getDebtCoverageSummaryText(
      dueSoonData.coverageByDebtId[debt.id],
      formatShortDate
    );

    const pendingSchedule = isSettled
      ? []
      : generatePendingInstallments(
          [debt],
          todayStr,
          alertDaysBefore,
          accounts,
          exchangeRate
        );
    const nextScheduledAmount =
      pendingSchedule[0]?.nativeAmount ??
      Math.min(debt.remainingAmount, debt.installmentAmount);

    const financedAmount = Math.max(0.01, debt.totalAmount - debt.initialPaid);
    const paidPrincipal = Math.max(0, financedAmount - debt.remainingAmount);
    const progressPct = isSettled
      ? 100
      : Math.min(100, Math.round((paidPrincipal / financedAmount) * 100));

    const cycleCutoff =
      debt.cutoffDay || (debt.provider === 'tarjeta_credito' ? linkedAcc?.cutoffDay : 0) || 0;
    const cycleDue =
      debt.dueDay || (debt.provider === 'tarjeta_credito' ? linkedAcc?.dueDay : 0) || 0;

    const cleanNote = (debt.notes || '').trim();
    const ratioText = formatInstallmentProgressRatio(debt);
    const methodLabel = getDebtMethodLabel(debt, customApps);

    return (
      <div key={debt.id} className="py-3.5 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4">
          {/* Left: Clickable Logo + Title + Optional Note + Ratio + Due Date */}
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => toggleExpand(debt.id)}
              aria-expanded={isExpanded}
              aria-label={`Ver detalles de ${debt.title}`}
              data-testid={`debt-logo-toggle-${debt.id}`}
              className={`relative rounded-xl shrink-0 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-salda-accent ${
                isExpanded ? 'ring-2 ring-salda-accent/70' : 'hover:scale-105'
              }`}
              title="Toca el logo para ver todos los detalles"
            >
              <ProviderBrandEmblem
                provider={debt.provider}
                customId={debt.customProviderId}
                customName={displayMeta.icon ? displayMeta.label : debt.customProviderName}
                customColor={displayMeta.icon ? displayMeta.color : debt.customProviderColor}
                customIcon={displayMeta.icon ?? debt.customProviderIcon}
                linkedAccount={linkedAcc}
                size="md"
              />
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-sm font-semibold text-slate-100 truncate">
                  {debt.title}
                </h3>
                <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-300 shrink-0">
                  {ratioText}
                </span>
                <button
                  type="button"
                  onClick={() => toggleExpand(debt.id)}
                  aria-label={isExpanded ? `Ocultar detalles de ${debt.title}` : `Expandir detalles de ${debt.title}`}
                  className="text-slate-500 hover:text-slate-300 transition-colors shrink-0"
                >
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      isExpanded ? 'rotate-180 text-salda-accent' : ''
                    }`}
                  />
                </button>
              </div>

              {cleanNote && (
                <p className="text-xs text-slate-400 truncate mt-0.5">{cleanNote}</p>
              )}

              <div className="text-[11px] mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                {isSettled ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <Check className="w-3 h-3" />
                    Saldada
                    {options?.settledDate ? ` · ${formatShortDate(options.settledDate)}` : ''}
                  </span>
                ) : (
                  <span
                    className={
                      alert.level === 'vencida' || alert.level === 'hoy'
                        ? 'text-rose-400 font-medium'
                        : alert.level === 'urgente'
                          ? 'text-amber-400 font-medium'
                          : 'text-slate-400'
                    }
                  >
                    Vence {formatShortDate(debt.nextDueDate)}
                  </span>
                )}

                {filter === 'por_vencer' && !isSettled && coverageText && (
                  <>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="text-salda-accent font-medium">{coverageText}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Remaining + Next Installment amount + Actions */}
          <div className="flex items-center justify-between sm:justify-end gap-3 pl-14 sm:pl-0 shrink-0">
            <div className="text-left sm:text-right shrink-0">
              <div className="font-mono tabular-nums text-sm font-semibold text-slate-100">
                {formatMoney(isSettled ? debt.totalAmount : debt.remainingAmount, debtCurrency)}
              </div>
              {!isSettled && (
                <div className="font-mono tabular-nums text-[11px] text-slate-400 mt-0.5">
                  Cuota {formatMoney(nextScheduledAmount, debtCurrency)}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {!isSettled && (
                <>
                  <button
                    type="button"
                    onClick={() => onPayInstallment(debt.id, nextScheduledAmount)}
                    aria-label={`Registrar pago de ${debt.title}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-300 border border-emerald-500/25 text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Pagar cuota
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditDebt(debt)}
                    aria-label={`Editar deuda ${debt.title}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => onDeleteDebt(debt.id)}
                aria-label={`Eliminar deuda ${debt.title}`}
                className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Expandable Detail Card (revealed when tapping Logo) */}
        {isExpanded && (
          <div
            data-testid={`debt-detail-card-${debt.id}`}
            className="ml-0 sm:ml-14 p-3.5 rounded-xl bg-salda-bg border border-white/[0.08] space-y-3 text-xs"
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
              <div>
                <div className="text-[11px] text-slate-400">Método</div>
                <div className="font-medium text-slate-100 mt-0.5">{methodLabel}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Frecuencia</div>
                <div className="font-medium text-slate-100 mt-0.5">
                  {getFrequencyLabel(debt.frequency)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Interés</div>
                <div className="font-mono tabular-nums font-medium text-slate-100 mt-0.5">
                  {debt.interestRateApr === 0 ? '0% interés' : `${debt.interestRateApr}% APR`}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Total original</div>
                <div className="font-mono tabular-nums font-medium text-slate-100 mt-0.5">
                  {formatMoney(debt.totalAmount, debtCurrency)}
                </div>
              </div>
              {debt.initialPaid > 0 && (
                <div>
                  <div className="text-[11px] text-slate-400">Inicial pagada</div>
                  <div className="font-mono tabular-nums font-medium text-slate-100 mt-0.5">
                    {formatMoney(debt.initialPaid, debtCurrency)}
                  </div>
                </div>
              )}
              {linkedAcc && (
                <div>
                  <div className="text-[11px] text-slate-400">Cuenta vinculada</div>
                  <div className="font-medium text-slate-100 mt-0.5 truncate">
                    {linkedAcc.name}
                  </div>
                </div>
              )}
              {debtCurrency === 'VES' && !isSettled && (
                <div>
                  <div className="text-[11px] text-slate-400">Equivalente USD</div>
                  <div className="font-mono tabular-nums font-medium text-slate-100 mt-0.5">
                    ≈ {formatMoney(toUsdBalance(debt.remainingAmount, 'VES', exchangeRate), 'USD')}
                  </div>
                </div>
              )}
              {cycleCutoff > 0 && cycleDue > 0 && (
                <div>
                  <div className="text-[11px] text-slate-400">Ciclo de tarjeta</div>
                  <div className="font-medium text-slate-100 mt-0.5">
                    Corte {cycleCutoff} · Pago {cycleDue}
                  </div>
                </div>
              )}
              {debt.purchaseDate && (
                <div>
                  <div className="text-[11px] text-slate-400">Fecha inicio</div>
                  <div className="font-medium text-slate-100 mt-0.5">
                    {formatShortDate(debt.purchaseDate)}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
                <span>
                  Progreso {ratioText} cuotas ({progressPct}%)
                </span>
                <span>{isSettled ? 'Completada' : alert.label}</span>
              </div>
              <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-salda-accent rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {!isSettled && coverageText && (
              <div className="text-[11px] text-salda-accent font-medium">{coverageText}</div>
            )}

            {pendingSchedule.length > 1 && (
              <div className="pt-2 border-t border-white/[0.06] space-y-1">
                <div className="text-[11px] font-medium text-slate-300">Próximas cuotas</div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400">
                  {pendingSchedule.slice(0, 3).map((row, idx) => (
                    <React.Fragment key={row.id}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span>
                        #{row.installmentNumber} {formatShortDate(row.dueDate)} (
                        {formatMoney(row.nativeAmount, debtCurrency)})
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 flex flex-col gap-4"
      aria-label="Mis Deudas y Financiamientos"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Mis Deudas y Financiamientos
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Toca el logo de cualquier deuda para ver todos sus detalles.
          </p>
        </div>

        <button
          type="button"
          onClick={onAddDebt}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-salda-surface-hover hover:bg-salda-surface-strong border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Registrar deuda
        </button>
      </div>

      {/* Filter Tabs: Activas, Por vencer, Active Methods Only, Saldadas */}
      <div
        role="tablist"
        aria-label="Filtros de deudas"
        className="flex items-center gap-1 p-1 bg-salda-bg border border-white/[0.06] rounded-xl overflow-x-auto"
      >
        {filterTabs.map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`debts-tab-${tab.id}`}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-salda-surface-selected text-white border border-salda-accent/40'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {tab.label}
              {tab.count > 0 && (
                <span className="ml-1.5 font-mono tabular-nums text-[10px] text-slate-400">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {filter === 'saldadas' ? (
        settledGroups.length === 0 ? (
          <div className="py-8 text-center border-t border-white/[0.06]">
            <p className="text-sm text-slate-300">
              Todavía no tienes deudas saldadas en el historial.
            </p>
          </div>
        ) : (
          <div className="space-y-4 border-t border-white/[0.06] pt-3">
            {settledGroups.map((group) => (
              <div key={group.dateKey} className="space-y-1">
                <div className="text-[11px] font-semibold text-slate-400 pb-1 border-b border-white/[0.06]">
                  {group.dateKey === 'sin-fecha'
                    ? 'Historial saldado'
                    : formatMonthYear(`${group.dateKey}-01`)}
                </div>
                <div className="divide-y divide-white/[0.06]">
                  {group.items.map((entry) =>
                    renderDebtRow(entry.debt, { settledDate: entry.settledDate })
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : filteredActiveDebts.length === 0 ? (
        <div className="py-8 text-center space-y-3 border-t border-white/[0.06]">
          <p className="text-sm text-slate-300">
            {filter === 'por_vencer'
              ? 'No tienes cuotas próximas a vencer en este momento.'
              : 'No hay deudas registradas en esta categoría.'}
          </p>
          {filter === 'activas' && (
            <button
              type="button"
              onClick={onAddDebt}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar primer financiamiento
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
          {filteredActiveDebts.map((debt) => renderDebtRow(debt))}
        </div>
      )}
    </motion.section>
  );
};
