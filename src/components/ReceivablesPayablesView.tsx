import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Eye,
  EyeOff,
  MoreVertical,
  Pencil,
  Plus,
  Repeat,
} from 'lucide-react';
import type {
  DebtItem,
  ExchangeRates,
  FinancialAccount,
  MovementRecord,
  PaydaySchedule,
  PaymentRecord,
  RecurringExpense,
} from '../types/finance';
import type { RecurringOccurrence } from '../utils/recurringEngine';
import {
  buildMonthlyCashflowCalendar,
  formatCalendarCellAmount,
  formatCalendarGroupHeading,
  type CalendarFilterMode,
  type CalendarPaidInstallmentEntry,
  type CalendarPaydayEntry,
} from '../utils/calendarEngine';
import {
  computeNetLiquiditySummary,
  daysInMonth,
  parseLocalDate,
  toUsdWithRates,
  type ScheduledInstallment,
} from '../utils/debtEngine';
import {
  formatDisplayMoney,
  formatShortDate,
  getProviderLabel,
} from '../utils/formatters';
import { IncomeBrandEmblem, ProviderBrandEmblem } from './ProviderBrandEmblem';
import {
  buildCollectedOccurrenceIdSet,
  getEarlyCollectionForOccurrence,
  type EarlyPaydayCollection,
} from '../utils/earlyPayday';
import type { PaydayOccurrence } from '../utils/debtEngine';

interface ReceivablesPayablesViewProps {
  debts: DebtItem[];
  paydays: PaydaySchedule[];
  payments: PaymentRecord[];
  movements: MovementRecord[];
  recurrings?: RecurringExpense[];
  earlyCollections?: EarlyPaydayCollection[];
  accounts: FinancialAccount[];
  alertDaysBefore: number;
  todayStr: string;
  currency: 'USD' | 'VES';
  exchangeRate: number;
  exchangeRates?: Partial<ExchangeRates>;
  masked: boolean;
  onBackHome: () => void;
  onOpenHistory: () => void;
  onToggleMask: () => void;
  onChangeCurrency: (currency: 'USD' | 'VES') => void;
  onPayInstallment: (debtId: string, amount: number) => void;
  onCollectPaydayEarly?: (occurrence: PaydayOccurrence) => void;
  onPayRecurring?: (occ: RecurringOccurrence) => void;
  onOpenRecurrings?: () => void;
  onAddDebt: () => void;
  onEditDebt: (debt: DebtItem) => void;
  onAddPayday: () => void;
  onEditPayday: (payday: PaydaySchedule) => void;
}

const WEEKDAY_HEADERS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

