import React, { useEffect, useMemo, useState } from 'react';
import { Check, CreditCard, Wallet, X } from 'lucide-react';
import type { CustomFinancingApp, DebtItem, FinancialAccount } from '../types/finance';
import {
  fromUsdToCurrency,
  getDebtCurrency,
  getDebtDisplayMeta,
  toUsdBalance,
} from '../utils/debtEngine';
import { formatInstallmentProgressRatio } from '../utils/debtsFilter';
import { formatMoney, formatShortDate } from '../utils/formatters';
import { BankBrandEmblem } from './BankBrandEmblem';
import { ProviderBrandEmblem } from './ProviderBrandEmblem';

interface PayInstallmentModalProps {
  open: boolean;
  debt: DebtItem | null;
  suggestedAmount: number;
  accounts: FinancialAccount[];
  customApps?: CustomFinancingApp[];
  exchangeRate: number;
  todayStr?: string;
  onClose: () => void;
  onConfirm: (params: {
    debtId: string;
    amount: number;
    sourceAccountId: string;
    paymentDate?: string;
    reference?: string;
  }) => Promise<void> | void;
}

export const PayInstallmentModal: React.FC<PayInstallmentModalProps> = ({
  open,
  debt,
  suggestedAmount,
  accounts,
  customApps = [],
  exchangeRate,
  todayStr,
  onClose,
  onConfirm,
}) => {
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [paymentDate, setPaymentDate] = useState(
    () => todayStr || new Date().toISOString().slice(0, 10)
  );
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const liquidAccounts = useMemo(
    () => accounts.filter((a) => a.kind !== 'tarjeta_credito'),
    [accounts]
  );
  const creditCards = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a.kind === 'tarjeta_credito' &&
          !(debt && a.id === debt.linkedAccountId && debt.provider === 'tarjeta_credito')
      ),
    [accounts, debt]
  );

  useEffect(() => {
    if (!open || !debt) return;
    setError(null);
    setSubmitting(false);
    setPaymentDate(todayStr || new Date().toISOString().slice(0, 10));
    setReference('');
    const defaultAmount =
      suggestedAmount > 0
        ? suggestedAmount
        : Math.min(debt.remainingAmount, debt.installmentAmount || debt.remainingAmount);
    const debtCurr = getDebtCurrency(debt);
    setAmountInput(
      debtCurr === 'VES'
        ? String(Math.round(defaultAmount))
        : String(Number(defaultAmount.toFixed(2)))
    );

    const linkedAccObj = accounts.find((a) => a.id === debt.linkedAccountId);
    const linkedIsSelectableLiquid =
      linkedAccObj && linkedAccObj.kind !== 'tarjeta_credito';
    if (linkedIsSelectableLiquid) {
      setSelectedAccountId(linkedAccObj.id);
    } else if (liquidAccounts.length > 0) {
      setSelectedAccountId(liquidAccounts[0].id);
    } else if (creditCards.length > 0) {
      setSelectedAccountId(creditCards[0].id);
    } else {
      setSelectedAccountId('');
    }
  }, [open, debt, suggestedAmount, accounts, liquidAccounts, creditCards, todayStr]);

  if (!open || !debt) return null;

  const debtCurrency = getDebtCurrency(debt);
  const displayMeta = getDebtDisplayMeta(debt, customApps);
  const linkedAcc = accounts.find((a) => a.id === debt.linkedAccountId);
  const numericAmount = Number(amountInput) || 0;
  const selectedAcc = accounts.find((a) => a.id === selectedAccountId) ?? null;

  const amountUsd = toUsdBalance(numericAmount, debtCurrency, exchangeRate);
  const chargeInSelectedCurrency = selectedAcc
    ? fromUsdToCurrency(amountUsd, selectedAcc.currency, exchangeRate)
    : 0;
  const selectedIsCard = selectedAcc?.kind === 'tarjeta_credito';
  const cardAvailableAfter =
    selectedAcc && selectedIsCard
      ? selectedAcc.creditLimit - (selectedAcc.balance + chargeInSelectedCurrency)
      : 0;

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Ingresa un monto válido mayor a cero.');
      return;
    }
    if (accounts.length > 0 && !selectedAccountId) {
      setError('Selecciona una cuenta o tarjeta para realizar el pago.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm({
        debtId: debt.id,
        amount: numericAmount,
        sourceAccountId: selectedAccountId,
        paymentDate: paymentDate || todayStr,
        reference: reference.trim() || undefined,
      });
      onClose();
    } catch {
      setError('No se pudo registrar el pago. Intenta nuevamente.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-installment-title"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-salda-surface border border-white/[0.1] p-5 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ProviderBrandEmblem
              provider={debt.provider}
              customId={debt.customProviderId}
              customName={displayMeta.icon ? displayMeta.label : debt.customProviderName}
              customColor={displayMeta.icon ? displayMeta.color : debt.customProviderColor}
              customIcon={displayMeta.icon ?? debt.customProviderIcon}
              linkedAccount={linkedAcc}
              size="md"
            />
            <div className="min-w-0">
              <h2
                id="pay-installment-title"
                className="text-base font-semibold text-white truncate"
              >
                Pagar cuota · {formatInstallmentProgressRatio(debt)}
              </h2>
              <p className="text-xs text-slate-400 truncate mt-0.5">
                {debt.title} · Vence {formatShortDate(debt.nextDueDate)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar pago de cuota"
            className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="pay-amount-input" className="font-medium text-slate-300">
                Monto a pagar ({debtCurrency === 'VES' ? 'Bs' : 'USD'})
              </label>
              <button
                type="button"
                onClick={() =>
                  setAmountInput(
                    debtCurrency === 'VES'
                      ? String(Math.round(debt.remainingAmount))
                      : String(Number(debt.remainingAmount.toFixed(2)))
                  )
                }
                className="text-[11px] font-medium text-salda-accent hover:text-salda-accent-hover transition-colors"
              >
                Saldar todo ({formatMoney(debt.remainingAmount, debtCurrency)})
              </button>
            </div>
            <input
              id="pay-amount-input"
              type="number"
              step={debtCurrency === 'VES' ? '1' : '0.01'}
              min="0"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                setError(null);
              }}
              className="w-full rounded-xl bg-salda-bg border border-white/[0.1] focus:border-salda-accent px-3.5 py-2.5 text-lg font-mono tabular-nums font-semibold text-white outline-none"
            />
          </div>

          {accounts.length > 0 && (
            <div className="space-y-3">
              {liquidAccounts.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <Wallet className="w-3.5 h-3.5 text-salda-accent" />
                    <span>Pagar con saldo de mis cuentas</span>
                  </div>
                  <div className="space-y-1.5" role="radiogroup" aria-label="Cuentas disponibles">
                    {liquidAccounts.map((acc) => {
                      const active = selectedAccountId === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`pay-source-${acc.id}`}
                          onClick={() => setSelectedAccountId(acc.id)}
                          className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2.5 text-left transition-colors ${
                            active
                              ? 'bg-salda-surface-selected border-salda-accent text-white'
                              : 'bg-salda-bg border-white/[0.08] text-slate-200 hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <BankBrandEmblem account={acc} size="xs" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">{acc.name}</div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-400">
                                Saldo: {formatMoney(acc.balance, acc.currency)}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-salda-accent shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {creditCards.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                    <CreditCard className="w-3.5 h-3.5 text-sky-400" />
                    <span>Pagar con tarjeta de crédito</span>
                  </div>
                  <div className="space-y-1.5" role="radiogroup" aria-label="Tarjetas de crédito">
                    {creditCards.map((card) => {
                      const active = selectedAccountId === card.id;
                      const available = Math.max(0, card.creditLimit - card.balance);
                      return (
                        <button
                          key={card.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`pay-source-${card.id}`}
                          onClick={() => setSelectedAccountId(card.id)}
                          className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2.5 text-left transition-colors ${
                            active
                              ? 'bg-salda-surface-selected border-salda-accent text-white'
                              : 'bg-salda-bg border-white/[0.08] text-slate-200 hover:border-white/20'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <BankBrandEmblem account={card} size="xs" />
                            <div className="min-w-0">
                              <div className="text-xs font-semibold truncate">{card.name}</div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-400">
                                Disp: {formatMoney(available, card.currency)} · Límite{' '}
                                {formatMoney(card.creditLimit, card.currency)}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 text-salda-accent shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="pay-date-input" className="block text-[11px] font-medium text-slate-300">
                Fecha de pago
              </label>
              <input
                id="pay-date-input"
                type="date"
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-xl bg-salda-bg border border-white/[0.1] focus:border-salda-accent px-3 py-2 text-xs text-white outline-none"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="pay-ref-input" className="block text-[11px] font-medium text-slate-300">
                Referencia / nota (opcional)
              </label>
              <input
                id="pay-ref-input"
                type="text"
                maxLength={60}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Ej: Pago Móvil #4821"
                className="w-full rounded-xl bg-salda-bg border border-white/[0.1] focus:border-salda-accent px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
              />
            </div>
          </div>

          {selectedAcc && numericAmount > 0 && (
            <div className="p-3 rounded-xl bg-salda-bg border border-white/[0.06] text-[11px] text-slate-300 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span>
                  {selectedIsCard ? 'Se cargará a la tarjeta' : 'Se descontará de tu cuenta'}
                </span>
                <span className="font-mono tabular-nums font-semibold text-white">
                  {formatMoney(chargeInSelectedCurrency, selectedAcc.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-slate-400">
                <span>Quedará pendiente en la deuda</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    debt.remainingAmount - numericAmount <= 0.01
                      ? 'text-emerald-300'
                      : 'text-slate-200'
                  }`}
                >
                  {debt.remainingAmount - numericAmount <= 0.01
                    ? '¡Saldada!'
                    : formatMoney(Math.max(0, debt.remainingAmount - numericAmount), debtCurrency)}
                </span>
              </div>
              {selectedIsCard ? (
                <div className={cardAvailableAfter >= 0 ? 'text-amber-300/90' : 'text-rose-400'}>
                  {cardAvailableAfter >= 0
                    ? `Disponible luego del pago: ${formatMoney(cardAvailableAfter, selectedAcc.currency)}`
                    : `Este cargo supera el límite disponible en ${formatMoney(Math.abs(cardAvailableAfter), selectedAcc.currency)}.`}
                </div>
              ) : (
                chargeInSelectedCurrency > selectedAcc.balance && (
                  <div className="text-amber-300/90">
                    Saldo insuficiente en {selectedAcc.name} (quedará en{' '}
                    {formatMoney(selectedAcc.balance - chargeInSelectedCurrency, selectedAcc.currency)}).
                  </div>
                )
              )}
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-rose-400 font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/[0.06] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              data-testid="confirm-pay-installment-btn"
              className="px-5 py-2.5 rounded-xl bg-salda-accent hover:bg-salda-accent-hover disabled:opacity-60 text-salda-accent-ink text-xs font-bold transition-colors"
            >
              {submitting ? 'Registrando…' : 'Confirmar pago'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
