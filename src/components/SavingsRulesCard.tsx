import React, { useState } from 'react';
import { Plus, Repeat, Trash2 } from 'lucide-react';
import type { SavingsGoal } from '../types/finance';
import type { SavingsRule, SavingsRuleTrigger } from '../utils/savingsRules';

interface SavingsRulesCardProps {
  goals: SavingsGoal[];
  rules: SavingsRule[];
  onChangeRules: (next: SavingsRule[]) => void;
  onToast: (msg: string) => void;
}

export const SavingsRulesCard: React.FC<SavingsRulesCardProps> = ({
  goals,
  rules,
  onChangeRules,
  onToast,
}) => {
  const activeGoals = goals.filter((g) => g.status === 'activa');
  const [adding, setAdding] = useState(false);
  const [trigger, setTrigger] = useState<SavingsRuleTrigger>('on_income');
  const [mode, setMode] = useState<'percent' | 'fixed'>('percent');
  const [value, setValue] = useState('10');
  const [goalId, setGoalId] = useState(activeGoals[0]?.id ?? '');

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(value);
    const chosenGoal = activeGoals.find((g) => g.id === goalId) ?? activeGoals[0];
    if (!chosenGoal || !Number.isFinite(numeric) || numeric <= 0) return;

    const nextRule: SavingsRule = {
      id: `srule-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      enabled: true,
      trigger,
      goalId: chosenGoal.id,
      mode,
      value: mode === 'percent' ? Math.min(90, Math.round(numeric)) : numeric,
      label:
        trigger === 'on_income'
          ? `Apartar ${mode === 'percent' ? `${Math.min(90, Math.round(numeric))}%` : `$${numeric}`} al registrar ingreso`
          : `Redirigir ${mode === 'percent' ? `${Math.min(90, Math.round(numeric))}%` : `$${numeric}`} al saldar deuda`,
    };
    onChangeRules([nextRule, ...rules]);
    setAdding(false);
    onToast(`Regla automática creada hacia "${chosenGoal.title}"`);
  };

  const toggleRule = (id: string) => {
    onChangeRules(rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  };

  const deleteRule = (id: string) => {
    onChangeRules(rules.filter((r) => r.id !== id));
    onToast('Regla eliminada');
  };

  return (
    <section
      aria-label="Reglas automáticas de ahorro"
      className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Repeat className="w-4 h-4 text-salda-accent" />
            Reglas sugeridas de ahorro
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Salda te sugerirá apartar en 1 toque cuando registres un ingreso o saldes una deuda.
          </p>
        </div>
        {activeGoals.length > 0 && !adding && (
          <button
            type="button"
            onClick={() => {
              setGoalId(activeGoals[0].id);
              setAdding(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-salda-bg hover:bg-salda-surface-hover border border-white/[0.1] text-xs font-semibold text-slate-100"
          >
            <Plus className="w-3.5 h-3.5 text-salda-accent" />
            Nueva regla
          </button>
        )}
      </div>

      {adding && activeGoals.length > 0 && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl bg-salda-bg border border-white/[0.08] p-3.5 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <label className="space-y-1 text-slate-300">
              <span>Cuando ocurra</span>
              <select
                value={trigger}
                onChange={(e) => setTrigger(e.target.value as SavingsRuleTrigger)}
                className="w-full rounded-lg bg-salda-surface border border-white/[0.1] px-2.5 py-2 text-xs text-white outline-none"
              >
                <option value="on_income">Al registrar un ingreso / quincena</option>
                <option value="on_debt_settled">Al saldar una deuda</option>
              </select>
            </label>
            <label className="space-y-1 text-slate-300">
              <span>Meta destino</span>
              <select
                value={goalId}
                onChange={(e) => setGoalId(e.target.value)}
                className="w-full rounded-lg bg-salda-surface border border-white/[0.1] px-2.5 py-2 text-xs text-white outline-none"
              >
                {activeGoals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value === 'fixed' ? 'fixed' : 'percent')}
              className="rounded-lg bg-salda-surface border border-white/[0.1] px-2.5 py-2 text-xs text-white outline-none"
            >
              <option value="percent">Porcentaje (%)</option>
              <option value="fixed">Monto fijo</option>
            </select>
            <input
              type="number"
              min="1"
              max={mode === 'percent' ? 90 : 100000}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="col-span-2 rounded-lg bg-salda-surface border border-white/[0.1] px-3 py-2 font-display font-bold tabular-nums text-white outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="px-3 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/[0.06]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-lg bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold"
            >
              Guardar regla
            </button>
          </div>
        </form>
      )}

      {rules.length === 0 ? (
        <p className="text-xs text-slate-400">
          {activeGoals.length === 0
            ? 'Crea primero una meta activa para vincular reglas sugeridas.'
            : 'Aún no tienes reglas configuradas. Ejemplo: apartar 10% de cada ingreso a tu Fondo de Emergencia.'}
        </p>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {rules.map((rule) => {
            const goal = goals.find((g) => g.id === rule.goalId);
            return (
              <li key={rule.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className={`font-semibold truncate ${rule.enabled ? 'text-white' : 'text-slate-500'}`}>
                    {rule.label}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Destino: {goal?.title || 'Meta eliminada'}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleRule(rule.id)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                      rule.enabled
                        ? 'bg-salda-surface-selected border-salda-accent/40 text-salda-accent'
                        : 'bg-salda-bg border-white/[0.08] text-slate-500'
                    }`}
                  >
                    {rule.enabled ? 'Activa' : 'Pausada'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteRule(rule.id)}
                    aria-label="Eliminar regla"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
