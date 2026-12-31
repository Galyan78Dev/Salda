import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { BellRing, CalendarClock, CalendarDays, CheckCircle2, ArrowDownLeft } from 'lucide-react';
import type { DebtItem, FinancialAccount, PaydaySchedule } from '../types/finance';
import {
  analyzePaydayCashflow,
  generatePendingInstallments,
  generateUpcomingPaydays,
  toUsdBalance,
  type PaydayOccurrence,
  type ScheduledInstallment,
} from '../utils/debtEngine';
import { formatMoney, formatShortDate, getProviderLabel } from '../utils/formatters';
import {
  getEarlyCollectionForOccurrence,
  type EarlyPaydayCollection,
} from '../utils/earlyPayday';

interface TimelineWidgetProps {
  debts: DebtItem[];
  paydays: PaydaySchedule[];
  accounts: FinancialAccount[];
  earlyCollections?: EarlyPaydayCollection[];
  exchangeRate?: number;
  alertDaysBefore: number;
  todayStr: string;
  onPayInstallment: (debtId: string, amount: number) => void;
  onCollectPaydayEarly?: (occurrence: PaydayOccurrence) => void;
  onOpenCalendar?: () => void;
}

type TimelineEntry =
  | { kind: 'installment'; date: string; data: ScheduledInstallment }
  | { kind: 'payday'; date: string; data: PaydayOccurrence };