export const ReceivablesPayablesView: React.FC<ReceivablesPayablesViewProps> = ({
  debts,
  paydays,
  payments,
  movements,
  recurrings = [],
  earlyCollections = [],
  accounts,
  alertDaysBefore,
  todayStr,
  currency,
  exchangeRate,
  exchangeRates,
  masked,
  onBackHome,
  onOpenHistory,
  onToggleMask,
  onChangeCurrency,
  onPayInstallment,
  onCollectPaydayEarly,
  onPayRecurring,
  onOpenRecurrings,
  onAddDebt,
  onEditDebt,
  onAddPayday,
  onEditPayday,
}) => {
  const initialDate = useMemo(() => parseLocalDate(todayStr), [todayStr]);
  const [viewYear, setViewYear] = useState(() => initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(() => initialDate.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState<string>(todayStr);
  const [filterMode, setFilterMode] = useState<CalendarFilterMode>('todos');
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);

  const liquidity = useMemo(
    () => computeNetLiquiditySummary(accounts, debts, exchangeRate),
    [accounts, debts, exchangeRate]
  );

  const collectedIds = useMemo(
    () => buildCollectedOccurrenceIdSet(earlyCollections),
    [earlyCollections]
  );

  const calendar = useMemo(
    () =>
      buildMonthlyCashflowCalendar({
        year: viewYear,
        monthIndex: viewMonth,
        debts,
        paydays,
        payments,
        movements,
        recurrings,
        accounts,
        todayStr,
        alertDaysBefore,
        filter: filterMode,
        exchangeRate,
        rates: exchangeRates,
        collectedOccurrenceIds: collectedIds,
      }),
    [
      viewYear,
      viewMonth,
      debts,
      paydays,
      payments,
      movements,
      recurrings,
      accounts,
      todayStr,
      alertDaysBefore,
      filterMode,
      exchangeRate,
      exchangeRates,
      collectedIds,
    ]
  );

  const selectedDayCell = useMemo(
    () => calendar.cells.find((c) => c.dateStr === selectedDateStr) ?? null,
    [calendar.cells, selectedDateStr]
  );

  const navigateMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1, 12, 0, 0, 0);
    const ny = next.getFullYear();
    const nm = next.getMonth();
    setViewYear(ny);
    setViewMonth(nm);
    setOpenMenuKey(null);

    const monthPrefix = `${ny}-${String(nm + 1).padStart(2, '0')}-`;
    if (todayStr.startsWith(monthPrefix)) {
      setSelectedDateStr(todayStr);
    } else {
      const clampedDay = Math.min(
        parseLocalDate(selectedDateStr).getDate(),
        daysInMonth(ny, nm)
      );
      setSelectedDateStr(`${monthPrefix}${String(clampedDay).padStart(2, '0')}`);
    }
  };

  const toggleFilter = (target: CalendarFilterMode) => {
    setOpenMenuKey(null);
    if (target === 'todos') {
      setFilterMode('todos');
      return;
    }
    setFilterMode((curr) => (curr === target ? 'todos' : target));
  };

  const fmt = (usd: number, showPlusSign = false) =>
    formatDisplayMoney(usd, { currency, exchangeRate, masked, showPlusSign });

  const getAccount = (id: string) => accounts.find((a) => a.id === id);

  const renderInstallmentRow = (inst: ScheduledInstallment, menuPrefix: string) => {
    const linkedAcc = getAccount(inst.linkedAccountId);
    const sourceDebt = debts.find((d) => d.id === inst.debtId);
    const menuId = `${menuPrefix}-${inst.id}`;
    const isMenuOpen = openMenuKey === menuId;
    const isOverdue = inst.alert.level === 'vencida';

    return (
      <div
        key={inst.id}
        data-testid={`cal-inst-${inst.id}`}
        className={`px-4 py-3.5 flex items-center justify-between gap-3 relative ${
          isOverdue ? 'bg-rose-950/20' : ''
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <ProviderBrandEmblem
            provider={inst.provider}
            customId={inst.customProviderId}
            customName={inst.customProviderName}
            customColor={inst.customProviderColor}
            customIcon={inst.customProviderIcon}
            linkedAccount={linkedAcc}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm sm:text-[15px] font-semibold text-white truncate">
                {inst.debtTitle}
              </span>
              {isOverdue && (
                <span
                  data-testid="overdue-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-[10px] font-bold text-rose-300"
                >
                  <AlertTriangle className="w-3 h-3" />
                  Vencida
                </span>
              )}
            </div>
            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
              <span className="font-mono tabular-nums">
                Cuota {inst.installmentNumber}/{inst.totalInstallments}
              </span>
              <span aria-hidden="true">·</span>
              <span>{getProviderLabel(inst.provider, inst.customProviderName)}</span>
              {linkedAcc && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{linkedAcc.name}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="text-right">
            <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-rose-400 block">
              -{fmt(inst.amount)}
            </span>
            {inst.currency === 'VES' && currency === 'USD' && !masked && (
              <span className="font-mono tabular-nums text-[10px] text-slate-400 block">
                {Math.round(inst.nativeAmount).toLocaleString('es-VE', {
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 0,
                })}{' '}
                Bs
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onPayInstallment(inst.debtId, inst.nativeAmount)}
            aria-label={`Pagar cuota ${inst.installmentNumber} de ${inst.debtTitle}`}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
              isOverdue
                ? 'bg-rose-500/20 hover:bg-salda-accent-deep text-rose-200 hover:text-salda-accent border-rose-500/35'
                : 'hidden sm:inline-flex bg-salda-surface-hover hover:bg-salda-accent-deep text-slate-200 hover:text-salda-accent border-white/[0.08]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Pagar
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenuKey((curr) => (curr === menuId ? null : menuId))}
              aria-label={`Opciones de pago para ${inst.debtTitle} cuota ${inst.installmentNumber}`}
              aria-expanded={isMenuOpen}
              className="w-9 h-9 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
            >
              <MoreVertical className="w-4 h-4" />
            </button>

            {isMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 top-10 z-30 w-44 rounded-2xl bg-[#1D201A] border border-white/[0.12] shadow-2xl p-1.5 space-y-0.5"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenuKey(null);
                    onPayInstallment(inst.debtId, inst.nativeAmount);
                  }}
                  className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-salda-accent hover:bg-white/[0.06] flex items-center gap-2"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Registrar pago
                </button>
                {sourceDebt && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenuKey(null);
                      onEditDebt(sourceDebt);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-200 hover:bg-white/[0.06] flex items-center gap-2"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar deuda
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderPaidInstallmentRow = (paid: CalendarPaidInstallmentEntry) => {
    const linkedAcc = getAccount(paid.accountId);
    const sourceDebt = debts.find((d) => d.id === paid.debtId);

    return (
      <div
        key={`paid-${paid.id}`}
        data-testid={`cal-paid-${paid.id}`}
        className="px-4 py-3.5 flex items-center justify-between gap-3 opacity-80"
      >
        <div className="flex items-center gap-3 min-w-0">
          <ProviderBrandEmblem
            provider={sourceDebt?.provider ?? 'otro'}
            customId={sourceDebt?.customProviderId}
            customName={sourceDebt?.customProviderName}
            customColor={sourceDebt?.customProviderColor}
            customIcon={sourceDebt?.customProviderIcon}
            linkedAccount={linkedAcc}
            size="md"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-slate-300 line-through truncate">
                {paid.debtTitle}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-salda-accent/15 border border-salda-accent/30 text-[10px] font-semibold text-salda-accent-hover">
                <CheckCircle2 className="w-3 h-3" />
                Pagada
              </span>
            </div>
            <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
              <span className="font-mono tabular-nums">Cuota #{paid.installmentNumber}</span>
              {linkedAcc && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{linkedAcc.name}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <span className="font-mono tabular-nums text-sm font-semibold text-slate-400 line-through shrink-0">
          -{fmt(paid.amountUsd)}
        </span>
      </div>
    );
  };

  const renderPaydayRow = (occ: CalendarPaydayEntry, menuPrefix: string) => {
    const targetAcc = getAccount(occ.accountId);
    const sourcePayday = paydays.find((p) => p.id === occ.paydayId);
    const menuId = `${menuPrefix}-${occ.id}`;
    const isMenuOpen = openMenuKey === menuId;
    const earlyRecord = getEarlyCollectionForOccurrence(occ.id, earlyCollections);
    const isDone = occ.isReceived || Boolean(earlyRecord);

    return (
      <div
        key={occ.id}
        data-testid={`cal-payday-${occ.id}`}
        className={`px-4 py-3.5 flex items-center justify-between gap-3 relative ${
          isDone ? 'opacity-80' : ''
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <IncomeBrandEmblem targetAccount={targetAcc} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-sm sm:text-[15px] font-semibold truncate ${
                  isDone ? 'text-slate-300 line-through' : 'text-white'
                }`}
              >
                {occ.label}
              </span>
              {earlyRecord ? (
                <span
                  data-testid="early-received-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-semibold text-emerald-300"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  Adelantado · {formatShortDate(earlyRecord.collectedDate)}
                </span>
              ) : occ.isReceived ? (
                <span
                  data-testid="received-badge"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300"
                >
                  <CheckCircle2 className="w-3 h-3" />
                  Recibido
                </span>
              ) : null}
            </div>
            <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
              <span className={isDone ? 'text-slate-500' : 'text-emerald-400/90 font-medium'}>
                {earlyRecord
                  ? `Cobrado el ${formatShortDate(earlyRecord.collectedDate)} · Tasa Bs ${earlyRecord.exchangeRateAtCollection.toFixed(2)}/$`
                  : occ.isReceived
                    ? 'Ingreso ya recibido'
                    : 'Ingreso programado'}
              </span>
              {earlyRecord && !masked && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums text-emerald-400/90">
                    Bs {Math.round(earlyRecord.amountVesLocked).toLocaleString('es-VE')}
                  </span>
                </>
              )}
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
          <span
            className={`font-mono tabular-nums text-sm sm:text-base font-bold ${
              isDone ? 'text-slate-400 line-through' : 'text-emerald-400'
            }`}
          >
            {fmt(occ.amount, true)}
          </span>

          {!isDone && onCollectPaydayEarly && (
            <button
              type="button"
              onClick={() => onCollectPaydayEarly(occ)}
              aria-label={`Cobrar adelantado ${occ.label}`}
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/12 hover:bg-emerald-500/22 border border-emerald-400/30 text-[11px] font-semibold text-emerald-300 transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Cobrar
            </button>
          )}

          {sourcePayday && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenuKey((curr) => (curr === menuId ? null : menuId))}
                aria-label={`Opciones de cobro para ${occ.label}`}
                aria-expanded={isMenuOpen}
                className="w-9 h-9 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {isMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-10 z-30 w-48 rounded-2xl bg-salda-surface-strong border border-white/[0.12] shadow-2xl p-1.5 space-y-0.5"
                >
                  {!isDone && onCollectPaydayEarly && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenMenuKey(null);
                        onCollectPaydayEarly(occ);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-emerald-300 hover:bg-white/[0.06] flex items-center gap-2"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Cobrar adelantado
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setOpenMenuKey(null);
                      onEditPayday(sourcePayday);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-200 hover:bg-white/[0.06] flex items-center gap-2"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar cobro
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderMovementRow = (mov: MovementRecord) => {
    const acc = getAccount(mov.accountId);
    const destAcc = mov.destinationAccountId ? getAccount(mov.destinationAccountId) : undefined;
    const usd = toUsdWithRates(
      mov.amount,
      mov.currency,
      exchangeRate,
      exchangeRates
    );
    const isIncome = mov.type === 'ingreso';
    const isTransfer = mov.type === 'transferencia_tdc';

    return (
      <div
        key={`mov-${mov.id}`}
        className="px-4 py-3 flex items-center justify-between gap-3 bg-salda-surface-alt/60"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
              isIncome
                ? 'bg-emerald-500/15 text-emerald-400'
                : isTransfer
                  ? 'bg-salda-accent/15 text-salda-accent'
                  : 'bg-rose-500/15 text-rose-400'
            }`}
          >
            {isTransfer ? <CreditCard className="w-4 h-4" /> : <ArrowUpRight className="w-4 h-4" />}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-medium text-slate-100 truncate">{mov.title}</span>
              {mov.paymentMethod === 'pos_tarjeta' && (
                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-mono">
                  POS
                </span>
              )}
              {isTransfer && (
                <span className="px-1.5 py-0.5 rounded bg-salda-accent/15 text-salda-accent-hover text-[10px] font-semibold">
                  Pago TDC
                </span>
              )}
            </div>
            <div className="text-xs text-slate-400 truncate">
              {mov.category}
              {acc ? ` · ${acc.name}` : ''}
              {destAcc ? ` → ${destAcc.name}` : ''}
            </div>
          </div>
        </div>
        <span
          className={`font-mono tabular-nums text-sm font-semibold shrink-0 ${
            isIncome ? 'text-emerald-400' : isTransfer ? 'text-salda-accent-hover' : 'text-rose-300'
          }`}
        >
          {isIncome ? fmt(usd, true) : `-${fmt(usd)}`}
        </span>
      </div>
    );
  };

  const quickFilterCircles: Array<{
    id: CalendarFilterMode;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'pagar', label: 'Por pagar', icon: ArrowDown },
    { id: 'cobrar', label: 'Por cobrar', icon: ArrowUp },
    { id: 'todos', label: 'Todos', icon: Calendar },
    { id: 'tarjetas', label: 'Tarjetas', icon: CreditCard },
  ];

  const renderRecurringRow = (occ: RecurringOccurrence) => {
    const acc = getAccount(occ.accountId);
    return (
      <div
        key={`rec-${occ.id}`}
        data-testid={`cal-rec-${occ.id}`}
        className={`px-4 py-3.5 flex items-center justify-between gap-3 ${
          occ.isOverdue ? 'bg-rose-950/20' : occ.isPaid ? 'opacity-75' : ''
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              occ.isPaid
                ? 'bg-salda-accent/15 border-salda-accent/30 text-salda-accent'
                : occ.isOverdue
                  ? 'bg-rose-500/20 border-rose-500/35 text-rose-300'
                  : 'bg-salda-surface-hover border-white/[0.08] text-salda-accent-hover'
            }`}
          >
            <Repeat className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className={`text-sm font-semibold truncate ${
                  occ.isPaid ? 'text-slate-300 line-through' : 'text-white'
                }`}
              >
                {occ.title}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-medium text-slate-300">
                Fijo
              </span>
              {occ.isPaid && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-salda-accent/15 border border-salda-accent/30 text-[10px] font-semibold text-salda-accent-hover">
                  <CheckCircle2 className="w-3 h-3" />
                  Pagado
                </span>
              )}
              {occ.isOverdue && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-[10px] font-bold text-rose-300">
                  <AlertTriangle className="w-3 h-3" />
                  Vencida
                </span>
              )}
            </div>
            <div className="text-xs text-slate-400 truncate mt-0.5">
              {occ.category}
              {acc ? ` · ${acc.name}` : ''}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`font-mono tabular-nums text-sm font-bold ${
              occ.isPaid ? 'text-slate-400 line-through' : 'text-rose-400'
            }`}
          >
            -{fmt(occ.amountUsd)}
          </span>
          {!occ.isPaid && onPayRecurring && (
            <button
              type="button"
              onClick={() => onPayRecurring(occ)}
              aria-label={`Pagar gasto fijo ${occ.title}`}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                occ.isOverdue
                  ? 'bg-rose-500/20 hover:bg-salda-accent-deep text-rose-200 hover:text-salda-accent border-rose-500/35'
                  : 'bg-salda-surface-hover hover:bg-salda-accent-deep text-slate-200 hover:text-salda-accent border-white/[0.08]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Pagar
            </button>
          )}
        </div>
      </div>
    );
  };

  const selectedDayHasItems =
    Boolean(selectedDayCell) &&
    ((selectedDayCell?.installments.length ?? 0) > 0 ||
      (selectedDayCell?.paidInstallments.length ?? 0) > 0 ||
      (selectedDayCell?.recurrings.length ?? 0) > 0 ||
      (selectedDayCell?.paydays.length ?? 0) > 0 ||
      (selectedDayCell?.movements.length ?? 0) > 0);

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      aria-label="Calendario por cobrar y pagar"
      className="space-y-5"
    >
      {/* Top Bar */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackHome}
              aria-label="Volver a Inicio"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center text-slate-200 transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <h1 className="font-display text-[17px] sm:text-2xl font-bold text-white whitespace-nowrap truncate">
              Por cobrar / pagar
            </h1>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onChangeCurrency(currency === 'USD' ? 'VES' : 'USD')}
              aria-label={`Cambiar moneda (actual ${currency})`}
              className="h-9 px-2.5 sm:h-10 sm:px-3 rounded-full bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] text-xs font-mono font-semibold text-slate-200 transition-colors whitespace-nowrap"
            >
              <span className="sm:hidden">{currency === 'USD' ? '$' : 'Bs'}</span>
              <span className="hidden sm:inline">{currency === 'USD' ? '$ USD' : 'Bs. VES'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleMask}
              aria-label={masked ? 'Mostrar montos' : 'Ocultar montos'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center text-slate-200 transition-colors"
            >
              {masked ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={onOpenHistory}
              aria-label="Ver historial de pagos"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center text-slate-200 transition-colors"
            >
              <Clock className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Thin Progress Track */}
        <div
          aria-hidden="true"
          className="h-1.5 w-full rounded-full bg-[#1A1D17] overflow-hidden"
        >
          <div
            className="h-full rounded-full bg-slate-500/80 transition-all duration-300"
            style={{ width: `${Math.max(8, liquidity.overallProgressPercent)}%` }}
          />
        </div>
      </div>

      {/* 4 Circular Quick Filters */}
      <div
        role="group"
        aria-label="Filtros rápidos del calendario"
        className="grid grid-cols-4 gap-2 sm:gap-4 max-w-xl mx-auto"
      >
        {quickFilterCircles.map((item) => {
          const Icon = item.icon;
          const isActive = filterMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => toggleFilter(item.id)}
              aria-pressed={isActive}
              className="group flex flex-col items-center gap-2 focus:outline-none"
            >
              <span
                className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full border flex items-center justify-center transition-colors ${
                  isActive
                    ? 'bg-salda-surface-selected border-salda-accent text-salda-accent'
                    : 'bg-[#171915] hover:bg-[#21251E] border-white/[0.08] text-slate-100'
                }`}
              >
                <Icon className="w-5 h-5" />
              </span>
              <span
                className={`text-xs font-medium whitespace-nowrap ${
                  isActive ? 'text-salda-accent' : 'text-slate-300 group-hover:text-white'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Month Pill Selector */}
      <div className="rounded-full bg-salda-surface border border-white/[0.08] p-1.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigateMonth(-1)}
          aria-label="Mes anterior"
          className="w-10 h-10 rounded-full bg-salda-surface-hover hover:bg-salda-surface-strong border border-white/[0.06] flex items-center justify-center text-slate-200 transition-colors shrink-0"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div
          data-testid="calendar-month-label"
          className="font-display text-sm sm:text-base font-semibold text-white tracking-tight"
        >
          {calendar.monthLabel}
        </div>

        <button
          type="button"
          onClick={() => navigateMonth(1)}
          aria-label="Mes siguiente"
          className="w-10 h-10 rounded-full bg-salda-surface-hover hover:bg-salda-surface-strong border border-white/[0.06] flex items-center justify-center text-slate-200 transition-colors shrink-0"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Overdue Alert Banner if any unpaid past installment */}
      {calendar.overdueCount > 0 && (
        <div
          role="alert"
          data-testid="calendar-overdue-alert"
          className="rounded-2xl bg-rose-950/35 border border-rose-500/35 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              Tienes{' '}
              <strong className="text-white">
                {calendar.overdueCount}{' '}
                {calendar.overdueCount === 1 ? 'cuota vencida' : 'cuotas vencidas'}
              </strong>{' '}
              en días anteriores que siguen pendientes por pagar.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const firstOverdue = calendar.cells.find((c) => c.hasOverdueUnpaid);
              if (firstOverdue?.dateStr) setSelectedDateStr(firstOverdue.dateStr);
            }}
            className="text-rose-300 hover:text-white font-semibold underline shrink-0"
          >
            Ver día
          </button>
        </div>
      )}

      {/* Side-by-Side Por pagar vs Por cobrar Cards */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => toggleFilter('pagar')}
          data-testid="summary-por-pagar"
          className={`text-left rounded-2xl border p-4 transition-colors space-y-2 ${
            filterMode === 'pagar'
              ? 'bg-[#221617] border-rose-500/40'
              : 'bg-salda-surface hover:bg-salda-surface-hover border-white/[0.08]'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-rose-500 flex items-center justify-center shrink-0">
                <ArrowDown className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="text-xs sm:text-sm font-medium text-slate-200">Por pagar</span>
            </div>
            {calendar.overdueCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-rose-500/20 text-[10px] font-bold text-rose-300">
                {calendar.overdueCount} vencida{calendar.overdueCount > 1 ? 's' : ''}
              </span>
            )}
          </div>
          <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-white truncate">
            {fmt(calendar.monthPayTotalUsd)}
          </div>
          {calendar.monthPaidTotalUsd > 0 && (
            <div className="text-[11px] text-salda-accent-hover/80 font-mono truncate">
              <span className="sm:hidden">Pagado: </span>
              <span className="hidden sm:inline">Pagado en el mes: </span>
              {fmt(calendar.monthPaidTotalUsd)}
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => toggleFilter('cobrar')}
          data-testid="summary-por-cobrar"
          className={`text-left rounded-2xl border p-4 transition-colors space-y-2 ${
            filterMode === 'cobrar'
              ? 'bg-[#142219] border-emerald-500/40'
              : 'bg-salda-surface hover:bg-salda-surface-hover border-white/[0.08]'
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-emerald-500 flex items-center justify-center shrink-0">
              <ArrowUp className="w-3.5 h-3.5 text-salda-accent-ink stroke-[2.5]" />
            </span>
            <span className="text-xs sm:text-sm font-medium text-slate-200">Por cobrar</span>
          </div>
          <div className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-white truncate">
            {fmt(calendar.monthReceiveTotalUsd)}
          </div>
          {calendar.monthReceivedPastTotalUsd > 0 && (
            <div className="text-[11px] text-slate-400 font-mono truncate">
              <span className="sm:hidden">Recibido: </span>
              <span className="hidden sm:inline">Ya recibido: </span>
              {fmt(calendar.monthReceivedPastTotalUsd)}
            </div>
          )}
        </button>
      </div>

      {/* Main Responsive Split: Calendar + Day Details (Left) & Próximos pagos (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-4 min-w-0">
          {/* Monthly Calendar Grid Card */}
          <div className="rounded-3xl bg-[#131511] border border-white/[0.08] p-3.5 sm:p-5 space-y-4">
            {/* Top Legend Totals */}
            <div className="flex items-center justify-center gap-5 text-xs font-mono tabular-nums">
              <div className="flex items-center gap-1.5 text-slate-200">
                <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                <span data-testid="calendar-header-pay">{fmt(calendar.filteredPayTotalUsd)}</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-200">
                <span aria-hidden="true" className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                <span data-testid="calendar-header-receive">
                  {fmt(calendar.filteredReceiveTotalUsd)}
                </span>
              </div>
            </div>

            {/* LUN..DOM Headers */}
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {WEEKDAY_HEADERS.map((wd) => (
                <div
                  key={wd}
                  className="text-[10px] sm:text-[11px] font-medium text-slate-400 tracking-wide py-1"
                >
                  {wd}
                </div>
              ))}
            </div>

            {/* Calendar Day Squares */}
            <div
              role="grid"
              aria-label={`Calendario de ${calendar.monthLabel}`}
              className="grid grid-cols-7 gap-1.5"
            >
              {calendar.cells.map((cell) => {
                if (!cell.dateStr || cell.dayNumber === null) {
                  return <div key={cell.key} aria-hidden="true" className="min-h-[54px] sm:min-h-[66px]" />;
                }

                const isSelected = cell.dateStr === selectedDateStr;
                const hasPay = cell.payTotalUsd > 0;
                const hasReceive = cell.receiveTotalUsd > 0;
                const hasPaidPast = cell.paidTotalUsd > 0;
                const hasReceivedPast = cell.receivedPastTotalUsd > 0;

                return (
                  <button
                    key={cell.key}
                    type="button"
                    data-testid={`cal-day-${cell.dateStr}`}
                    data-past={cell.isPast ? 'true' : 'false'}
                    data-overdue={cell.hasOverdueUnpaid ? 'true' : 'false'}
                    onClick={() => {
                      setSelectedDateStr(cell.dateStr!);
                      setOpenMenuKey(null);
                    }}
                    aria-label={`Día ${cell.dayNumber}${cell.isPast ? ' pasado' : ''}${cell.hasOverdueUnpaid ? ', cuota vencida' : ''}${hasPay ? `, pago ${fmt(cell.payTotalUsd)}` : ''}${hasReceive ? `, ingreso ${fmt(cell.receiveTotalUsd)}` : ''}`}
                    aria-pressed={isSelected}
                    className={`min-h-[54px] sm:min-h-[66px] rounded-xl p-1 sm:p-1.5 flex flex-col items-center justify-start gap-0.5 transition-colors border relative ${
                      isSelected
                        ? 'bg-[#1D201A] border-slate-300/80'
                        : cell.hasOverdueUnpaid
                          ? 'bg-[#261416] border-rose-500/50 hover:border-rose-400'
                          : cell.isToday
                            ? 'bg-salda-surface-hover border-salda-accent/60 hover:border-slate-400/60'
                            : cell.isPast
                              ? 'bg-salda-surface-alt border-white/[0.03] opacity-75 hover:opacity-100 hover:border-white/15'
                              : 'bg-[#181B16] border-white/[0.04] hover:border-white/20'
                    }`}
                  >
                    <span
                      className={`text-[11px] sm:text-xs font-mono tabular-nums leading-tight ${
                        cell.hasOverdueUnpaid
                          ? 'font-bold text-rose-300'
                          : cell.isPast
                            ? 'line-through text-slate-500 font-medium'
                            : isSelected || cell.isToday
                              ? 'font-bold text-white'
                              : 'font-medium text-slate-300'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {/* Unpaid installment (including overdue on past days!) */}
                    {hasPay && (
                      <span
                        className={`text-[10px] sm:text-[11px] font-mono tabular-nums font-semibold leading-tight truncate max-w-full ${
                          cell.hasOverdueUnpaid ? 'text-rose-300' : 'text-rose-400'
                        }`}
                      >
                        {formatCalendarCellAmount(cell.payTotalUsd, currency, exchangeRate, masked)}
                      </span>
                    )}

                    {/* Already paid installment on this day */}
                    {!hasPay && hasPaidPast && (
                      <span className="text-[9px] sm:text-[10px] font-mono tabular-nums text-salda-accent/80 line-through leading-tight truncate max-w-full">
                        {formatCalendarCellAmount(cell.paidTotalUsd, currency, exchangeRate, masked)}
                      </span>
                    )}

                    {/* Future / Today receivable */}
                    {hasReceive && (
                      <span className="text-[10px] sm:text-[11px] font-mono tabular-nums font-semibold text-emerald-400 leading-tight truncate max-w-full">
                        {formatCalendarCellAmount(
                          cell.receiveTotalUsd,
                          currency,
                          exchangeRate,
                          masked
                        )}
                      </span>
                    )}

                    {/* Past already-received payday (crossed out, not counted) */}
                    {!hasReceive && hasReceivedPast && (
                      <span className="text-[9px] sm:text-[10px] font-mono tabular-nums text-emerald-400/50 line-through leading-tight truncate max-w-full">
                        {formatCalendarCellAmount(
                          cell.receivedPastTotalUsd,
                          currency,
                          exchangeRate,
                          masked
                        )}
                      </span>
                    )}

                    {cell.hasOverdueUnpaid && (
                      <span
                        aria-hidden="true"
                        className="text-[8px] font-bold uppercase tracking-tight text-rose-300 leading-none"
                      >
                        Vencida
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Selected Day Detail Card */}
          <div
            data-testid="selected-day-panel"
            className="rounded-3xl bg-salda-surface-alt border border-white/[0.08] overflow-hidden"
          >
            {selectedDayHasItems && selectedDayCell ? (
              <div>
                <div className="px-4 py-3 border-b border-white/[0.06] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white">
                    <span className={selectedDayCell.isPast && !selectedDayCell.hasOverdueUnpaid ? 'line-through text-slate-400' : ''}>
                      {formatCalendarGroupHeading(selectedDateStr, todayStr)}
                    </span>
                    {selectedDayCell.hasOverdueUnpaid && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 text-[10px] font-bold">
                        Vencida
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                    {selectedDayCell.payTotalUsd > 0 && (
                      <span className="text-rose-400 font-semibold">
                        -{fmt(selectedDayCell.payTotalUsd)}
                      </span>
                    )}
                    {selectedDayCell.receiveTotalUsd > 0 && (
                      <span className="text-emerald-400 font-semibold">
                        {fmt(selectedDayCell.receiveTotalUsd, true)}
                      </span>
                    )}
                  </div>
                </div>
                <div className="divide-y divide-white/[0.06]">
                  {selectedDayCell.paydays.map((p) => renderPaydayRow(p, 'sel'))}
                  {selectedDayCell.installments.map((inst) => renderInstallmentRow(inst, 'sel'))}
                  {selectedDayCell.recurrings.map((rec) => renderRecurringRow(rec))}
                  {selectedDayCell.paidInstallments.map((paid) => renderPaidInstallmentRow(paid))}
                  {selectedDayCell.movements.map((mov) => renderMovementRow(mov))}
                </div>
              </div>
            ) : (
              <div className="p-6 text-center space-y-2.5">
                <div className="w-11 h-11 rounded-full bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center mx-auto text-slate-300">
                  <CalendarDays className="w-5 h-5" />
                </div>
                <div className="text-sm sm:text-base font-bold text-white">
                  {selectedDayCell?.isPast ? 'Día pasado sin pendientes' : 'Nada vence este día'}
                </div>
                <p className="text-xs text-slate-400 max-w-xs mx-auto">
                  Elige otro día del mes para ver cuotas, ingresos o gastos POS ({formatShortDate(selectedDateStr)}).
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Column / Below: Próximos pagos & vencimientos grouped by date */}
        <div className="lg:col-span-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-lg sm:text-xl font-bold text-white">
              Próximos pagos
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              {onOpenRecurrings && (
                <button
                  type="button"
                  onClick={onOpenRecurrings}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] text-[11px] font-medium text-salda-accent-hover transition-colors whitespace-nowrap"
                >
                  <Repeat className="w-3 h-3" />
                  Fijos
                </button>
              )}
              <button
                type="button"
                onClick={onAddPayday}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] text-[11px] font-medium text-emerald-300 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Cobro
              </button>
              <button
                type="button"
                onClick={onAddDebt}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-[11px] font-bold transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Cuota / Deuda
              </button>
            </div>
          </div>

          {calendar.upcomingGroups.length === 0 ? (
            <div className="rounded-3xl bg-salda-surface border border-white/[0.08] p-6 text-center space-y-3">
              <p className="text-sm text-slate-300">
                No hay pagos ni cobros programados en {calendar.monthLabel}.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onAddDebt}
                  className="px-3.5 py-2 rounded-xl bg-salda-accent text-salda-accent-ink text-xs font-bold"
                >
                  Registrar deuda
                </button>
                <button
                  type="button"
                  onClick={onAddPayday}
                  className="px-3.5 py-2 rounded-xl bg-salda-surface-hover text-slate-200 border border-white/[0.08] text-xs font-medium"
                >
                  Agregar cobro
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {calendar.upcomingGroups.map((group) => (
                <div key={group.dateStr} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 px-1 text-xs font-medium">
                    <span
                      className={
                        group.isPast && group.payTotalUsd === 0
                          ? 'text-slate-500 line-through'
                          : 'text-slate-300'
                      }
                    >
                      {formatCalendarGroupHeading(group.dateStr, todayStr)}
                    </span>
                    <div className="flex items-center gap-2 font-mono tabular-nums">
                      {group.payTotalUsd > 0 && (
                        <span className="text-rose-400">-{fmt(group.payTotalUsd)}</span>
                      )}
                      {group.receiveTotalUsd > 0 && (
                        <span className="text-emerald-400">
                          {fmt(group.receiveTotalUsd, true)}
                        </span>
                      )}
                      {group.payTotalUsd === 0 && group.paidTotalUsd > 0 && (
                        <span className="text-salda-accent-hover line-through">
                          -{fmt(group.paidTotalUsd)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-salda-surface border border-white/[0.08] divide-y divide-white/[0.06]">
                    {group.paydays.map((occ) => renderPaydayRow(occ, 'list'))}
                    {group.installments.map((inst) => renderInstallmentRow(inst, 'list'))}
                    {group.recurrings.map((rec) => renderRecurringRow(rec))}
                    {group.paidInstallments.map((paid) => renderPaidInstallmentRow(paid))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
};
