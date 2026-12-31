import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Bot, Send, RefreshCw, AlertCircle, Bell, Zap, CheckCircle2 } from 'lucide-react';
import type {
  AiAnalysisResponse,
  DebtItem,
  FinancialAccount,
  PaydaySchedule,
  PayoffStrategy,
} from '../types/finance';
import { getDebtCurrency, resolveAiPlanActions } from '../utils/debtEngine';
import { formatMoney, formatShortDate } from '../utils/formatters';

interface AiAdvisorWidgetProps {
  debts: DebtItem[];
  accounts: FinancialAccount[];
  paydays: PaydaySchedule[];
  strategy: PayoffStrategy;
  monthlyExtraBudget: number;
  alertDaysBefore: number;
  exchangeRate?: number;
  todayStr: string;
  onPayInstallment?: (debtId: string, amountNative: number) => void | Promise<void>;
}

export const AiAdvisorWidget: React.FC<AiAdvisorWidgetProps> = ({
  debts,
  accounts,
  paydays,
  strategy,
  monthlyExtraBudget,
  alertDaysBefore,
  exchangeRate = 52,
  todayStr,
  onPayInstallment,
}) => {
  const [analysis, setAnalysis] = useState<AiAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [executedIndices, setExecutedIndices] = useState<number[]>([]);
  const [executingAll, setExecutingAll] = useState(false);
  const [confirmBatchOpen, setConfirmBatchOpen] = useState(false);

  const [question, setQuestion] = useState('');
  const [askAnswer, setAskAnswer] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const resolvedActions = useMemo(
    () =>
      analysis
        ? resolveAiPlanActions(analysis.reminders || [], debts, accounts, exchangeRate)
        : [],
    [analysis, debts, accounts, exchangeRate]
  );

  const pendingActions = useMemo(
    () => resolvedActions.filter((a) => !executedIndices.includes(a.reminderIndex)),
    [resolvedActions, executedIndices]
  );

  const handleAnalyze = async () => {
    setLoading(true);
    setErrorMsg(null);
    setExecutedIndices([]);
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          debts: debts.map((d) => ({
            id: d.id,
            title: d.title,
            provider: d.customProviderName || d.provider,
            currency: getDebtCurrency(d),
            remainingAmount: d.remainingAmount,
            installmentAmount: d.installmentAmount,
            interestRateApr: d.interestRateApr,
            nextDueDate: d.nextDueDate,
            linkedAccountId: d.linkedAccountId,
            status: d.status,
          })),
          accounts: accounts.map((a) => ({
            id: a.id,
            name: a.name,
            kind: a.kind,
            currency: a.currency,
            balance: a.balance,
            creditLimit: a.creditLimit,
          })),
          paydays,
          strategy,
          monthlyExtraBudget,
          alertDaysBefore,
          exchangeRate,
          today: todayStr,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo obtener el análisis de IA.');
        return;
      }
      setAnalysis(data as AiAnalysisResponse);
    } catch {
      setErrorMsg('Error de conexión con el servidor de IA.');
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteSingle = async (idx: number) => {
    const action = resolvedActions.find((a) => a.reminderIndex === idx);
    if (!action || !onPayInstallment || executedIndices.includes(idx)) return;
    await onPayInstallment(action.debt.id, action.nativeAmount);
    setExecutedIndices((prev) => [...prev, idx]);
  };

  const handleExecuteAll = async () => {
    if (!onPayInstallment || pendingActions.length === 0) return;
    setConfirmBatchOpen(false);
    setExecutingAll(true);
    try {
      for (const action of pendingActions) {
        await onPayInstallment(action.debt.id, action.nativeAmount);
        setExecutedIndices((prev) =>
          prev.includes(action.reminderIndex) ? prev : [...prev, action.reminderIndex]
        );
      }
    } finally {
      setExecutingAll(false);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    setAskError(null);
    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          context: {
            today: todayStr,
            debts: debts.map((d) => ({
              title: d.title,
              provider: d.provider,
              remainingAmount: d.remainingAmount,
              installmentAmount: d.installmentAmount,
              interestRateApr: d.interestRateApr,
              nextDueDate: d.nextDueDate,
              status: d.status,
            })),
            accounts: accounts.map((a) => ({
              name: a.name,
              kind: a.kind,
              balance: a.balance,
              creditLimit: a.creditLimit,
            })),
            paydays: paydays.map((p) => ({
              label: p.label,
              amount: p.amount,
              frequency: p.frequency,
              dayOne: p.dayOne,
              dayTwo: p.dayTwo,
            })),
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAskError(data.error || 'No se pudo responder la consulta.');
        return;
      }
      setAskAnswer(data.answer);
      setQuestion('');
    } catch {
      setAskError('No se pudo conectar con el asistente.');
    } finally {
      setAsking(false);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 flex flex-col gap-4"
      aria-label="Asistente IA y Recordatorios"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <Bot className="w-5 h-5 text-salda-accent" />
            Asistente IA y Recordatorios
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Plan automático de pagos, orden óptimo y alertas sincronizadas con tus cobros.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAnalyze}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-salda-accent hover:bg-salda-accent-hover disabled:opacity-60 text-salda-accent-ink text-xs font-bold transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Analizando...' : analysis ? 'Actualizar plan IA' : 'Analizar con IA'}
        </button>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-3 rounded-lg bg-rose-950/40 border border-rose-500/30 text-xs text-rose-200"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!analysis && !loading && !errorMsg && (
        <div className="py-5 border-y border-white/[0.06] text-xs text-slate-400 leading-relaxed">
          Presiona <strong className="text-slate-200 font-medium">Analizar con IA</strong> para que el asistente evalúe tus cuotas de Cashea, Krece, UBII y tarjetas contra tus próximos cobros y genere recordatorios automáticos para evitar moras.
        </div>
      )}

      {loading && (
        <div className="space-y-2.5 py-3">
          <div className="h-3.5 bg-slate-800/80 rounded w-3/4 animate-pulse" />
          <div className="h-3.5 bg-slate-800/80 rounded w-full animate-pulse" />
          <div className="h-3.5 bg-slate-800/80 rounded w-2/3 animate-pulse" />
        </div>
      )}

      {analysis && !loading && (
        <div className="space-y-4 border-t border-white/[0.06] pt-4">
          <p className="text-sm text-slate-200 leading-relaxed">{analysis.summary}</p>

          {analysis.recommendedOrder?.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-400">
                Orden recomendado de liquidación
              </div>
              <ol className="space-y-1 text-xs text-slate-200">
                {analysis.recommendedOrder.map((item, idx) => (
                  <li key={`${item}-${idx}`} className="flex items-center gap-2">
                    <span className="font-mono tabular-nums text-emerald-400 w-4">
                      {idx + 1}.
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {analysis.reminders?.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-slate-400">
                  Plan ejecutable en 1 toque
                </div>
                {onPayInstallment && pendingActions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmBatchOpen(true)}
                    disabled={executingAll}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-salda-accent hover:bg-salda-accent-hover disabled:opacity-60 text-salda-accent-ink text-[11px] font-bold transition-colors whitespace-nowrap"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    {executingAll
                      ? 'Ejecutando...'
                      : `Revisar y ejecutar (${pendingActions.length})`}
                  </button>
                )}
              </div>
              <div className="divide-y divide-white/[0.06]">
                {analysis.reminders.map((rem, idx) => {
                  const matched = resolvedActions.find((a) => a.reminderIndex === idx);
                  const isDone = executedIndices.includes(idx);
                  return (
                    <div key={`${rem.title}-${idx}`} className="py-2.5 flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <Bell
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            rem.urgency === 'alta'
                              ? 'text-rose-400'
                              : rem.urgency === 'media'
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                          }`}
                        />
                        <div className="min-w-0 flex-1 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium text-slate-100">{rem.title}</span>
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span className="font-mono tabular-nums text-slate-400">
                              {rem.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(rem.dueDate)
                                ? formatShortDate(rem.dueDate)
                                : rem.dueDate}
                            </span>
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span
                              className={
                                rem.urgency === 'alta'
                                  ? 'text-rose-400'
                                  : rem.urgency === 'media'
                                    ? 'text-amber-400'
                                    : 'text-emerald-400'
                              }
                            >
                              Prioridad {rem.urgency}
                            </span>
                          </div>
                          <p className="text-slate-400 mt-0.5">{rem.advice}</p>
                        </div>
                      </div>

                      {onPayInstallment && matched && (
                        <div className="shrink-0">
                          {isDone ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-300">
                              <CheckCircle2 className="w-3 h-3" />
                              Ejecutado
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleExecuteSingle(idx)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-salda-surface-hover hover:bg-salda-accent-deep border border-white/[0.08] text-[11px] font-semibold text-salda-accent transition-colors whitespace-nowrap"
                            >
                              <Zap className="w-3 h-3" />
                              Pagar {formatMoney(matched.nativeAmount, getDebtCurrency(matched.debt))}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {analysis.actionTips?.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
              <div className="text-xs font-medium text-slate-400">Acciones clave</div>
              <ul className="space-y-1 text-xs text-slate-300 list-disc list-inside">
                {analysis.actionTips.map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Quick Ask Form */}
      <form onSubmit={handleAsk} className="pt-2 border-t border-white/[0.06] space-y-2">
        <label htmlFor="ai-question-input" className="block text-xs font-medium text-slate-400">
          Consulta rápida al asesor
        </label>
        <div className="flex items-center gap-2">
          <input
            id="ai-question-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ej: ¿Qué pago primero con la quincena del 15?"
            className="flex-1 min-w-0 bg-salda-bg border border-white/[0.08] focus:border-salda-accent rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 outline-none"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            aria-label="Enviar consulta a IA"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-salda-surface-hover hover:bg-salda-surface-strong disabled:opacity-50 text-xs font-medium text-slate-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            {asking ? 'Enviando' : 'Preguntar'}
          </button>
        </div>
        {askError && <p className="text-xs text-rose-400">{askError}</p>}
        {askAnswer && (
          <div className="p-3 rounded-lg bg-salda-bg border border-white/[0.06] text-xs text-slate-200 leading-relaxed">
            {askAnswer}
          </div>
        )}
      </form>

      {confirmBatchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar pagos sugeridos por IA"
          onClick={() => setConfirmBatchOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-salda-surface border border-white/[0.1] p-5 space-y-4"
          >
            <div className="space-y-1">
              <h3 className="font-display text-base font-bold text-white">
                Confirmar pagos del plan ({pendingActions.length})
              </h3>
              <p className="text-xs text-slate-400">
                Revisa qué deuda se abonará y desde qué cuenta saldrá cada pago.
              </p>
            </div>
            <ul className="divide-y divide-white/[0.06] max-h-60 overflow-y-auto">
              {pendingActions.map((act) => {
                const linkedAcc = accounts.find((a) => a.id === act.debt.linkedAccountId);
                const sourceLabel =
                  linkedAcc && linkedAcc.kind !== 'tarjeta_credito'
                    ? linkedAcc.name
                    : 'Sin cuenta automática';
                return (
                  <li key={act.reminderIndex} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-100 truncate">{act.debt.title}</div>
                      <div className="text-[11px] text-slate-400 truncate">Origen: {sourceLabel}</div>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-salda-accent shrink-0">
                      {formatMoney(act.nativeAmount, getDebtCurrency(act.debt))}
                    </span>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmBatchOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleExecuteAll()}
                className="px-4 py-2 rounded-xl bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold"
              >
                Confirmar y aplicar
              </button>
            </div>
          </div>
        </div>
      )}
    </motion.section>
  );
};