export const TimelineWidget: React.FC<TimelineWidgetProps> = ({
  debts,
  paydays,
  accounts,
  earlyCollections = [],
  exchangeRate = 52,
  alertDaysBefore,
  todayStr,
  onPayInstallment,
  onCollectPaydayEarly,
  onOpenCalendar,
}) => {
  const installments = useMemo(
    () =>
      generatePendingInstallments(debts, todayStr, alertDaysBefore, accounts, exchangeRate).slice(
        0,
        10
      ),
    [debts, todayStr, alertDaysBefore, accounts, exchangeRate]
  );

  const upcomingPaydays = useMemo(
    () => generateUpcomingPaydays(paydays, todayStr, 45),
    [paydays, todayStr]
  );

  const liquidReserve = useMemo(
    () =>
      accounts
        .filter((a) => a.kind !== 'tarjeta_credito')
        .reduce((sum, a) => sum + Math.max(0, toUsdBalance(a.balance, a.currency, exchangeRate)), 0),
    [accounts, exchangeRate]
  );

  const cashflowCoverage = useMemo(
    () => analyzePaydayCashflow(installments, paydays, todayStr, liquidReserve),
    [installments, paydays, todayStr, liquidReserve]
  );

  const urgentCount = useMemo(
    () =>
      installments.filter(
        (i) => i.alert.level === 'vencida' || i.alert.level === 'hoy' || i.alert.level === 'urgente'
      ).length,
    [installments]
  );

  const combined = useMemo<TimelineEntry[]>(() => {
    const entries: TimelineEntry[] = [
      ...installments.map((item) => ({
        kind: 'installment' as const,
        date: item.dueDate,
        data: item,
      })),
      ...upcomingPaydays.slice(0, 6).map((occ) => ({
        kind: 'payday' as const,
        date: occ.date,
        data: occ,
      })),
    ];
    return entries.sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      // Show paydays before installments on the same day
      return a.kind === 'payday' ? -1 : 1;
    });
  }, [installments, upcomingPaydays]);

  const getAccountName = (accountId: string) =>
    accounts.find((a) => a.id === accountId)?.name || 'Cuenta principal';

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 flex flex-col gap-4"
      aria-label="Cuotas Pendientes y Días de Cobro"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Cuotas Pendientes y Días de Cobro
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1">
            <span>Aviso anticipado: {alertDaysBefore} días antes</span>
            <span aria-hidden="true">·</span>
            <span className={urgentCount > 0 ? 'text-amber-400 font-medium' : 'text-emerald-400'}>
              {urgentCount > 0
                ? `${urgentCount} ${urgentCount === 1 ? 'cuota requiere' : 'cuotas requieren'} atención pronta`
                : 'Sin vencimientos urgentes'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {onOpenCalendar && (
            <button
              type="button"
              onClick={onOpenCalendar}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-salda-surface-hover hover:bg-[#2A2E24] border border-white/[0.08] text-xs font-medium text-salda-accent transition-colors whitespace-nowrap"
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Ver calendario
            </button>
          )}
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-400">
            <BellRing className="w-4 h-4 text-amber-400" />
            <span>Recordatorios activos</span>
          </div>
        </div>
      </div>

      {combined.length === 0 ? (
        <div className="py-8 text-center space-y-2 border-t border-white/[0.06]">
          <CalendarClock className="w-7 h-7 text-slate-500 mx-auto" />
          <p className="text-sm text-slate-300">No hay cuotas ni cobros próximos programados.</p>
          <p className="text-xs text-slate-500">
            Agrega una deuda o configura tus días de cobro para cruzar el flujo de caja.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.06]">
          {combined.map((entry) => {
            if (entry.kind === 'payday') {
              const p = entry.data;
              const collected = getEarlyCollectionForOccurrence(p.id, earlyCollections);
              return (
                <div
                  key={p.id}
                  className={`py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 ${
                    collected ? 'opacity-75' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-emerald-300">
                      <ArrowDownLeft className="w-4 h-4 shrink-0" />
                      <span className={`truncate ${collected ? 'line-through text-slate-300' : ''}`}>
                        {p.label}
                      </span>
                      {collected && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" />
                          Cobrado · {formatShortDate(collected.collectedDate)}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span>Cobro el {formatShortDate(p.date)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Ingresa a {getAccountName(p.accountId)}</span>
                      {collected && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-emerald-400/90">
                            Tasa {formatShortDate(collected.collectedDate)}: Bs{' '}
                            {collected.exchangeRateAtCollection.toFixed(2)}/$ (
                            {formatMoney(collected.amountVesLocked, 'VES')})
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0 ml-auto">
                    <div className="text-right">
                      <div
                        className={`font-mono tabular-nums text-sm font-semibold ${
                          collected ? 'text-slate-400 line-through' : 'text-emerald-400'
                        }`}
                      >
                        +{formatMoney(p.amount)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {collected ? 'Adelantado' : 'Ingreso'}
                      </div>
                    </div>
                    {!collected && onCollectPaydayEarly && (
                      <button
                        type="button"
                        onClick={() => onCollectPaydayEarly(p)}
                        aria-label={`Cobrar adelantado ${p.label} del ${formatShortDate(p.date)}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/12 hover:bg-emerald-500/22 border border-emerald-400/30 text-xs font-medium text-emerald-300 transition-colors whitespace-nowrap shrink-0"
                      >
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        Cobrar
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            const inst = entry.data;
            const coverage = cashflowCoverage[inst.id];
            const coveringPayday = coverage?.coveringPayday ?? null;
            const isOverdueOrToday =
              inst.alert.level === 'vencida' || inst.alert.level === 'hoy';
            const isUrgent = inst.alert.level === 'urgente';

            return (
              <div
                key={inst.id}
                className="py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-slate-100 truncate">
                      {inst.debtTitle}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span>{getProviderLabel(inst.provider, inst.customProviderName)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Cuota {inst.installmentNumber}/{inst.totalInstallments}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatShortDate(inst.dueDate)}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isOverdueOrToday
                          ? 'text-rose-400 font-medium'
                          : isUrgent
                            ? 'text-amber-400 font-medium'
                            : 'text-slate-400'
                      }
                    >
                      {inst.alert.label}
                    </span>
                    {coveringPayday ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            coverage?.coveredInFull
                              ? 'text-emerald-400/90'
                              : 'text-amber-400'
                          }
                        >
                          {coverage?.coveredInFull
                            ? `Cubierta por ${coveringPayday.label} (${formatShortDate(coveringPayday.date)})`
                            : `Cobro ${coveringPayday.label} insuficiente`}
                        </span>
                      </>
                    ) : coverage?.needsPriorReserve ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className={coverage.coveredInFull ? 'text-slate-400' : 'text-amber-400'}>
                          {coverage.coveredInFull
                            ? 'Cubrir con saldo actual'
                            : 'Sin cobro previo suficiente'}
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 ml-auto">
                  <div className="text-right">
                    <div className="font-mono tabular-nums text-sm font-semibold text-slate-100">
                      -{formatMoney(inst.nativeAmount, inst.currency)}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate max-w-[140px]">
                      {inst.currency === 'VES'
                        ? `≈ ${formatMoney(inst.amount, 'USD')} · ${getAccountName(inst.linkedAccountId)}`
                        : getAccountName(inst.linkedAccountId)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPayInstallment(inst.debtId, inst.nativeAmount)}
                    aria-label={`Pagar cuota ${inst.installmentNumber} de ${inst.debtTitle}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-salda-surface-hover hover:bg-salda-accent-deep hover:text-salda-accent border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Pagar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.section>
  );
};
