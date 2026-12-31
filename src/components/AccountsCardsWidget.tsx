import React from 'react';
import { motion } from 'motion/react';
import { Plus, Pencil, Trash2, Calendar, Star } from 'lucide-react';
import type { FinancialAccount, PaydaySchedule } from '../types/finance';
import {
  formatAccountDualCurrency,
  formatMoney,
  getAccountKindLabel,
  getFrequencyLabel,
} from '../utils/formatters';
import { BankBrandEmblem } from './BankBrandEmblem';

interface AccountsCardsWidgetProps {
  accounts: FinancialAccount[];
  paydays: PaydaySchedule[];
  exchangeRate?: number;
  masked?: boolean;
  splitOnDesktop?: boolean;
  onAddAccount: () => void;
  onEditAccount: (acc: FinancialAccount) => void;
  onDeleteAccount: (accountId: string) => void;
  onToggleFavoriteAccount?: (acc: FinancialAccount) => void;
  onAddPayday: () => void;
  onEditPayday: (payday: PaydaySchedule) => void;
  onDeletePayday: (paydayId: string) => void;
}

export const AccountsCardsWidget: React.FC<AccountsCardsWidgetProps> = ({
  accounts,
  paydays,
  exchangeRate = 52,
  masked = false,
  splitOnDesktop = false,
  onAddAccount,
  onEditAccount,
  onDeleteAccount,
  onToggleFavoriteAccount,
  onAddPayday,
  onEditPayday,
  onDeletePayday,
}) => {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className={`bg-salda-surface border border-white/[0.08] rounded-2xl p-5 ${
        splitOnDesktop
          ? 'grid grid-cols-1 lg:grid-cols-2 gap-6 items-start'
          : 'flex flex-col gap-5'
      }`}
      aria-label="Cuentas, Tarjetas de Crédito y Días de Cobro"
    >
      {/* Accounts & Credit Cards */}
      <div className="space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-100">
              Cuentas y Tarjetas de Crédito
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Saldos en Bs y $, billeteras Ubii y límite de crédito usado.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddAccount}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-salda-surface-hover hover:bg-[#2A2F24] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Agregar cuenta
          </button>
        </div>

        {accounts.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-400 border-t border-white/[0.06]">
            Aún no tienes cuentas o tarjetas registradas.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {accounts.map((acc) => {
              const isCard = acc.kind === 'tarjeta_credito';
              const dual = formatAccountDualCurrency(
                acc.balance,
                acc.currency,
                exchangeRate,
                masked
              );
              const util =
                isCard && acc.creditLimit > 0
                  ? Math.min(100, Math.round((acc.balance / acc.creditLimit) * 100))
                  : 0;

              return (
                <div key={acc.id} className="py-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <BankBrandEmblem account={acc} size="sm" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-sm font-medium text-slate-100 truncate">
                            {acc.name}
                          </span>
                          {acc.tag && (
                            <span className="text-[10px] text-slate-400 bg-white/[0.05] px-1.5 py-0.5 rounded truncate shrink-0">
                              {acc.tag}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5">
                          <span>{getAccountKindLabel(acc.kind)}</span>
                          {isCard && acc.last4 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">•••• {acc.last4}</span>
                            </>
                          )}
                          {isCard && acc.cutoffDay > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Corte día {acc.cutoffDay}</span>
                            </>
                          )}
                          {isCard && acc.dueDay > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>Pago día {acc.dueDay}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right mr-1">
                        <div
                          className={`font-mono tabular-nums text-sm font-semibold ${
                            isCard ? 'text-rose-300' : 'text-slate-100'
                          }`}
                        >
                          {dual.primary}
                        </div>
                        <div className="font-mono tabular-nums text-[11px] text-slate-400">
                          ≈ {dual.secondary}
                        </div>
                      </div>

                      {onToggleFavoriteAccount && (
                        <button
                          type="button"
                          onClick={() => onToggleFavoriteAccount(acc)}
                          aria-label={
                            acc.isFavorite
                              ? `Quitar ${acc.name} de favoritas`
                              : `Marcar ${acc.name} como favorita`
                          }
                          className={`p-2 rounded-lg transition-colors ${
                            acc.isFavorite
                              ? 'text-amber-400 hover:bg-amber-400/10'
                              : 'text-slate-500 hover:text-slate-200 hover:bg-white/[0.06]'
                          }`}
                        >
                          <Star
                            className="w-3.5 h-3.5"
                            fill={acc.isFavorite ? 'currentColor' : 'none'}
                          />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditAccount(acc)}
                        aria-label={`Editar cuenta ${acc.name}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAccount(acc.id)}
                        aria-label={`Eliminar cuenta ${acc.name}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isCard && acc.creditLimit > 0 && (
                    <div className="space-y-1">
                      <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            util >= 75
                              ? 'bg-rose-500'
                              : util >= 45
                                ? 'bg-amber-500'
                                : 'bg-emerald-500'
                          }`}
                          style={{ width: `${util}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                        <span>Uso: {util}%</span>
                        <span>
                          Disponible:{' '}
                          {masked
                            ? '••••'
                            : formatMoney(Math.max(0, acc.creditLimit - acc.balance), acc.currency)}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Paydays */}
      <div
        className={`space-y-3 min-w-0 ${
          splitOnDesktop
            ? 'pt-4 border-t border-white/[0.06] lg:pt-0 lg:border-t-0 lg:border-l lg:pl-6'
            : 'pt-4 border-t border-white/[0.06]'
        }`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-slate-100">
              Días de Cobro e Ingresos
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Sincroniza tus fechas de pago quincenal o mensual para cubrir tus cuotas.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddPayday}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-salda-surface-hover hover:bg-[#2A2F24] border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Agregar cobro
          </button>
        </div>

        {paydays.length === 0 ? (
          <div className="py-5 text-center text-xs text-slate-400 border-t border-white/[0.06]">
            Configura tus días de cobro (ej. 15 y 30) para planificar tus cuotas sin retrasos.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {paydays.map((p) => {
              const targetAcc = accounts.find((a) => a.id === p.accountId)?.name || 'Sin cuenta';
              const dayText =
                p.frequency === 'quincenal'
                  ? `Días ${p.dayOne} y ${p.dayTwo}`
                  : p.frequency === 'mensual'
                    ? `Día ${p.dayOne} de cada mes`
                    : `Cada semana (día ${p.dayOne})`;

              return (
                <div key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-100 truncate">
                        {p.label}
                      </div>
                      <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5">
                        <span>{getFrequencyLabel(p.frequency)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{dayText}</span>
                        <span aria-hidden="true">·</span>
                        <span>{targetAcc}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono tabular-nums text-sm font-semibold text-emerald-400 mr-1">
                      +{formatMoney(p.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditPayday(p)}
                      aria-label={`Editar cobro ${p.label}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeletePayday(p.id)}
                      aria-label={`Eliminar cobro ${p.label}`}
                      className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </motion.section>
  );
};
