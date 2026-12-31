import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import type { DebtItem, FinancialAccount, PayoffStrategy } from '../types/finance';
import {
  computeNetLiquiditySummary,
  generatePendingInstallments,
  simulateDebtPayoff,
} from '../utils/debtEngine';
import { formatMoney, formatMonthYear, formatShortDate } from '../utils/formatters';

interface KpiStripWidgetProps {
  debts: DebtItem[];
  accounts: FinancialAccount[];
  exchangeRate?: number;
  monthlyExtraBudget: number;
  strategy: PayoffStrategy;
  alertDaysBefore: number;
  todayStr: string;
}

export const KpiStripWidget: React.FC<KpiStripWidgetProps> = ({
  debts,
  accounts,
  exchangeRate = 52,
  monthlyExtraBudget,
  strategy,
  alertDaysBefore,
  todayStr,
}) => {
  const summary = useMemo(
    () => computeNetLiquiditySummary(accounts, debts, exchangeRate),
    [accounts, debts, exchangeRate]
  );

  const sim = useMemo(
    () => simulateDebtPayoff(debts, monthlyExtraBudget, strategy, todayStr, exchangeRate),
    [debts, monthlyExtraBudget, strategy, todayStr, exchangeRate]
  );

  const nextInstallment = useMemo(
    () =>
      generatePendingInstallments(debts, todayStr, alertDaysBefore, accounts, exchangeRate)[0] ??
      null,
    [debts, todayStr, alertDaysBefore, accounts, exchangeRate]
  );

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      aria-label="Resumen Ejecutivo y Fecha Cero"
    >
      <div className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">Deuda total activa</span>
        <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100">
          {formatMoney(summary.totalTrackedDebt)}
        </div>
        <div className="text-xs text-slate-400">
          Progreso pagado:{' '}
          <span className="font-mono tabular-nums text-emerald-400 font-medium">
            {summary.overallProgressPercent}%
          </span>
        </div>
      </div>

      <div className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">Tiempo para saldar todo</span>
        <div className="font-mono tabular-nums text-2xl font-semibold text-emerald-400">
          {sim.totalCurrentDebt <= 0
            ? '0 meses'
            : `${sim.monthsToDebtFree} ${sim.monthsToDebtFree === 1 ? 'mes' : 'meses'}`}
        </div>
        <div className="text-xs text-slate-400">
          {sim.totalCurrentDebt <= 0
            ? 'Todas tus deudas saldadas'
            : `Meta: ${formatMonthYear(sim.debtFreeDate)}`}
        </div>
      </div>

      <div className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">Liquidez en cuentas</span>
        <div className="font-mono tabular-nums text-2xl font-semibold text-slate-100">
          {formatMoney(summary.totalLiquid)}
        </div>
        <div className="text-xs text-slate-400">
          Uso tarjetas:{' '}
          <span className="font-mono tabular-nums text-slate-200">
            {summary.cardUtilizationPercent}%
          </span>
        </div>
      </div>

      <div className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 flex flex-col justify-between gap-2">
        <span className="text-xs font-medium text-slate-400">Próxima cuota</span>
        {nextInstallment ? (
          <>
            <div className="font-mono tabular-nums text-2xl font-semibold text-amber-400">
              {nextInstallment.currency === 'VES'
                ? formatMoney(nextInstallment.nativeAmount, 'VES')
                : formatMoney(nextInstallment.amount)}
            </div>
            <div className="text-xs text-slate-400 truncate">
              {formatShortDate(nextInstallment.dueDate)} · {nextInstallment.debtTitle}
              {nextInstallment.currency === 'VES'
                ? ` (≈ ${formatMoney(nextInstallment.amount)})`
                : ''}
            </div>
          </>
        ) : (
          <>
            <div className="font-mono tabular-nums text-2xl font-semibold text-emerald-400">
              $0.00
            </div>
            <div className="text-xs text-slate-400">Sin cuotas pendientes</div>
          </>
        )}
      </div>
    </motion.section>
  );
};
