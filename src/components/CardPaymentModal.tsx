import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CreditCard, X } from 'lucide-react';
import type {
  CurrencyCode,
  ExchangeRates,
  FinancialAccount,
  PaymentMethod,
  RateSourceMode,
} from '../types/finance';
import {
  DEFAULT_EXCHANGE_RATES,
  fromUsdWithRates,
  getActiveVesRate,
  roundCurrency,
  toUsdWithRates,
} from '../utils/debtEngine';
import { formatMoney } from '../utils/formatters';
import { BankBrandEmblem } from './BankBrandEmblem';

export interface CardPaymentTransferPayload {
  sourceAccountId: string;
  cardAccountId: string;
  amount: number;
  amountCurrency: CurrencyCode;
  paymentMethod: PaymentMethod;
  date: string;
  rateMode: RateSourceMode;
  customRate?: number;
}

interface CardPaymentModalProps {
  open: boolean;
  accounts: FinancialAccount[];
  initialCardId?: string | null;
  exchangeRates: ExchangeRates;
  todayStr: string;
  onClose: () => void;
  onSubmit: (payload: CardPaymentTransferPayload) => void;
}

const RATE_SOURCE_OPTIONS: Array<{ id: RateSourceMode; label: string }> = [
  { id: 'bcv', label: 'BCV' },
  { id: 'paralelo', label: 'Paralelo' },
  { id: 'usdt', label: 'USDT' },
  { id: 'manual', label: 'Manual' },
];

const TRANSFER_METHODS: Array<{ id: PaymentMethod; label: string }> = [
  { id: 'transferencia', label: 'Transferencia' },
  { id: 'pago_movil', label: 'Pago móvil' },
  { id: 'efectivo', label: 'Efectivo' },
];

