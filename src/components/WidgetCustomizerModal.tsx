import React from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, RotateCcw, X } from 'lucide-react';
import { DEFAULT_WIDGET_ORDER, WIDGET_CATALOG } from '../data/seedData';
import type { UserPreferences, WidgetId } from '../types/finance';

interface WidgetCustomizerModalProps {
  open: boolean;
  preferences: UserPreferences;
  onClose: () => void;
  onSavePreferences: (next: UserPreferences) => void;
}

export const WidgetCustomizerModal: React.FC<WidgetCustomizerModalProps> = ({
  open,
  preferences,
  onClose,
  onSavePreferences,
}) => {
  if (!open) return null;

  const moveWidget = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= preferences.widgetOrder.length) return;
    const nextOrder = [...preferences.widgetOrder];
    const [item] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, item);
    onSavePreferences({ ...preferences, widgetOrder: nextOrder });
  };

  const toggleWidget = (id: WidgetId) => {
    const isHidden = preferences.hiddenWidgets.includes(id);
    const nextHidden = isHidden
      ? preferences.hiddenWidgets.filter((w) => w !== id)
      : [...preferences.hiddenWidgets, id];
    onSavePreferences({ ...preferences, hiddenWidgets: nextHidden });
  };

  const resetDefaults = () => {
    onSavePreferences({
      ...preferences,
      widgetOrder: [...DEFAULT_WIDGET_ORDER],
      hiddenWidgets: [],
      alertDaysBefore: 3,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="widget-customizer-title"
    >
      <div className="w-full max-w-lg bg-salda-surface border border-white/[0.1] rounded-2xl p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="widget-customizer-title" className="text-lg font-semibold text-slate-100">
              Personalizar pantalla de inicio
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Ordena, muestra u oculta los widgets de tu panel principal y ajusta el aviso anticipado.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar personalización de widgets"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Alert lead time */}
        <div className="p-3.5 rounded-xl bg-salda-bg border border-white/[0.06] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="alert-days-input" className="font-medium text-slate-200">
              Avisar cuotas con anticipación
            </label>
            <span className="font-mono tabular-nums text-emerald-400 font-semibold">
              {preferences.alertDaysBefore} {preferences.alertDaysBefore === 1 ? 'día' : 'días'} antes
            </span>
          </div>
          <input
            id="alert-days-input"
            type="range"
            min={1}
            max={10}
            step={1}
            value={preferences.alertDaysBefore}
            onChange={(e) =>
              onSavePreferences({
                ...preferences,
                alertDaysBefore: Number(e.target.value),
              })
            }
            className="w-full accent-emerald-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
          />
        </div>

        {/* Widget list */}
        <div className="divide-y divide-white/[0.06] border-y border-white/[0.06]">
          {preferences.widgetOrder.map((id, idx) => {
            const meta = WIDGET_CATALOG[id];
            const isHidden = preferences.hiddenWidgets.includes(id);
            if (!meta) return null;

            return (
              <div key={id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-sm font-medium ${
                      isHidden ? 'text-slate-500 line-through' : 'text-slate-100'
                    }`}
                  >
                    {meta.title}
                  </div>
                  <div className="text-xs text-slate-400 truncate">{meta.description}</div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveWidget(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Subir widget ${meta.title}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] disabled:opacity-30 transition-colors"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveWidget(idx, 1)}
                    disabled={idx === preferences.widgetOrder.length - 1}
                    aria-label={`Bajar widget ${meta.title}`}
                    className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] disabled:opacity-30 transition-colors"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWidget(id)}
                    aria-label={`${isHidden ? 'Mostrar' : 'Ocultar'} widget ${meta.title}`}
                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      isHidden
                        ? 'bg-salda-bg border-white/[0.08] text-slate-400 hover:text-slate-200'
                        : 'bg-salda-accent-deep/50 border-salda-accent/35 text-salda-accent-hover'
                    }`}
                  >
                    {isHidden ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        Oculto
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        Visible
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={resetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-white/[0.06] transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restablecer orden
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
};
