import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Banknote,
  CalendarClock,
  CheckCircle2,
  Flag,
  HelpCircle,
  Info,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { FinancialAccount, SavingsGoal, SavingsGoalStatus } from '../types/finance';
import { computeGoalProgress } from '../utils/budgetGoalsEngine';
import { formatDisplayMoney, formatShortDate } from '../utils/formatters';

interface SavingsGoalsViewProps {
  goals: SavingsGoal[];
  accounts: FinancialAccount[];
  todayStr: string;
  currency: 'USD' | 'VES';
  exchangeRate: number;
  masked: boolean;
  externalCreateTrigger?: number;
  onBackHome: () => void;
  onSaveGoal: (goal: Omit<SavingsGoal, 'id' | 'userId'>, existingId?: string) => void;
  onDeleteGoal: (goalId: string) => void;
  onContributeGoal: (params: {
    goalId: string;
    amount: number;
    currency: 'USD' | 'VES';
    operation: 'deposito' | 'retiro';
    accountId?: string;
  }) => void;
  onMarkFulfilled: (goalId: string) => void;
}

function CircularProgressRing({
  percent,
  kind,
}: {
  percent: number;
  kind: 'emergencia' | 'generales';
}) {
  const size = 84;
  const strokeWidth = 7;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percent));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;
  const completed = clamped >= 100;

  return (
    <div className="relative w-[84px] h-[84px] mx-auto flex items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--salda-accent-ring-soft)"
          strokeWidth={strokeWidth}
        />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={completed ? 'var(--salda-success)' : 'var(--salda-accent)'}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-500"
          />
        )}
      </svg>
      <div
        className={`absolute inset-3 rounded-full flex items-center justify-center ${
          completed
            ? 'bg-emerald-500/15 text-emerald-300'
            : 'bg-salda-surface-selected text-salda-accent'
        }`}
      >
        {kind === 'emergencia' ? (
          <ShieldCheck className="w-6 h-6" />
        ) : (
          <Banknote className="w-6 h-6" />
        )}
      </div>
    </div>
  );
}

