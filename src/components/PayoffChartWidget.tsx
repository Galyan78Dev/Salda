import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CalendarCheck, SlidersHorizontal, TrendingDown } from 'lucide-react';
import type { DebtItem, PayoffStrategy } from '../types/finance';
import { getDebtCurrency, simulateDebtPayoff, toUsdBalance } from '../utils/debtEngine';
import { formatMoney, formatMonthYear, getProviderLabel } from '../utils/formatters';

interface PayoffChartWidgetProps {
  debts: DebtItem[];
  exchangeRate?: number;
  monthlyExtraBudget: number;
  strategy: PayoffStrategy;
  todayStr: string;
  onUpdateSimulation: (extraBudget: number, strategy: PayoffStrategy) => void;
}

export const PayoffChartWidget: React.FC<PayoffChartWidgetProps> = ({
  debts,
  exchangeRate = 52,
  monthlyExtraBudget,
  strategy,
  todayStr,
  onUpdateSimulation,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const sim = useMemo(
    () => simulateDebtPayoff(debts, monthlyExtraBudget, strategy, todayStr, exchangeRate),
    [debts, monthlyExtraBudget, strategy, todayStr, exchangeRate]
  );

  const providerBreakdown = useMemo(() => {
    const active = debts.filter((d) => d.status === 'activa' && d.remainingAmount > 0);
    const total = active.reduce(
      (s, d) => s + toUsdBalance(d.remainingAmount, getDebtCurrency(d), exchangeRate),
      0
    );
    const byProvider = new Map<string, { label: string; amount: number; color: string }>();

    const palette: Record<string, string> = {
      cashea: '#10B981',
      krece: '#38BDF8',
      ubii: '#F59E0B',
      tarjeta_credito: '#F43F5E',
      prestamo: '#A78BFA',
      otro: '#94A3B8',
    };

    for (const d of active) {
      const bucketKey = d.customProviderId ? `custom:${d.customProviderId}` : d.provider;
      const bucketLabel = d.customProviderName || getProviderLabel(d.provider);
      const bucketColor = d.customProviderColor || palette[d.provider] || '#94A3B8';
      const prev = byProvider.get(bucketKey);
      const usdAmount = toUsdBalance(d.remainingAmount, getDebtCurrency(d), exchangeRate);
      const nextAmt = (prev?.amount ?? 0) + usdAmount;
      byProvider.set(bucketKey, {
        label: bucketLabel,
        amount: nextAmt,
        color: bucketColor,
      });
    }

    return Array.from(byProvider.entries())
      .map(([key, item]) => ({
        key,
        ...item,
        percent: total > 0 ? Math.round((item.amount / total) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }, [debts, exchangeRate]);

  const points = sim.timeline;
  const maxVal = Math.max(
    100,
    ...points.map((p) => Math.max(p.remainingTotal, p.baselineRemaining))
  );

  const svgWidth = 640;
  const svgHeight = 220;
  const padLeft = 48;
  const padRight = 18;
  const padTop = 16;
  const padBottom = 32;
  const chartW = svgWidth - padLeft - padRight;
  const chartH = svgHeight - padTop - padBottom;

  const getX = (idx: number) => {
    if (points.length <= 1) return padLeft;
    return padLeft + (idx / (points.length - 1)) * chartW;
  };

  const getY = (val: number) => {
    return padTop + chartH - (Math.max(0, val) / maxVal) * chartH;
  };

  const accelPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.remainingTotal).toFixed(1)}`)
    .join(' ');

  const accelArea =
    points.length > 0
      ? `${accelPath} L ${getX(points.length - 1).toFixed(1)} ${(padTop + chartH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + chartH).toFixed(1)} Z`
      : '';

  const baselinePath = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(p.baselineRemaining).toFixed(1)}`
    )
    .join(' ');

  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : points[points.length - 1];

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 flex flex-col gap-5"
      aria-label="Proyección y Gráficos de Progreso"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100">
            Proyección hasta Deuda Cero
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1">
            <span>Fecha estimada: {sim.totalCurrentDebt <= 0 ? '¡Hoy libre de deudas!' : formatMonthYear(sim.debtFreeDate)}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{sim.monthsToDebtFree} {sim.monthsToDebtFree === 1 ? 'mes' : 'meses'}</span>
            {sim.monthsSaved > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-400 font-medium">
                  Ahorras {sim.monthsSaved} {sim.monthsSaved === 1 ? 'mes' : 'meses'} y {formatMoney(sim.interestSaved)} en intereses
                </span>
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto items-center gap-1 p-1 bg-salda-bg border border-white/[0.06] rounded-xl">
          <button
            type="button"
            onClick={() => onUpdateSimulation(monthlyExtraBudget, 'avalancha')}
            className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium rounded-lg transition-colors text-center leading-tight sm:whitespace-nowrap ${
              strategy === 'avalancha'
                ? 'bg-[#22261E] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Avalancha (Mayor tasa)
          </button>
          <button
            type="button"
            onClick={() => onUpdateSimulation(monthlyExtraBudget, 'bola_de_nieve')}
            className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-medium rounded-lg transition-colors text-center leading-tight sm:whitespace-nowrap ${
              strategy === 'bola_de_nieve'
                ? 'bg-[#22261E] text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Bola de Nieve (Menor saldo)
          </button>
        </div>
      </div>

      {/* Extra budget simulator control */}
      <div className="flex flex-wrap items-center justify-between gap-4 py-3 border-y border-white/[0.06]">
        <div className="flex items-center gap-3 min-w-[240px] flex-1">
          <SlidersHorizontal className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="flex-1">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <label htmlFor="extra-budget-slider" className="text-slate-300 font-medium">
                Abono extra mensual para acelerar
              </label>
              <span className="font-mono tabular-nums text-emerald-400 font-semibold">
                +{formatMoney(monthlyExtraBudget)} / mes
              </span>
            </div>
            <input
              id="extra-budget-slider"
              type="range"
              min={0}
              max={500}
              step={10}
              value={monthlyExtraBudget}
              onChange={(e) => onUpdateSimulation(Number(e.target.value), strategy)}
              className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
            />
          </div>
        </div>

        <div className="flex items-center gap-6 text-xs">
          <div>
            <div className="text-slate-400">Cuota base mensual</div>
            <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
              {formatMoney(sim.monthlyCommitted)}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Interés proyectado</div>
            <div className="font-mono tabular-nums text-sm font-semibold text-amber-400 mt-0.5">
              {formatMoney(sim.totalInterestProjected)}
            </div>
          </div>
        </div>
      </div>

      {/* SVG Projection Chart */}
      {sim.totalCurrentDebt <= 0 ? (
        <div className="py-10 text-center space-y-2">
          <CalendarCheck className="w-8 h-8 text-emerald-400 mx-auto" />
          <p className="text-sm font-medium text-slate-200">
            No tienes deudas activas pendientes.
          </p>
          <p className="text-xs text-slate-400">
            Registra una compra de Cashea, Krece o tarjeta para visualizar tu proyección.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" />
                Plan actual ({strategy === 'avalancha' ? 'Avalancha' : 'Bola de Nieve'})
              </span>
              {monthlyExtraBudget > 0 && (
                <span className="inline-flex items-center gap-1.5 text-slate-400">
                  <span className="w-2.5 h-0.5 bg-slate-500 inline-block border-b border-dashed border-slate-400" />
                  Sin abono extra
                </span>
              )}
            </div>
            {activePoint && (
              <div className="font-mono tabular-nums text-slate-200">
                {activePoint.monthLabel}: {formatMoney(activePoint.remainingTotal)} restante
              </div>
            )}
          </div>

          <div className="w-full overflow-hidden">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="w-full h-52 select-none"
              role="img"
              aria-label="Gráfico de reducción de deuda mes a mes"
            >
              <defs>
                <linearGradient id="saldaAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const val = maxVal * ratio;
                const y = getY(val);
                return (
                  <g key={ratio}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke="rgba(255,255,255,0.06)"
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-500 text-[10px] font-mono"
                    >
                      ${Math.round(val)}
                    </text>
                  </g>
                );
              })}

              {monthlyExtraBudget > 0 && points.length > 1 && (
                <path
                  d={baselinePath}
                  fill="none"
                  stroke="#64748B"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
              )}

              {points.length > 1 && <path d={accelArea} fill="url(#saldaAreaGrad)" />}
              {points.length > 1 && (
                <path
                  d={accelPath}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {points.map((p, idx) => {
                const x = getX(idx);
                const y = getY(p.remainingTotal);
                const showLabel =
                  idx === 0 ||
                  idx === points.length - 1 ||
                  (points.length <= 8 ? true : idx % Math.ceil(points.length / 6) === 0);

                return (
                  <g
                    key={p.monthIndex}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={x - 14}
                      y={padTop}
                      width={28}
                      height={chartH}
                      fill="transparent"
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={hoveredIdx === idx ? 4.5 : 2.5}
                      fill={hoveredIdx === idx ? '#34D399' : '#10B981'}
                    />
                    {showLabel && (
                      <text
                        x={x}
                        y={svgHeight - 8}
                        textAnchor="middle"
                        className="fill-slate-400 text-[10px] font-mono"
                      >
                        {p.monthLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}

      {/* Breakdown by financing method */}
      {providerBreakdown.length > 0 && (
        <div className="pt-3 border-t border-white/[0.06] space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
              <TrendingDown className="w-3.5 h-3.5 text-emerald-400" />
              Distribución por método de financiamiento
            </span>
            <span className="font-mono tabular-nums">100% saldo activo</span>
          </div>

          <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-900">
            {providerBreakdown.map((item) => (
              <div
                key={item.key}
                style={{
                  width: `${Math.max(4, item.percent)}%`,
                  backgroundColor: item.color,
                }}
                title={`${item.label}: ${formatMoney(item.amount)} (${item.percent}%)`}
              />
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {providerBreakdown.map((item) => (
              <div key={item.key} className="text-xs">
                <div className="flex items-center gap-1.5 text-slate-400">
                  <span
                    className="w-2 h-2 rounded-xs shrink-0"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="truncate">{item.label}</span>
                </div>
                <div className="font-mono tabular-nums text-slate-200 font-medium mt-0.5">
                  {formatMoney(item.amount)} ({item.percent}%)
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.section>
  );
};
