import React, { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CreditCard, X } from 'lucide-react';
import type {
  CurrencyCode,
  ExchangeRates,
  FinancialAccount,
  MovementRecord,
  MovementType,
  PaymentMethod,
} from '../types/finance';
import { fromUsdWithRates, toUsdWithRates } from '../utils/debtEngine';
import { formatMoney } from '../utils/formatters';

interface QuickMovementModalProps {
  open: boolean;
  accounts: FinancialAccount[];
  exchangeRate: number;
  exchangeRates?: Partial<ExchangeRates>;
  todayStr: string;
  initialType?: MovementType;
  initialCategory?: string;
  onClose: () => void;
  onSubmit: (movement: Omit<MovementRecord, 'id' | 'userId'>) => void;
  onOpenCardPayment?: () => void;
}

const EXPENSE_CATEGORIES = [
  'Comida',
  'Transporte',
  'Servicios',
  'Compras',
  'Salud',
  'Entretenimiento',
  'Otro',
];
const INCOME_CATEGORIES = ['Cobro / Venta', 'Quincena / Bono', 'Freelance', 'Reembolso', 'Otro'];

const EXPENSE_METHODS: Array<{ id: PaymentMethod; label: string }> = [
  { id: 'pos_tarjeta', label: 'Punto de venta (POS)' },
  { id: 'pago_movil', label: 'Pago móvil' },
  { id: 'transferencia', label: 'Transferencia' },
  { id: 'efectivo', label: 'Efectivo' },
];

const INCOME_METHODS: Array<{ id: PaymentMethod; label: string }> = [
  { id: 'pago_movil', label: 'Pago móvil' },
  { id: 'transferencia', label: 'Transferencia' },
  { id: 'efectivo', label: 'Efectivo' },
  { id: 'otro', label: 'Otro' },
];

