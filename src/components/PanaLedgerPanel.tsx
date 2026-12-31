import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Handshake,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  applyPanaPartialPayment,
  buildPanaReminderMessage,
  computePanaSummary,
  type PanaDirection,
  type PanaLoanEntry,
} from '../utils/panaLedger';
import { formatMoney, formatShortDate } from '../utils/formatters';

interface PanaLedgerPanelProps {
  entries: PanaLoanEntry[];
  todayStr: string;
  exchangeRate: number;
  onChangeEntries: (next: PanaLoanEntry[]) => void;
  onToast: (msg: string) => void;
}

export const PanaLedgerPanel: React.FC<PanaLedgerPanelProps> = ({
  entries,
  todayStr,
  exchangeRate,
  onChangeEntries,
  onToast,
}) => {
  const [filter, setFilter] = useState<'me_deben' | 'le_debo' | 'saldados'>('me_deben');
  const [formOpen, setFormOpen] = useState(false);
  const [friendName, setFriendName] = useState('');
  const [direction, setDirection] = useState<PanaDirection>('me_deben');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'VES'>('USD');
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [abonoTarget, setAbonoTarget] = useState<PanaLoanEntry | null>(null);
  const [abonoAmount, setAbonoAmount] = useState('');

  const summary = useMemo(
    () => computePanaSummary(entries, exchangeRate),
    [entries, exchangeRate]
  );

  const visible = useMemo(() => {
    return entries.filter((e) => {
      if (filter === 'saldados') return e.settled || e.remainingAmount <= 0;
      return !e.settled && e.remainingAmount > 0 && e.direction === filter;
    });
  }, [entries, filter]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!friendName.trim() || !Number.isFinite(numeric) || numeric <= 0) return;
    const finalAmt = currency === 'VES' ? Math.round(numeric) : Number(numeric.toFixed(2));
    const created: PanaLoanEntry = {
      id: `pana-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      friendName: friendName.trim(),
      direction,
      currency,
      totalAmount: finalAmt,
      remainingAmount: finalAmt,
      loanDate: todayStr,
      dueDate: dueDate || undefined,
      note: note.trim() || undefined,
      settled: false,
    };
    onChangeEntries([created, ...entries]);
    setFriendName('');
    setAmount('');
    setDueDate('');
    setNote('');
    setFormOpen(false);
    onToast(
      direction === 'me_deben'
        ? `Registrado: ${created.friendName} te debe ${formatMoney(finalAmt, currency)}`
        : `Registrado: le debes ${formatMoney(finalAmt, currency)} a ${created.friendName}`
    );
  };

  const handleConfirmAbono = (e: React.FormEvent) => {
    e.preventDefault();
    if (!abonoTarget) return;
    const numeric = Number(abonoAmount);
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    const updated = applyPanaPartialPayment(abonoTarget, numeric, todayStr);
    onChangeEntries(entries.map((item) => (item.id === updated.id ? updated : item)));
    setAbonoTarget(null);
    setAbonoAmount('');
    onToast(
      updated.settled
        ? `¡Listo con ${updated.friendName}! Quedó saldado.`
        : `Abono registrado con ${updated.friendName}`
    );
  };

  const handleCopyReminder = async (entry: PanaLoanEntry) => {
    const text = buildPanaReminderMessage(entry);
    try {
      await navigator.clipboard.writeText(text);
      onToast('Mensaje copiado para enviar por WhatsApp');
    } catch {
      onToast('No se pudo copiar automáticamente');
    }
  };

  const handleDelete = (id: string) => {
    onChangeEntries(entries.filter((e) => e.id !== id));
    onToast('Registro Pana eliminado');
  };

  return (
    <section
      aria-label="Control de Pana y dinero por cobrar"
      className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shrink-0">
            <Handshake className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-white">
              Pana · Préstamos con amigos
            </h2>
            <p className="text-xs text-slate-400">
              Lleva en un solo lugar lo que te deben y lo que te prestaron.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setFormOpen(true)}
          data-testid="pana-add-btn"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-salda-bg hover:bg-salda-surface-hover border border-white/[0.1] text-xs font-semibold text-slate-100 transition-colors"
        >
          <Plus className="w-3.5 h-3.5 text-salda-accent" />
          Nuevo Pana
        </button>
      </div>

      {/* Compact Net Strip */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="p-3 rounded-xl bg-salda-bg border border-white/[0.06]">
          <div className="text-[11px] text-slate-400">Me deben</div>
          <div className="font-display font-bold tabular-nums text-base text-emerald-300 mt-0.5">
            {formatMoney(summary.owedToMeUsd, 'USD')}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-salda-bg border border-white/[0.06]">
          <div className="text-[11px] text-slate-400">Le debo</div>
          <div className="font-display font-bold tabular-nums text-base text-amber-300 mt-0.5">
            {formatMoney(summary.iOweUsd, 'USD')}
          </div>
        </div>
        <div className="p-3 rounded-xl bg-salda-bg border border-white/[0.06]">
          <div className="text-[11px] text-slate-400">Balance neto</div>
          <div
            className={`font-display font-bold tabular-nums text-base mt-0.5 ${
              summary.netBalanceUsd >= 0 ? 'text-salda-accent' : 'text-rose-400'
            }`}
          >
            {summary.netBalanceUsd > 0 ? '+' : ''}
            {formatMoney(summary.netBalanceUsd, 'USD')}
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filtrar préstamos Pana"
        className="flex items-center gap-1 p-1 rounded-xl bg-salda-bg border border-white/[0.06] w-fit"
      >
        {(
          [
            { id: 'me_deben', label: 'Me deben' },
            { id: 'le_debo', label: 'Le debo' },
            { id: 'saldados', label: `Saldados (${summary.settledCount})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={filter === tab.id}
            onClick={() => setFilter(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              filter === tab.id
                ? 'bg-salda-surface-selected text-white border border-salda-accent/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* List */}
      {visible.length === 0 ? (
        <p className="text-xs text-slate-400 py-4">
          {filter === 'me_deben'
            ? 'Nadie te debe dinero registrado todavía. Pulsa "Nuevo Pana" si prestaste a un amigo.'
            : filter === 'le_debo'
              ? 'No tienes préstamos pendientes por devolver en este registro.'
              : 'Aún no hay préstamos saldados con amigos.'}
        </p>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {visible.map((entry) => (
            <li
              key={entry.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    entry.direction === 'me_deben'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {entry.direction === 'me_deben' ? (
                    <ArrowDownLeft className="w-4 h-4" />
                  ) : (
                    <ArrowUpRight className="w-4 h-4" />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {entry.friendName}
                  </div>
                  {entry.note && (
                    <div className="text-xs text-slate-400 truncate">{entry.note}</div>
                  )}
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {formatShortDate(entry.loanDate)}
                    {entry.dueDate ? ` · Acuerdo: ${formatShortDate(entry.dueDate)}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-2 pl-10 sm:pl-0 shrink-0">
                <span className="font-display font-bold tabular-nums text-sm text-white">
                  {formatMoney(entry.settled ? entry.totalAmount : entry.remainingAmount, entry.currency)}
                </span>
                {!entry.settled && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setAbonoTarget(entry);
                        setAbonoAmount(
                          entry.currency === 'VES'
                            ? String(Math.round(entry.remainingAmount))
                            : String(entry.remainingAmount)
                        );
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/25 text-xs font-medium text-emerald-300"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Abono
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyReminder(entry)}
                      aria-label={`Copiar recordatorio para ${entry.friendName}`}
                      title="Copiar mensaje amigable"
                      className="p-2 rounded-lg text-slate-400 hover:text-salda-accent hover:bg-white/[0.06]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(entry.id)}
                  aria-label={`Eliminar registro de ${entry.friendName}`}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* New Pana Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar préstamo Pana"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleAdd}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-salda-surface border border-white/[0.1] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">Nuevo registro Pana</h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-full text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['me_deben', 'le_debo'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => setDirection(dir)}
                  className={`py-2 rounded-xl border text-xs font-semibold ${
                    direction === dir
                      ? 'bg-salda-surface-selected border-salda-accent text-white'
                      : 'bg-salda-bg border-white/[0.08] text-slate-400'
                  }`}
                >
                  {dir === 'me_deben' ? 'Me deben (presté)' : 'Le debo (me prestó)'}
                </button>
              ))}
            </div>
            <input
              type="text"
              required
              value={friendName}
              onChange={(e) => setFriendName(e.target.value)}
              placeholder="Nombre del pana (ej: Carlos)"
              className="w-full rounded-xl bg-salda-bg border border-white/[0.1] focus:border-salda-accent px-3 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                required
                min="1"
                step={currency === 'VES' ? '1' : '0.01'}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Monto"
                className="col-span-2 rounded-xl bg-salda-bg border border-white/[0.1] focus:border-salda-accent px-3 py-2.5 font-display font-bold tabular-nums text-sm text-white outline-none"
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value === 'VES' ? 'VES' : 'USD')}
                className="rounded-xl bg-salda-bg border border-white/[0.1] px-2.5 py-2.5 text-xs font-semibold text-white outline-none"
              >
                <option value="USD">USD</option>
                <option value="VES">Bs</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                aria-label="Fecha acordada de devolución"
                className="rounded-xl bg-salda-bg border border-white/[0.1] px-3 py-2 text-xs text-white outline-none"
              />
              <input
                type="text"
                maxLength={60}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Nota (opcional)"
                className="rounded-xl bg-salda-bg border border-white/[0.1] px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-xl text-xs text-slate-300 hover:bg-white/[0.06]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold"
              >
                Guardar Pana
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Partial Abono Modal */}
      {abonoTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar abono Pana"
          onClick={() => setAbonoTarget(null)}
        >
          <form
            onSubmit={handleConfirmAbono}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-salda-surface border border-white/[0.1] p-5 space-y-4"
          >
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Abono con {abonoTarget.friendName}
              </h3>
              <p className="text-xs text-slate-400">
                Pendiente: {formatMoney(abonoTarget.remainingAmount, abonoTarget.currency)}
              </p>
            </div>
            <input
              type="number"
              required
              min="0.01"
              step={abonoTarget.currency === 'VES' ? '1' : '0.01'}
              value={abonoAmount}
              onChange={(e) => setAbonoAmount(e.target.value)}
              className="w-full rounded-xl bg-salda-bg border border-white/[0.1] focus:border-salda-accent px-3 py-2.5 font-display font-bold tabular-nums text-base text-white outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAbonoTarget(null)}
                className="px-4 py-2 rounded-xl text-xs text-slate-300 hover:bg-white/[0.06]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
              >
                Registrar abono
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
