import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CurrencyCode,
  ExchangeRates,
  FinancialAccount,
  PaymentFrequency,
  RecurringExpense,
} from '../types/finance';
import { parseLocalDate } from '../utils/debtEngine';
import {
  computeMonthlyRecurringTotalUsd,
  generateRecurringForMonth,
  RECURRING_CATEGORY_OPTIONS,
  RECURRING_PRESETS,
  type RecurringOccurrence,
} from '../utils/recurringEngine';
import { formatDisplayMoney, formatMoney, getFrequencyLabel } from '../utils/formatters';

interface RecurringExpensesViewProps {
  recurrings: RecurringExpense[];
  accounts: FinancialAccount[];
  todayStr: string;
  displayCurrency: CurrencyCode;
  exchangeRate: number;
  exchangeRates: ExchangeRates;
  masked: boolean;
  onBackHome: () => void;
  onSaveRecurring: (item: Omit<RecurringExpense, 'id' | 'userId'>, editId?: string) => void;
  onDeleteRecurring: (id: string) => void;
  onToggleActive: (item: RecurringExpense) => void;
  onPayOccurrence: (occ: RecurringOccurrence) => void;
}

export const RecurringExpensesView: React.FC<RecurringExpensesViewProps> = ({
  recurrings,
  accounts,
  todayStr,
  displayCurrency,
  exchangeRate,
  exchangeRates,
  masked,
  onBackHome,
  onSaveRecurring,
  onDeleteRecurring,
  onToggleActive,
  onPayOccurrence,
}) => {
  const todayDate = useMemo(() => parseLocalDate(todayStr), [todayStr]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(RECURRING_CATEGORY_OPTIONS[0]);
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [frequency, setFrequency] = useState<PaymentFrequency>('mensual');
  const [dueDay, setDueDay] = useState('5');
  const [dueDayTwo, setDueDayTwo] = useState('20');
  const [accountId, setAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const monthOccurrences = useMemo(
    () =>
      generateRecurringForMonth(
        recurrings,
        todayDate.getFullYear(),
        todayDate.getMonth(),
        todayStr,
        exchangeRate,
        exchangeRates
      ),
    [recurrings, todayDate, todayStr, exchangeRate, exchangeRates]
  );

  const monthlyTotalUsd = useMemo(
    () => computeMonthlyRecurringTotalUsd(recurrings, exchangeRate, exchangeRates),
    [recurrings, exchangeRate, exchangeRates]
  );

  const pendingThisMonthUsd = useMemo(
    () =>
      monthOccurrences
        .filter((o) => !o.isPaid)
        .reduce((sum, o) => sum + o.amountUsd, 0),
    [monthOccurrences]
  );

  const paidCount = useMemo(
    () => monthOccurrences.filter((o) => o.isPaid).length,
    [monthOccurrences]
  );
  const overdueCount = useMemo(
    () => monthOccurrences.filter((o) => o.isOverdue).length,
    [monthOccurrences]
  );

  const fmt = (usd: number) =>
    formatDisplayMoney(usd, {
      currency: displayCurrency,
      exchangeRate,
      rates: exchangeRates,
      masked,
    });

  const openCreateModal = (preset?: (typeof RECURRING_PRESETS)[number]) => {
    const defaultAcc = accounts.find((a) => a.kind !== 'tarjeta_credito') || accounts[0];
    setEditingId(null);
    setTitle(preset?.title ?? '');
    setCategory(preset?.category ?? RECURRING_CATEGORY_OPTIONS[0]);
    setAmount(preset ? String(preset.amount) : '');
    setCurrency(preset?.currency ?? 'USD');
    setFrequency('mensual');
    setDueDay(preset ? String(preset.dueDay) : '5');
    setDueDayTwo('20');
    setAccountId(defaultAcc?.id ?? '');
    setNotes('');
    setError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: RecurringExpense) => {
    setEditingId(item.id);
    setTitle(item.title);
    setCategory(item.category);
    setAmount(String(item.amount));
    setCurrency(item.currency);
    setFrequency(item.frequency);
    setDueDay(String(item.dueDay));
    setDueDayTwo(String(item.dueDayTwo ?? 20));
    setAccountId(item.accountId);
    setNotes(item.notes ?? '');
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const numAmount = Number(amount);
    const numDay = Math.min(frequency === 'semanal' ? 7 : 31, Math.max(1, Math.round(Number(dueDay) || 1)));
    const numDayTwo = Math.min(31, Math.max(1, Math.round(Number(dueDayTwo) || 20)));

    if (!cleanTitle) {
      setError('Escribe el nombre del gasto o suscripción.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Ingresa un monto mayor a cero.');
      return;
    }

    const existing = editingId ? recurrings.find((r) => r.id === editingId) : undefined;
    onSaveRecurring(
      {
        title: cleanTitle.slice(0, 80),
        category,
        amount: numAmount,
        currency,
        frequency,
        dueDay: numDay,
        ...(frequency === 'quincenal' ? { dueDayTwo: numDayTwo } : {}),
        accountId: accountId || accounts[0]?.id || '',
        active: existing ? existing.active : true,
        paidDates: existing?.paidDates ?? [],
        ...(notes.trim() ? { notes: notes.trim().slice(0, 200) } : {}),
      },
      editingId ?? undefined
    );
    setModalOpen(false);
  };

  const getNextOccurrence = (recurringId: string): RecurringOccurrence | null => {
    const items = monthOccurrences.filter((o) => o.recurringId === recurringId);
    return items.find((o) => !o.isPaid) ?? items[items.length - 1] ?? null;
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      aria-label="Gastos fijos y suscripciones recurrentes"
      className="space-y-5 max-w-4xl mx-auto"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackHome}
            aria-label="Volver a Inicio"
            className="w-10 h-10 rounded-full bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center text-slate-200 shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
              Recurrentes
            </h1>
            <p className="text-xs text-slate-400 leading-snug">
              Pagos fijos que alimentan tu calendario y presupuestos
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="recurring-add-btn"
          onClick={() => openCreateModal()}
          className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span className="hidden sm:inline">Nuevo gasto fijo</span>
          <span className="sm:hidden">Nuevo</span>
        </button>
      </div>

      {/* Summary Metrics Card */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="rounded-2xl bg-salda-surface border border-white/[0.08] p-3.5 sm:p-4">
          <div className="text-[11px] text-slate-400">Total fijo mensual</div>
          <div
            data-testid="recurring-total-monthly"
            className="font-mono tabular-nums text-base sm:text-xl font-bold text-white mt-1 truncate"
          >
            {fmt(monthlyTotalUsd)}
          </div>
        </div>
        <div className="rounded-2xl bg-salda-surface border border-white/[0.08] p-3.5 sm:p-4">
          <div className="text-[11px] text-slate-400">Pendientes mes</div>
          <div className="font-mono tabular-nums text-base sm:text-xl font-bold text-rose-400 mt-1 truncate">
            {fmt(pendingThisMonthUsd)}
          </div>
          {overdueCount > 0 && (
            <div className="text-[10px] font-semibold text-rose-300 mt-0.5">
              {overdueCount} vencid{overdueCount === 1 ? 'o' : 'os'}
            </div>
          )}
        </div>
        <div className="rounded-2xl bg-salda-surface border border-white/[0.08] p-3.5 sm:p-4">
          <div className="text-[11px] text-slate-400">Pagados este mes</div>
          <div className="font-mono tabular-nums text-base sm:text-xl font-bold text-salda-accent mt-1">
            {paidCount} / {monthOccurrences.length}
          </div>
        </div>
      </div>

      {/* Quick Presets Row */}
      <div className="space-y-2">
        <div className="text-xs font-medium text-slate-400 px-1">
          Plantillas rápidas
        </div>
        <div className="flex flex-wrap gap-2">
          {RECURRING_PRESETS.map((preset) => (
            <button
              key={preset.title}
              type="button"
              onClick={() => openCreateModal(preset)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-salda-surface hover:bg-[#1E2219] border border-white/[0.08] hover:border-salda-accent/40 text-xs text-slate-200 transition-colors"
            >
              <Plus className="w-3 h-3 text-salda-accent" />
              <span>{preset.title}</span>
              <span className="font-mono text-[10px] text-slate-400">
                {formatMoney(preset.amount, preset.currency)}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* List of Recurring Expenses */}
      {recurrings.length === 0 ? (
        <div className="rounded-3xl bg-salda-surface border border-white/[0.08] p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-salda-surface-hover border border-white/[0.08] flex items-center justify-center mx-auto text-salda-accent">
            <Repeat className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-white">Sin gastos recurrentes</h2>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Agrega alquiler, internet, teléfono o suscripciones para verlos automáticamente en tu calendario y presupuestos.
          </p>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="px-5 py-2.5 rounded-full bg-salda-accent text-salda-accent-ink text-xs font-bold"
          >
            Crear primer recurrente
          </button>
        </div>
      ) : (
        <div className="rounded-3xl bg-salda-surface border border-white/[0.08] divide-y divide-white/[0.06] overflow-hidden">
          {recurrings.map((item) => {
            const acc = accounts.find((a) => a.id === item.accountId);
            const occ = getNextOccurrence(item.id);
            const isOverdue = Boolean(occ?.isOverdue && item.active);
            const isPaid = Boolean(occ?.isPaid && item.active);

            const scheduleText =
              item.frequency === 'quincenal'
                ? `Días ${item.dueDay} y ${item.dueDayTwo ?? 30}`
                : item.frequency === 'semanal'
                  ? `Cada semana (día ${item.dueDay})`
                  : `Día ${item.dueDay} de cada mes`;

            return (
              <div
                key={item.id}
                data-testid={`recurring-row-${item.id}`}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !item.active ? 'opacity-55' : isOverdue ? 'bg-rose-950/15' : ''
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                      !item.active
                        ? 'bg-white/[0.04] border-white/[0.06] text-slate-500'
                        : isOverdue
                          ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                          : isPaid
                            ? 'bg-salda-accent/15 border-salda-accent/30 text-salda-accent'
                            : 'bg-[#1D2218] border-white/[0.08] text-salda-accent-hover'
                    }`}
                  >
                    <CalendarClock className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-white truncate">
                        {item.title}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/[0.05] text-[10px] font-medium text-slate-300">
                        {item.category}
                      </span>
                      {!item.active && (
                        <span className="px-2 py-0.5 rounded-full bg-slate-700/50 text-[10px] font-medium text-slate-300">
                          Pausado
                        </span>
                      )}
                      {isOverdue && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/35 text-[10px] font-bold text-rose-300">
                          <AlertTriangle className="w-3 h-3" />
                          Vencida
                        </span>
                      )}
                      {isPaid && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-salda-accent/15 border border-salda-accent/30 text-[10px] font-semibold text-salda-accent-hover">
                          <CheckCircle2 className="w-3 h-3" />
                          Pagado
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span>{getFrequencyLabel(item.frequency)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{scheduleText}</span>
                      {acc && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{acc.name}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pl-13 sm:pl-0">
                  <div className="text-left sm:text-right mr-1">
                    <div className="font-mono tabular-nums text-sm sm:text-base font-bold text-white">
                      {masked ? '••••' : formatMoney(item.amount, item.currency)}
                    </div>
                  </div>

                  {item.active && occ && !occ.isPaid && (
                    <button
                      type="button"
                      data-testid={`recurring-pay-${item.id}`}
                      onClick={() => onPayOccurrence(occ)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors whitespace-nowrap ${
                        occ.isOverdue
                          ? 'bg-rose-500/20 hover:bg-salda-accent-deep text-rose-200 hover:text-salda-accent border border-rose-500/35'
                          : 'bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Pagar ahora
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onToggleActive(item)}
                    aria-label={item.active ? `Pausar ${item.title}` : `Reactivar ${item.title}`}
                    title={item.active ? 'Pausar' : 'Reactivar'}
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center"
                  >
                    {item.active ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    aria-label={`Editar ${item.title}`}
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] flex items-center justify-center"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecurring(item.id)}
                    aria-label={`Eliminar ${item.title}`}
                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="recurring-modal-title"
        >
          <div className="w-full max-w-md rounded-3xl bg-salda-surface border border-white/[0.1] p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="recurring-modal-title" className="text-lg font-bold text-white">
                  {editingId ? 'Editar gasto recurrente' : 'Nuevo gasto recurrente'}
                </h2>
                <p className="text-xs text-slate-400">
                  Se proyectará en el calendario y avisará en Presupuestos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar formulario"
                className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="rec-title" className="block text-xs font-medium text-slate-300">
                  Nombre del servicio o gasto
                </label>
                <input
                  id="rec-title"
                  data-testid="recurring-title-input"
                  type="text"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setError(null);
                  }}
                  placeholder="Ej: Internet Fibra, Alquiler, Spotify..."
                  className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3.5 py-2 text-sm text-white outline-none"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-7 space-y-1.5">
                  <label htmlFor="rec-amount" className="block text-xs font-medium text-slate-300">
                    Monto
                  </label>
                  <input
                    id="rec-amount"
                    data-testid="recurring-amount-input"
                    type="number"
                    step="0.01"
                    min="0"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setError(null);
                    }}
                    placeholder="25.00"
                    className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm font-mono text-white outline-none"
                  />
                </div>
                <div className="col-span-5 space-y-1.5">
                  <label htmlFor="rec-currency" className="block text-xs font-medium text-slate-300">
                    Moneda
                  </label>
                  <select
                    id="rec-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-2.5 py-2 text-sm text-white outline-none"
                  >
                    <option value="USD">$ USD</option>
                    <option value="VES">Bs. VES</option>
                    <option value="EUR">€ EUR</option>
                    <option value="USDT">₮ USDT</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-300">Categoría</span>
                <div className="flex flex-wrap gap-1.5">
                  {RECURRING_CATEGORY_OPTIONS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                        category === cat
                          ? 'bg-salda-surface-selected border-salda-accent text-salda-accent-hover'
                          : 'bg-salda-bg border-white/[0.08] text-slate-400 hover:text-white'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="rec-freq" className="block text-xs font-medium text-slate-300">
                    Frecuencia
                  </label>
                  <select
                    id="rec-freq"
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as PaymentFrequency)}
                    className="w-full bg-salda-bg border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white outline-none"
                  >
                    <option value="mensual">Mensual</option>
                    <option value="quincenal">Quincenal</option>
                    <option value="semanal">Semanal</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="rec-day" className="block text-xs font-medium text-slate-300">
                    {frequency === 'semanal' ? 'Día semana (1-7)' : 'Día de pago'}
                  </label>
                  <input
                    id="rec-day"
                    data-testid="recurring-day-input"
                    type="number"
                    min="1"
                    max={frequency === 'semanal' ? 7 : 31}
                    value={dueDay}
                    onChange={(e) => setDueDay(e.target.value)}
                    className="w-full bg-salda-bg border border-white/[0.1] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
                  />
                </div>
              </div>

              {frequency === 'quincenal' && (
                <div className="space-y-1.5">
                  <label htmlFor="rec-day2" className="block text-xs font-medium text-slate-300">
                    Segundo día de pago del mes
                  </label>
                  <input
                    id="rec-day2"
                    type="number"
                    min="1"
                    max="31"
                    value={dueDayTwo}
                    onChange={(e) => setDueDayTwo(e.target.value)}
                    className="w-full bg-salda-bg border border-white/[0.1] rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="rec-account" className="block text-xs font-medium text-slate-300">
                  Cuenta sugerida para pagar
                </label>
                <select
                  id="rec-account"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full bg-salda-bg border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white outline-none"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} ({acc.currency})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rec-notes" className="block text-xs font-medium text-slate-300">
                  Notas (opcional)
                </label>
                <input
                  id="rec-notes"
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ej: Plan 200 Mbps, débito automático..."
                  className="w-full bg-salda-bg border border-white/[0.1] rounded-xl px-3 py-2 text-xs text-white outline-none"
                />
              </div>

              {error && (
                <p role="alert" className="text-xs text-rose-400 font-medium">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  data-testid="recurring-submit-btn"
                  className="px-5 py-2.5 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
                >
                  {editingId ? 'Guardar cambios' : 'Agregar recurrente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </motion.section>
  );
};