export const QuickMovementModal: React.FC<QuickMovementModalProps> = ({
  open,
  accounts,
  exchangeRate,
  exchangeRates,
  todayStr,
  initialType = 'gasto',
  initialCategory,
  onClose,
  onSubmit,
  onOpenCardPayment,
}) => {
  const [type, setType] = useState<'ingreso' | 'gasto'>(
    initialType === 'ingreso' ? 'ingreso' : 'gasto'
  );
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Comida');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pos_tarjeta');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [date, setDate] = useState(todayStr);
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const defaultAcc = accounts.find((a) => a.kind !== 'tarjeta_credito') || accounts[0];
    setType(initialType === 'ingreso' ? 'ingreso' : 'gasto');
    setTitle('');
    setCategory(
      initialCategory ||
        (initialType === 'ingreso' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[0])
    );
    setPaymentMethod(initialType === 'ingreso' ? 'pago_movil' : 'pos_tarjeta');
    setAmount('');
    setCurrency(defaultAcc?.currency ?? 'USD');
    setDate(todayStr);
    setAccountId(defaultAcc?.id ?? '');
    setError(null);
  }, [open, initialType, initialCategory, accounts, todayStr]);

  if (!open) return null;

  const baseCategories = type === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const categories =
    initialCategory && !baseCategories.includes(initialCategory)
      ? [initialCategory, ...baseCategories]
      : baseCategories;
  const methodOptions = type === 'ingreso' ? INCOME_METHODS : EXPENSE_METHODS;

  const numericAmount = Number(amount);
  const previewUsd =
    Number.isFinite(numericAmount) && numericAmount > 0
      ? toUsdWithRates(numericAmount, currency, exchangeRate, exchangeRates)
      : 0;
  const previewAlt =
    currency === 'VES'
      ? formatMoney(previewUsd, 'USD')
      : formatMoney(
          fromUsdWithRates(previewUsd, 'VES', exchangeRate, exchangeRates),
          'VES'
        );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Ingresa un monto mayor a cero.');
      return;
    }
    const cleanTitle = title.trim() || category;
    if (!accountId && accounts.length > 0) {
      setError('Selecciona una cuenta.');
      return;
    }

    onSubmit({
      type,
      title: cleanTitle,
      category,
      paymentMethod,
      amount: numericAmount,
      currency,
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayStr,
      accountId: accountId || accounts[0]?.id || '',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-movement-title"
    >
      <div className="w-full max-w-md bg-salda-surface border border-white/[0.1] rounded-2xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="quick-movement-title" className="text-lg font-semibold text-white">
              Registrar movimiento rápido
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Registra pagos por punto de venta (POS), compras o ingresos en $ o Bs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar registro de movimiento"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Type switch + Pagar TDC shortcut */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-salda-bg border border-white/[0.08]">
              <button
                type="button"
                onClick={() => {
                  setType('gasto');
                  setCategory(EXPENSE_CATEGORIES[0]);
                  setPaymentMethod('pos_tarjeta');
                }}
                className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  type === 'gasto'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                Gasto / POS (-)
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('ingreso');
                  setCategory(INCOME_CATEGORIES[0]);
                  setPaymentMethod('pago_movil');
                }}
                className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  type === 'ingreso'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                Ingreso (+)
              </button>
            </div>
            {onOpenCardPayment && accounts.some((a) => a.kind === 'tarjeta_credito') && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCardPayment();
                }}
                className="w-full py-2 rounded-xl bg-[#1A1F15] hover:bg-[#242B1C] border border-salda-accent/30 text-salda-accent-hover text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <CreditCard className="w-3.5 h-3.5" />
                Pagar tarjeta de crédito desde banco
              </button>
            )}
          </div>

          {/* Amount + Currency */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="movement-amount" className="text-xs font-medium text-slate-300">
                Monto ({currency})
              </label>
              <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-salda-bg border border-white/[0.08]">
                {(['USD', 'VES', 'EUR', 'USDT'] as const).map((curr) => (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => setCurrency(curr)}
                    className={`px-2 py-1 rounded-md text-[10px] font-semibold transition-colors ${
                      currency === curr ? 'bg-salda-accent text-salda-accent-ink' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {curr === 'VES' ? 'Bs' : curr}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="movement-amount"
              type="number"
              step="0.01"
              min="0"
              placeholder={currency === 'VES' ? 'Ej: 520.00' : 'Ej: 15.00'}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setError(null);
              }}
              className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3.5 py-2.5 text-lg font-mono tabular-nums text-white outline-none"
              autoFocus
            />
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              Equivalente BCV: ≈ {previewAlt} (tasa Bs {exchangeRate.toFixed(2)})
            </div>
          </div>

          {/* Concept + Category */}
          <div className="space-y-1.5">
            <label htmlFor="movement-title" className="block text-xs font-medium text-slate-300">
              Concepto o comercio
            </label>
            <input
              id="movement-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'ingreso'
                  ? 'Ej: Pago móvil venta, Bono...'
                  : 'Ej: Almuerzo POS, Automercado, Farmacia...'
              }
              className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm text-white placeholder:text-slate-500 outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-300">
              Categoría (sincroniza con Presupuestos)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                    category === cat
                      ? 'bg-salda-surface-selected border-salda-accent text-salda-accent-hover'
                      : 'bg-salda-bg border-white/[0.08] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-300">Medio de pago</span>
            <div className="flex flex-wrap gap-1.5">
              {methodOptions.map((method) => (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => setPaymentMethod(method.id)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                    paymentMethod === method.id
                      ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                      : 'bg-salda-bg border-white/[0.08] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {method.id === 'pos_tarjeta' && <CreditCard className="w-3 h-3" />}
                  {method.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="movement-account" className="block text-xs font-medium text-slate-300">
                Cuenta o tarjeta
              </label>
              <select
                id="movement-account"
                value={accountId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setAccountId(nextId);
                  const found = accounts.find((a) => a.id === nextId);
                  if (found) setCurrency(found.currency);
                }}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-xs text-white outline-none"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({acc.currency})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="movement-date" className="block text-xs font-medium text-slate-300">
                Fecha
              </label>
              <input
                id="movement-date"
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
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
            >
              Guardar movimiento
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
