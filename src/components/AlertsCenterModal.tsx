import React, { useEffect, useMemo } from 'react';
import { Bell, BellOff, CalendarPlus, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import type {
  DebtItem,
  FinancialAccount,
  PaydaySchedule,
  RecurringExpense,
} from '../types/finance';
import {
  buildAlertsList,
  downloadIcsFile,
  generateAlertsIcs,
  type NotificationSettings,
} from '../utils/alertsAndIcs';
import { formatMoney, formatShortDate } from '../utils/formatters';

interface AlertsCenterModalProps {
  open: boolean;
  debts: DebtItem[];
  recurrings: RecurringExpense[];
  paydays: PaydaySchedule[];
  accounts: FinancialAccount[];
  todayStr: string;
  alertDaysBefore: number;
  exchangeRate: number;
  settings: NotificationSettings;
  onUpdateSettings: (next: NotificationSettings) => void;
  onPayDebt: (debtId: string, amount: number) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const AlertsCenterModal: React.FC<AlertsCenterModalProps> = ({
  open,
  debts,
  recurrings,
  paydays,
  accounts,
  todayStr,
  alertDaysBefore,
  exchangeRate,
  settings,
  onUpdateSettings,
  onPayDebt,
  onClose,
  onToast,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const alerts = useMemo(
    () =>
      buildAlertsList({
        debts,
        recurrings,
        paydays,
        accounts,
        todayStr,
        alertDaysBefore: settings.daysBefore || alertDaysBefore,
        exchangeRate,
      }),
    [debts, recurrings, paydays, accounts, todayStr, settings.daysBefore, alertDaysBefore, exchangeRate]
  );

  if (!open) return null;

  const canNotify = typeof window !== 'undefined' && 'Notification' in window;

  const handleToggleNotifications = async () => {
    if (!canNotify) {
      onToast('Tu navegador no admite notificaciones locales; usa "Exportar .ics".');
      return;
    }
    if (settings.enabled) {
      onUpdateSettings({ ...settings, enabled: false });
      onToast('Recordatorios del navegador desactivados');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      onUpdateSettings({ ...settings, enabled: true });
      new Notification('Salda · Alertas activadas', {
        body: `Te avisaremos ${settings.daysBefore} días antes de tus vencimientos.`,
      });
      onToast('Notificaciones activadas');
    } else {
      onToast('Permiso denegado en el navegador. Puedes exportar tus alertas a .ics.');
    }
  };

  const handleExportIcs = () => {
    if (alerts.length === 0) {
      onToast('No hay vencimientos próximos para exportar');
      return;
    }
    const ics = generateAlertsIcs(alerts, Math.max(0, settings.daysBefore));
    downloadIcsFile(ics, 'salda-recordatorios.ics');
    onToast(`Exportados ${alerts.length} recordatorios al calendario (.ics)`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Centro de alertas y recordatorios"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-salda-surface border border-white/[0.1] p-5 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Alertas y recordatorios
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Vencimientos, gastos fijos y avisos de saldo antes del próximo cobro.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar alertas"
            className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Settings Bar */}
        <div className="rounded-xl bg-salda-bg border border-white/[0.08] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void handleToggleNotifications()}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                settings.enabled
                  ? 'bg-salda-surface-selected border-salda-accent text-salda-accent-hover'
                  : 'bg-salda-surface border-white/[0.1] text-slate-200 hover:border-white/20'
              }`}
            >
              {settings.enabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              {settings.enabled ? 'Notificaciones activas' : 'Activar notificaciones'}
            </button>

            <button
              type="button"
              onClick={handleExportIcs}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.1] text-xs font-semibold text-slate-100 transition-colors"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-salda-accent" />
              Exportar .ics
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <label className="flex items-center gap-2">
              <span className="text-slate-400">Avisar antes:</span>
              <select
                value={settings.daysBefore}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, daysBefore: Number(e.target.value) || 3 })
                }
                className="rounded-lg bg-salda-surface border border-white/[0.1] px-2 py-1 text-xs text-white outline-none"
              >
                <option value={1}>1 día</option>
                <option value={2}>2 días</option>
                <option value={3}>3 días</option>
                <option value={5}>5 días</option>
                <option value={7}>7 días</option>
              </select>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-slate-400">Hora sugerida:</span>
              <select
                value={settings.reminderHour}
                onChange={(e) =>
                  onUpdateSettings({ ...settings, reminderHour: Number(e.target.value) })
                }
                className="rounded-lg bg-salda-surface border border-white/[0.1] px-2 py-1 text-xs text-white outline-none"
              >
                <option value={8}>8:00 am</option>
                <option value={9}>9:00 am</option>
                <option value={12}>12:00 pm</option>
                <option value={18}>6:00 pm</option>
                <option value={20}>8:00 pm</option>
              </select>
            </label>
          </div>
        </div>

        {/* Alerts List */}
        {alerts.length === 0 ? (
          <div className="py-8 text-center space-y-1.5">
            <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-100">Todo al día</p>
            <p className="text-xs text-slate-400">
              No tienes pagos vencidos ni compromisos urgentes en los próximos días.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {alerts.map((alert) => {
              const tone =
                alert.severity === 'vencida'
                  ? 'text-rose-400'
                  : alert.severity === 'hoy' || alert.severity === 'cobertura'
                    ? 'text-amber-300'
                    : 'text-salda-accent';
              return (
                <li
                  key={alert.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${tone}`} />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-100 truncate">
                        {alert.title}
                      </div>
                      <div className={`text-[11px] font-medium ${tone}`}>
                        {alert.subtitle} · {formatShortDate(alert.dueDate)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-display font-bold tabular-nums text-sm text-white">
                      {formatMoney(alert.amount, alert.currency)}
                    </span>
                    {alert.debtId && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onPayDebt(alert.debtId!, alert.amount);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/25 text-[11px] font-semibold text-emerald-300"
                      >
                        Pagar
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