export const CardPaymentModal: React.FC<CardPaymentModalProps> = ({
  open,
  accounts,
  initialCardId = null,
  exchangeRates,
  todayStr,
  onClose,
  onSubmit,
}) => {
  const sourceAccounts = useMemo(
    () => accounts.filter((a) => a.kind !== 'tarjeta_credito'),
    [accounts]
  );
  const cardAccounts = useMemo(
    () => accounts.filter((a) => a.kind === 'tarjeta_credito'),
    [accounts]
  );

  const [sourceAccountId, setSourceAccountId] = useState('');
  const [cardAccountId, setCardAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [amountCurrency, setAmountCurrency] = useState<CurrencyCode>('USD');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('transferencia');
  const [date, setDate] = useState(todayStr);
  const [rateMode, setRateMode] = useState<RateSourceMode>(
    exchangeRates.activeRateSource || 'bcv'
  );
  const [manualRateInput, setManualRateInput] = useState(() =>
    String(exchangeRates.manualUsdVes || exchangeRates.bcvUsdVes || 52)
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const defaultCard =
      (initialCardId && cardAccounts.find((c) => c.id === initialCardId)) ||
      cardAccounts[0];
    const defaultSource =
      (defaultCard?.linkedBankAccountId &&
        sourceAccounts.find((s) => s.id === defaultCard.linkedBankAccountId)) ||
      sourceAccounts[0];

    setCardAccountId(defaultCard?.id ?? '');
    setSourceAccountId(defaultSource?.id ?? '');
    setAmount(defaultCard && defaultCard.balance > 0 ? String(roundCurrency(defaultCard.balance)) : '');
    setAmountCurrency(defaultCard?.currency ?? 'USD');
    setPaymentMethod('transferencia');
    setDate(todayStr);
    setRateMode(exchangeRates.activeRateSource || 'bcv');
    setManualRateInput(String(exchangeRates.manualUsdVes || exchangeRates.bcvUsdVes || 52));
    setError(null);
  }, [open, initialCardId, cardAccounts, sourceAccounts, exchangeRates, todayStr]);

  if (!open) return null;

  const selectedSource = sourceAccounts.find((a) => a.id === sourceAccountId) ?? null;
  const selectedCard = cardAccounts.find((c) => c.id === cardAccountId) ?? null;

  const parsedManualRate = Number(manualRateInput.replace(',', '.'));
  const effectiveRates: ExchangeRates = {
    ...DEFAULT_EXCHANGE_RATES,
    ...exchangeRates,
    activeRateSource: rateMode,
    manualUsdVes:
      Number.isFinite(parsedManualRate) && parsedManualRate > 0
        ? parsedManualRate
        : exchangeRates.manualUsdVes || exchangeRates.bcvUsdVes || 52,
  };
  const effectiveVesRate = getActiveVesRate(effectiveRates);

  const numericAmount = Number(amount);
  const safePositiveAmount = Number.isFinite(numericAmount) && numericAmount > 0 ? numericAmount : 0;

  const amountUsd = toUsdWithRates(
    safePositiveAmount,
    amountCurrency,
    effectiveVesRate,
    effectiveRates
  );
  const sourceDebit = selectedSource
    ? fromUsdWithRates(amountUsd, selectedSource.currency, effectiveVesRate, effectiveRates)
    : 0;
  const cardCredit = selectedCard
    ? fromUsdWithRates(amountUsd, selectedCard.currency, effectiveVesRate, effectiveRates)
    : 0;

  const hasInsufficientFunds =
    Boolean(selectedSource) && sourceDebit > selectedSource!.balance + 0.01;

  const handleQuickAmount = (targetAmount: number, targetCurrency: CurrencyCode) => {
    setAmount(String(roundCurrency(targetAmount)));
    setAmountCurrency(targetCurrency);
    setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSource) {
      setError('Necesitas una cuenta bancaria, billetera o efectivo como origen.');
      return;
    }
    if (!selectedCard) {
      setError('Selecciona la tarjeta de crédito que deseas pagar.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Ingresa un monto de pago mayor a cero.');
      return;
    }

    onSubmit({
      sourceAccountId: selectedSource.id,
      cardAccountId: selectedCard.id,
      amount: roundCurrency(numericAmount),
      amountCurrency,
      paymentMethod,
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayStr,
      rateMode,
      customRate:
        rateMode === 'manual' && Number.isFinite(parsedManualRate) && parsedManualRate > 0
          ? parsedManualRate
          : undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-payment-modal-title"
    >
      <div className="w-full max-w-md bg-salda-surface border border-white/[0.1] rounded-3xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-salda-accent/15 border border-salda-accent/35 flex items-center justify-center text-salda-accent shrink-0">
              <CreditCard className="w-4 h-4" />
            </span>
            <div>
              <h2 id="card-payment-modal-title" className="text-base sm:text-lg font-bold text-white">
                Pagar tarjeta de crédito
              </h2>
              <p className="text-xs text-slate-400">
                Descuenta de tu cuenta origen y rebaja la deuda en un solo paso.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar pago de tarjeta"
            className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {cardAccounts.length === 0 || sourceAccounts.length === 0 ? (
          <div className="rounded-2xl bg-salda-bg border border-white/[0.08] p-4 text-xs text-slate-300 space-y-2">
            <p>
              {cardAccounts.length === 0
                ? 'Aún no tienes tarjetas de crédito registradas.'
                : 'Necesitas al menos una cuenta bancaria, billetera o efectivo para hacer el pago.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-salda-accent text-salda-accent-ink font-bold"
            >
              Entendido
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Source Account */}
            <div className="space-y-1.5">
              <label htmlFor="tdc-source-account" className="block text-xs font-medium text-slate-300">
                Desde cuenta (origen)
              </label>
              <select
                id="tdc-source-account"
                data-testid="card-pay-source-select"
                value={sourceAccountId}
                onChange={(e) => {
                  setSourceAccountId(e.target.value);
                  setError(null);
                }}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2.5 text-xs text-white outline-none"
              >
                {sourceAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} · Disp: {formatMoney(acc.balance, acc.currency)}
                  </option>
                ))}
              </select>
            </div>

            {/* Target Credit Card */}
            <div className="space-y-1.5">
              <label htmlFor="tdc-target-card" className="block text-xs font-medium text-slate-300">
                Hacia tarjeta de crédito
              </label>
              <select
                id="tdc-target-card"
                data-testid="card-pay-target-select"
                value={cardAccountId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setCardAccountId(nextId);
                  const found = cardAccounts.find((c) => c.id === nextId);
                  if (found) {
                    setAmountCurrency(found.currency);
                    if (found.balance > 0) setAmount(String(roundCurrency(found.balance)));
                  }
                  setError(null);
                }}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2.5 text-xs text-white outline-none"
              >
                {cardAccounts.map((card) => (
                  <option key={card.id} value={card.id}>
                    {card.name}
                    {card.last4 ? ` ••${card.last4}` : ''} · Deuda: {formatMoney(card.balance, card.currency)}
                  </option>
                ))}
              </select>
            </div>

            {/* Visual Transfer Route */}
            {selectedSource && selectedCard && (
              <div className="rounded-2xl bg-salda-surface border border-white/[0.06] px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <BankBrandEmblem account={selectedSource} size="sm" />
                  <div className="min-w-0">
                    <div className="text-slate-200 font-medium truncate">{selectedSource.name}</div>
                    <div className="font-mono text-[11px] text-rose-300">
                      -{formatMoney(sourceDebit, selectedSource.currency)}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-salda-accent shrink-0" />
                <div className="flex items-center gap-2 min-w-0 justify-end">
                  <div className="min-w-0 text-right">
                    <div className="text-slate-200 font-medium truncate">{selectedCard.name}</div>
                    <div className="font-mono text-[11px] text-emerald-300">
                      -{formatMoney(cardCredit, selectedCard.currency)} deuda
                    </div>
                  </div>
                  <BankBrandEmblem account={selectedCard} size="sm" />
                </div>
              </div>
            )}

            {/* Quick Amount Buttons */}
            {selectedCard && (selectedCard.balance > 0 || (selectedCard.minPayment ?? 0) > 0) && (
              <div className="flex flex-wrap gap-2">
                {typeof selectedCard.minPayment === 'number' && selectedCard.minPayment > 0 && (
                  <button
                    type="button"
                    onClick={() => handleQuickAmount(selectedCard.minPayment!, selectedCard.currency)}
                    className="px-3 py-1.5 rounded-full bg-[#1C2018] hover:bg-[#272D21] border border-white/[0.08] text-[11px] font-medium text-slate-200 transition-colors"
                  >
                    Pago mínimo ({formatMoney(selectedCard.minPayment, selectedCard.currency)})
                  </button>
                )}
                {selectedCard.balance > 0 && (
                  <button
                    type="button"
                    onClick={() => handleQuickAmount(selectedCard.balance, selectedCard.currency)}
                    className="px-3 py-1.5 rounded-full bg-[#242B1A] hover:bg-[#2E3820] border border-salda-accent/40 text-[11px] font-semibold text-salda-accent-hover transition-colors"
                  >
                    Deuda total ({formatMoney(selectedCard.balance, selectedCard.currency)})
                  </button>
                )}
              </div>
            )}

            {/* Amount + Currency Selector */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="tdc-pay-amount" className="text-xs font-medium text-slate-300">
                  Monto a pagar
                </label>
                <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-salda-bg border border-white/[0.08]">
                  {(['USD', 'VES', 'EUR', 'USDT'] as const).map((curr) => (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => setAmountCurrency(curr)}
                      className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                        amountCurrency === curr
                          ? 'bg-salda-accent text-salda-accent-ink'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {curr === 'VES' ? 'Bs' : curr}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="tdc-pay-amount"
                data-testid="card-pay-amount-input"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setError(null);
                }}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3.5 py-2.5 text-lg font-mono tabular-nums text-white outline-none"
                autoFocus
              />
              {hasInsufficientFunds && selectedSource && (
                <p className="text-[11px] text-amber-300">
                  Aviso: el monto supera el saldo disponible actual en {selectedSource.name}.
                </p>
              )}
            </div>

            {/* Exchange Rate Mode */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-300">Tasa de conversión</span>
                <span className="font-mono tabular-nums text-[11px] text-salda-accent-hover">
                  Bs {effectiveVesRate.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / $
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {RATE_SOURCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRateMode(opt.id)}
                    className={`py-1.5 rounded-xl text-[11px] font-semibold border transition-colors ${
                      rateMode === opt.id
                        ? 'bg-salda-surface-selected border-salda-accent text-salda-accent-hover'
                        : 'bg-salda-bg border-white/[0.08] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {rateMode === 'manual' && (
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={manualRateInput}
                  onChange={(e) => setManualRateInput(e.target.value)}
                  aria-label="Tasa manual Bs por dólar"
                  placeholder="Ej: 58.50"
                  className="w-full bg-salda-bg border border-salda-accent/40 rounded-xl px-3 py-1.5 text-xs font-mono text-white outline-none"
                />
              )}
            </div>

            {/* Payment Method & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-slate-300">Medio</span>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  aria-label="Medio de pago"
                  className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-xs text-white outline-none"
                >
                  {TRANSFER_METHODS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="tdc-pay-date" className="block text-xs font-medium text-slate-300">
                  Fecha
                </label>
                <input
                  id="tdc-pay-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs text-rose-400 font-medium">
                {error}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                data-testid="card-pay-submit-btn"
                className="px-5 py-2.5 rounded-full bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
              >
                Confirmar pago de tarjeta
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