export const SavingsGoalsView: React.FC<SavingsGoalsViewProps> = ({
  goals,
  accounts,
  todayStr,
  currency,
  exchangeRate,
  masked,
  externalCreateTrigger = 0,
  onBackHome,
  onSaveGoal,
  onDeleteGoal,
  onContributeGoal,
  onMarkFulfilled,
}) => {
  const [activeGoalTab, setActiveGoalTab] = useState<SavingsGoalStatus>('activa');
  const [showHelp, setShowHelp] = useState(false);
  const [bucketInfoTip, setBucketInfoTip] = useState<string | null>(null);

  // Create / Edit Goal Modal
  const [goalFormOpen, setGoalFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [gTitle, setGTitle] = useState('');
  const [gTarget, setGTarget] = useState('');
  const [gSaved, setGSaved] = useState('0');
  const [gCurrency, setGCurrency] = useState<'USD' | 'VES'>('USD');
  const [gDeadline, setGDeadline] = useState('');
  const [gLinkedAcc, setGLinkedAcc] = useState('');
  const [gNotes, setGNotes] = useState('');
  const [gError, setGError] = useState<string | null>(null);

  // Deposit / Withdraw Modal (works for both AHORROS buckets and custom METAS)
  const [contribGoal, setContribGoal] = useState<SavingsGoal | null>(null);
  const [contribOp, setContribOp] = useState<'deposito' | 'retiro'>('deposito');
  const [contribAmount, setContribAmount] = useState('');
  const [contribCurr, setContribCurr] = useState<'USD' | 'VES'>('USD');
  const [contribAccId, setContribAccId] = useState('');
  const [contribError, setContribError] = useState<string | null>(null);

  React.useEffect(() => {
    if (externalCreateTrigger > 0) {
      openCreateGoalModal();
    }
  }, [externalCreateTrigger]);

  const emergencyBucket = useMemo(
    () =>
      goals.find((g) => g.kind === 'emergencia') ?? {
        id: 'goal-emergencia',
        userId: 'demo-user',
        title: 'Fondo de Emergencia',
        kind: 'emergencia' as const,
        targetAmount: 50,
        savedAmount: 0,
        currency: 'USD' as const,
        status: 'activa' as const,
      },
    [goals]
  );

  const generalBucket = useMemo(
    () =>
      goals.find((g) => g.kind === 'generales') ?? {
        id: 'goal-generales',
        userId: 'demo-user',
        title: 'Ahorros Generales',
        kind: 'generales' as const,
        targetAmount: 400,
        savedAmount: 145.02,
        currency: 'USD' as const,
        status: 'activa' as const,
      },
    [goals]
  );

  const customGoals = useMemo(
    () => goals.filter((g) => g.kind === 'meta'),
    [goals]
  );

  const filteredCustomGoals = useMemo(
    () =>
      customGoals.filter((g) => {
        const info = computeGoalProgress(g, todayStr, exchangeRate);
        return info.derivedStatus === activeGoalTab;
      }),
    [customGoals, activeGoalTab, todayStr, exchangeRate]
  );

  const fmt = (usd: number) =>
    formatDisplayMoney(usd, { currency, exchangeRate, masked });

  const openCreateGoalModal = (goal?: SavingsGoal) => {
    setEditingGoal(goal ?? null);
    setGTitle(goal ? goal.title : '');
    setGTarget(goal ? String(goal.targetAmount) : '');
    setGSaved(goal ? String(goal.savedAmount) : '0');
    setGCurrency(goal ? goal.currency : 'USD');
    setGDeadline(goal?.deadlineDate ?? '');
    setGLinkedAcc(goal?.linkedAccountId ?? '');
    setGNotes(goal?.notes ?? '');
    setGError(null);
    setGoalFormOpen(true);
  };

  const openContributionModal = (goal: SavingsGoal, op: 'deposito' | 'retiro' = 'deposito') => {
    setContribGoal(goal);
    setContribOp(op);
    setContribAmount('');
    setContribCurr(goal.currency);
    setContribAccId(goal.linkedAccountId ?? '');
    setContribError(null);
  };

  const handleSubmitGoalForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = gTitle.trim();
    const targetNum = Number(gTarget);
    const savedNum = Math.max(0, Number(gSaved) || 0);
    if (!cleanTitle) {
      setGError('Escribe un título para tu meta.');
      return;
    }
    if (!Number.isFinite(targetNum) || targetNum <= 0) {
      setGError('El monto objetivo debe ser mayor a cero.');
      return;
    }

    const derivedStatus: SavingsGoalStatus =
      editingGoal?.status === 'cumplida'
        ? savedNum >= targetNum - 0.01
          ? 'cumplida'
          : 'activa'
        : savedNum >= targetNum - 0.01
          ? 'completada'
          : 'activa';

    onSaveGoal(
      {
        title: cleanTitle.slice(0, 80),
        kind: editingGoal?.kind ?? 'meta',
        targetAmount: targetNum,
        savedAmount: savedNum,
        currency: gCurrency,
        status: derivedStatus,
        deadlineDate: gDeadline || undefined,
        linkedAccountId: gLinkedAcc || undefined,
        notes: gNotes.trim() || undefined,
      },
      editingGoal?.id
    );
    setGoalFormOpen(false);
  };

  const handleSubmitContribution = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribGoal) return;
    const numericAmt = Number(contribAmount);
    if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
      setContribError('Ingresa un monto mayor a cero.');
      return;
    }
    onContributeGoal({
      goalId: contribGoal.id,
      amount: numericAmt,
      currency: contribCurr,
      operation: contribOp,
      accountId: contribAccId || undefined,
    });
    setContribGoal(null);
  };

  const renderBucketCard = (bucket: SavingsGoal, kind: 'emergencia' | 'generales') => {
    const info = computeGoalProgress(bucket, todayStr, exchangeRate);
    return (
      <div
        key={bucket.id}
        data-testid={`savings-bucket-${kind}`}
        onClick={() => openContributionModal(bucket, 'deposito')}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openContributionModal(bucket, 'deposito');
          }
        }}
        className="relative rounded-3xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] p-4 sm:p-5 flex flex-col items-center text-center gap-3 cursor-pointer transition-colors"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setBucketInfoTip((curr) => (curr === kind ? null : kind));
          }}
          aria-label={`Información de ${bucket.title}`}
          className="absolute top-3 right-3 w-7 h-7 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center transition-colors"
        >
          <Info className="w-4 h-4" />
        </button>

        <CircularProgressRing percent={info.percent} kind={kind} />

        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
            {bucket.title}
          </h3>
          <div className="font-mono tabular-nums text-xs sm:text-sm text-slate-400">
            {fmt(info.savedUsd)} / {fmt(info.targetUsd)}
          </div>
        </div>

        {bucketInfoTip === kind && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-xl bg-salda-bg border border-white/[0.1] p-2.5 text-[11px] text-slate-300 space-y-2 text-left"
          >
            <p>
              {kind === 'emergencia'
                ? 'Reserva rápida para imprevistos médicos o del hogar.'
                : 'Ahorro flexible para compras futuras o tranquilidad.'}
            </p>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => openCreateGoalModal(bucket)}
                className="text-salda-accent font-semibold hover:underline"
              >
                Editar tope
              </button>
              <button
                type="button"
                onClick={() => openContributionModal(bucket, 'deposito')}
                className="text-white font-semibold hover:underline"
              >
                + Abonar
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      aria-label="Metas y Ahorros"
      className="space-y-6 max-w-4xl mx-auto"
    >
      {/* Top Header matching Screenshot 1 */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          aria-label="Volver a Inicio"
          className="w-10 h-10 rounded-full bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center text-slate-200 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <h1 className="font-display text-lg sm:text-xl font-bold text-white tracking-tight">
          Metas y Ahorros
        </h1>

        <button
          type="button"
          onClick={() => setShowHelp((prev) => !prev)}
          aria-label="Ayuda sobre metas y ahorros"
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
            <span className="font-semibold text-salda-accent-hover">Ahorros y Metas:</span>{' '}
            Toca Fondo de Emergencia o Ahorros Generales para abonar, retirar o ajustar tu objetivo. Crea metas con fecha límite en la sección inferior y márcalas como cumplidas al lograrlas.
          </div>
          <button
            type="button"
            onClick={() => setShowHelp(false)}
            aria-label="Cerrar ayuda"
            className="text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* AHORROS Section */}
      <div className="space-y-3">
        <div className="text-xs font-semibold tracking-wider text-slate-400 uppercase px-1">
          Ahorros
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          {renderBucketCard(emergencyBucket, 'emergencia')}
          {renderBucketCard(generalBucket, 'generales')}
        </div>
      </div>

      {/* METAS Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
            Metas
          </div>
          <button
            type="button"
            onClick={() => openCreateGoalModal()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Nueva meta
          </button>
        </div>

        {/* 3-Tab Segmented Pill matching Screenshot 1 */}
        <div
          role="tablist"
          aria-label="Estado de metas"
          className="rounded-full bg-salda-surface border border-white/[0.08] p-1 grid grid-cols-3 gap-1"
        >
          {(
            [
              { id: 'activa', label: 'Activas' },
              { id: 'completada', label: 'Completadas' },
              { id: 'cumplida', label: 'Cumplidas' },
            ] as const
          ).map((tab) => {
            const selected = activeGoalTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveGoalTab(tab.id)}
                className={`py-2 rounded-full text-xs sm:text-sm font-semibold transition-colors ${
                  selected
                    ? 'bg-salda-surface-strong text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {filteredCustomGoals.length === 0 ? (
          <div
            data-testid="goals-empty-card"
            className="rounded-3xl bg-salda-surface border border-white/[0.08] px-6 py-10 text-center space-y-3"
          >
            <div className="w-11 h-11 rounded-full bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center mx-auto text-slate-300">
              <Flag className="w-5 h-5" />
            </div>
            <div className="text-base sm:text-lg font-bold text-white">
              {activeGoalTab === 'activa'
                ? 'Sin metas activas'
                : activeGoalTab === 'completada'
                  ? 'Sin metas completadas'
                  : 'Sin metas cumplidas'}
            </div>
            <p className="text-xs sm:text-sm text-slate-400 max-w-xs mx-auto leading-relaxed">
              Crea una meta para ahorrar con un objetivo y un plazo concretos.
            </p>
            {activeGoalTab === 'activa' && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => openCreateGoalModal()}
                  className="px-5 py-2 rounded-full bg-salda-surface-hover hover:bg-salda-accent-deep border border-white/[0.08] text-xs font-semibold text-salda-accent transition-colors"
                >
                  + Crear primera meta
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredCustomGoals.map((goal) => {
              const info = computeGoalProgress(goal, todayStr, exchangeRate);
              const linkedAcc = accounts.find((a) => a.id === goal.linkedAccountId);
              return (
                <div
                  key={goal.id}
                  data-testid={`goal-card-${goal.id}`}
                  className="rounded-2xl bg-salda-surface border border-white/[0.08] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-white truncate">{goal.title}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            info.derivedStatus === 'cumplida'
                              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                              : info.derivedStatus === 'completada'
                                ? 'bg-salda-accent/15 text-salda-accent-hover border border-salda-accent/30'
                                : 'bg-white/[0.06] text-slate-300'
                          }`}
                        >
                          {info.percent}%
                        </span>
                      </div>

                      <div className="text-xs text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono tabular-nums text-slate-200 font-semibold">
                          {fmt(info.savedUsd)} / {fmt(info.targetUsd)}
                        </span>
                        {goal.deadlineDate && (
                          <span className="inline-flex items-center gap-1">
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <CalendarClock className="w-3.5 h-3.5 text-slate-400" />
                            Plazo {formatShortDate(goal.deadlineDate)}
                            {info.daysLeft !== null && info.daysLeft >= 0
                              ? ` (${info.daysLeft}d)`
                              : info.daysLeft !== null
                                ? ' (plazo vencido)'
                                : ''}
                          </span>
                        )}
                        {linkedAcc && (
                          <span className="inline-flex items-center gap-1">
                            <span aria-hidden="true" className="text-slate-600">·</span>
                            <span>{linkedAcc.name}</span>
                          </span>
                        )}
                      </div>

                      {info.suggestedMonthlyUsd !== null && info.suggestedMonthlyUsd > 0 && (
                        <div className="text-[11px] text-salda-accent-hover/90 mt-1">
                          Ritmo sugerido: {fmt(info.suggestedMonthlyUsd)} / mes para llegar a tiempo
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {info.derivedStatus !== 'cumplida' && (
                        <>
                          <button
                            type="button"
                            onClick={() => openContributionModal(goal, 'deposito')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Abonar
                          </button>
                          {info.percent >= 100 && (
                            <button
                              type="button"
                              onClick={() => onMarkFulfilled(goal.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-emerald-300 text-xs font-semibold"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Cumplida
                            </button>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => openCreateGoalModal(goal)}
                        aria-label={`Editar meta ${goal.title}`}
                        className="w-8 h-8 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteGoal(goal.id)}
                        aria-label={`Eliminar meta ${goal.title}`}
                        className="w-8 h-8 rounded-full text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="h-2 w-full rounded-full bg-salda-bg overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        info.percent >= 100 ? 'bg-salda-accent' : 'bg-[#F07178]'
                      }`}
                      style={{ width: `${info.percent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create / Edit Goal Modal */}
      {goalFormOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="goal-modal-title"
        >
          <div className="w-full max-w-md bg-salda-surface border border-white/[0.1] rounded-3xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="goal-modal-title" className="text-lg font-bold text-white">
                  {editingGoal ? `Editar ${editingGoal.title}` : 'Nueva meta de ahorro'}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Define objetivo, moneda y plazo opcional.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGoalFormOpen(false)}
                aria-label="Cerrar formulario de meta"
                className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitGoalForm} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="goal-title-input" className="block text-xs font-medium text-slate-300">
                  Nombre de la meta
                </label>
                <input
                  id="goal-title-input"
                  type="text"
                  value={gTitle}
                  onChange={(e) => setGTitle(e.target.value)}
                  disabled={editingGoal?.kind === 'emergencia' || editingGoal?.kind === 'generales'}
                  placeholder="Ej: Laptop, Viaje, Cauchos..."
                  className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm text-white outline-none disabled:opacity-70"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="goal-target-input" className="block text-xs font-medium text-slate-300">
                    Objetivo ({gCurrency === 'VES' ? 'Bs.' : '$ USD'})
                  </label>
                  <input
                    id="goal-target-input"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={gTarget}
                    onChange={(e) => setGTarget(e.target.value)}
                    placeholder="300.00"
                    className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm font-mono text-white outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="goal-saved-input" className="block text-xs font-medium text-slate-300">
                    Ahorrado inicial
                  </label>
                  <input
                    id="goal-saved-input"
                    type="number"
                    step="0.01"
                    min="0"
                    value={gSaved}
                    onChange={(e) => setGSaved(e.target.value)}
                    className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm font-mono text-white outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-300">Moneda</span>
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-salda-bg border border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setGCurrency('USD')}
                      className={`py-1.5 rounded-lg text-xs font-semibold ${
                        gCurrency === 'USD' ? 'bg-salda-accent text-salda-accent-ink' : 'text-slate-400'
                      }`}
                    >
                      $ USD
                    </button>
                    <button
                      type="button"
                      onClick={() => setGCurrency('VES')}
                      className={`py-1.5 rounded-lg text-xs font-semibold ${
                        gCurrency === 'VES' ? 'bg-salda-accent text-salda-accent-ink' : 'text-slate-400'
                      }`}
                    >
                      Bs. VES
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="goal-deadline-input" className="block text-xs font-medium text-slate-300">
                    Fecha límite (opcional)
                  </label>
                  <input
                    id="goal-deadline-input"
                    type="date"
                    value={gDeadline}
                    onChange={(e) => setGDeadline(e.target.value)}
                    className="w-full bg-salda-bg border border-white/[0.1] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="goal-account-select" className="block text-xs font-medium text-slate-300">
                  Cuenta preferida (opcional)
                </label>
                <select
                  id="goal-account-select"
                  value={gLinkedAcc}
                  onChange={(e) => setGLinkedAcc(e.target.value)}
                  className="w-full bg-salda-bg border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white outline-none"
                >
                  <option value="">Sin cuenta vinculada (solo seguimiento)</option>
                  {accounts
                    .filter((a) => a.kind !== 'tarjeta_credito')
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                </select>
              </div>

              {gError && (
                <p role="alert" className="text-xs text-rose-400 font-medium">
                  {gError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setGoalFormOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
                >
                  Guardar meta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Abonar / Retirar Contribution Modal */}
      {contribGoal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="goal-contrib-title"
        >
          <div className="w-full max-w-md bg-salda-surface border border-white/[0.1] rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="goal-contrib-title" className="text-lg font-bold text-white">
                  {contribGoal.title}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Actual: {fmt(computeGoalProgress(contribGoal, todayStr, exchangeRate).savedUsd)} de{' '}
                  {fmt(computeGoalProgress(contribGoal, todayStr, exchangeRate).targetUsd)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setContribGoal(null)}
                aria-label="Cerrar movimiento de ahorro"
                className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitContribution} className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-salda-bg border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setContribOp('deposito')}
                  className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
                    contribOp === 'deposito'
                      ? 'bg-salda-accent text-salda-accent-ink'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  Abonar (+)
                </button>
                <button
                  type="button"
                  onClick={() => setContribOp('retiro')}
                  className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 ${
                    contribOp === 'retiro'
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Retirar (-)
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="contrib-amount-input" className="text-xs font-medium text-slate-300">
                    Monto ({contribCurr === 'VES' ? 'Bs.' : '$ USD'})
                  </label>
                  <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-salda-bg border border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setContribCurr('USD')}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        contribCurr === 'USD' ? 'bg-salda-accent text-salda-accent-ink' : 'text-slate-400'
                      }`}
                    >
                      $ USD
                    </button>
                    <button
                      type="button"
                      onClick={() => setContribCurr('VES')}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                        contribCurr === 'VES' ? 'bg-salda-accent text-salda-accent-ink' : 'text-slate-400'
                      }`}
                    >
                      Bs
                    </button>
                  </div>
                </div>
                <input
                  id="contrib-amount-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={contribAmount}
                  onChange={(e) => {
                    setContribAmount(e.target.value);
                    setContribError(null);
                  }}
                  placeholder="Ej: 25.00"
                  className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3.5 py-2.5 text-lg font-mono text-white outline-none"
                  autoFocus
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="contrib-account-select" className="block text-xs font-medium text-slate-300">
                  {contribOp === 'deposito' ? 'Descontar de cuenta (opcional)' : 'Devolver a cuenta (opcional)'}
                </label>
                <select
                  id="contrib-account-select"
                  value={contribAccId}
                  onChange={(e) => setContribAccId(e.target.value)}
                  className="w-full bg-salda-bg border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white outline-none"
                >
                  <option value="">Solo actualizar apartado sin tocar cuentas</option>
                  {accounts
                    .filter((a) => a.kind !== 'tarjeta_credito')
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.currency})
                      </option>
                    ))}
                </select>
              </div>

              {contribError && (
                <p role="alert" className="text-xs text-rose-400 font-medium">
                  {contribError}
                </p>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const target = contribGoal;
                    setContribGoal(null);
                    openCreateGoalModal(target);
                  }}
                  className="text-xs font-semibold text-slate-400 hover:text-salda-accent"
                >
                  Editar límite
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setContribGoal(null)}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold"
                  >
                    Confirmar
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.section>
  );
};
