import React, { useEffect, useState } from 'react';
import { Star, X } from 'lucide-react';
import type {
  AccountKind,
  CardNetwork,
  FinancialAccount,
  PaydaySchedule,
  PaymentFrequency,
} from '../types/finance';
import {
  ACCOUNT_TAGS,
  CREDIT_CARD_NETWORKS,
  getInstitutionById,
  inferCardNetwork,
  inferInstitutionId,
  VENEZUELA_BANKS,
  VENEZUELA_WALLETS_AND_CASH,
} from '../data/venezuelaInstitutions';
import { fromUsdToCurrency, toUsdBalance } from '../utils/debtEngine';
import { formatMoney } from '../utils/formatters';
import { BankBrandEmblem } from './BankBrandEmblem';
import { CreditCardCreatorSheet } from './CreditCardCreatorSheet';
import { formatLocalDate } from '../utils/debtEngine';

interface AccountModalProps {
  open: boolean;
  editingAccount: FinancialAccount | null;
  accounts?: FinancialAccount[];
  exchangeRate?: number;
  todayStr?: string;
  onClose: () => void;
  onSubmit: (acc: Omit<FinancialAccount, 'id' | 'userId'>, existingId?: string) => void;
}

type ModalCategoryTab = 'bancos' | 'billeteras' | 'tarjetas';

export const AccountFormModal: React.FC<AccountModalProps> = ({
  open,
  editingAccount,
  accounts = [],
  exchangeRate = 52,
  todayStr,
  onClose,
  onSubmit,
}) => {
  const [categoryTab, setCategoryTab] = useState<ModalCategoryTab>('bancos');
  const [institutionId, setInstitutionId] = useState('banesco');
  const [cardNetwork, setCardNetwork] = useState<CardNetwork>('visa');
  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [kind, setKind] = useState<AccountKind>('banco');
  const [tag, setTag] = useState('Principal');
  const [isFavorite, setIsFavorite] = useState(false);
  const [balance, setBalance] = useState('0');
  const [creditLimit, setCreditLimit] = useState('600');
  const [cutoffDay, setCutoffDay] = useState('18');
  const [dueDay, setDueDay] = useState('28');
  const [currency, setCurrency] = useState<'USD' | 'VES'>('VES');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingAccount) {
      const inferredInst = inferInstitutionId(editingAccount);
      const inferredNet = inferCardNetwork(editingAccount) || 'visa';
      setInstitutionId(inferredInst);
      setCardNetwork(inferredNet);
      setCategoryTab(
        editingAccount.kind === 'tarjeta_credito'
          ? 'tarjetas'
          : editingAccount.kind === 'billetera_ubii' || editingAccount.kind === 'efectivo'
            ? 'billeteras'
            : 'bancos'
      );
      setName(editingAccount.name);
      setNameTouched(true);
      setKind(editingAccount.kind);
      setTag(editingAccount.tag || '');
      setIsFavorite(Boolean(editingAccount.isFavorite));
      setBalance(String(editingAccount.balance));
      setCreditLimit(String(editingAccount.creditLimit || 0));
      setCutoffDay(String(editingAccount.cutoffDay || 18));
      setDueDay(String(editingAccount.dueDay || 28));
      setCurrency(editingAccount.currency);
    } else {
      setCategoryTab('bancos');
      setInstitutionId('banesco');
      setCardNetwork('visa');
      setName('Banesco');
      setNameTouched(false);
      setKind('banco');
      setTag('Principal');
      setIsFavorite(false);
      setBalance('0');
      setCreditLimit('600');
      setCutoffDay('18');
      setDueDay('28');
      setCurrency('VES');
    }
  }, [open, editingAccount]);

  if (!open) return null;

  const handleSelectCategoryTab = (tab: ModalCategoryTab) => {
    setCategoryTab(tab);
    if (tab === 'bancos') {
      setKind('banco');
      const currentMeta = getInstitutionById(institutionId);
      if (!currentMeta || currentMeta.category !== 'banco') {
        setInstitutionId('banesco');
        setCurrency('VES');
        if (!nameTouched) setName('Banesco');
      }
    } else if (tab === 'billeteras') {
      const currentMeta = getInstitutionById(institutionId);
      if (!currentMeta || (currentMeta.category !== 'billetera' && currentMeta.category !== 'efectivo')) {
        setInstitutionId('binance');
        setKind('billetera_ubii');
        setCurrency('USD');
        if (!nameTouched) setName('Binance');
      } else {
        setKind(currentMeta.defaultKind);
        setCurrency(currentMeta.defaultCurrency);
      }
    } else {
      setKind('tarjeta_credito');
      setCurrency('USD');
      if (!nameTouched) {
        const inst = getInstitutionById(institutionId);
        const netLabel = cardNetwork === 'mastercard' ? 'Mastercard' : cardNetwork === 'amex' ? 'Amex' : 'Visa';
        setName(inst && inst.category === 'banco' ? `${inst.shortName} ${netLabel}` : netLabel);
      }
    }
  };

  const handlePickInstitution = (pickedId: string) => {
    const meta = getInstitutionById(pickedId);
    if (!meta) return;

    setInstitutionId(pickedId);
    if (categoryTab === 'tarjetas') {
      setKind('tarjeta_credito');
      if (meta.cardNetwork) {
        setCardNetwork(meta.cardNetwork);
      }
      if (!nameTouched) {
        if (meta.category === 'tarjeta') {
          setName(meta.name);
        } else {
          const netLabel =
            cardNetwork === 'mastercard' ? 'Mastercard' : cardNetwork === 'amex' ? 'Amex' : 'Visa';
          setName(`${meta.shortName} ${netLabel}`);
        }
      }
    } else {
      setKind(meta.defaultKind);
      setCurrency(meta.defaultCurrency);
      if (!nameTouched) {
        setName(meta.name);
      }
    }
  };

  const handlePickCardNetwork = (net: CardNetwork) => {
    setCardNetwork(net);
    setKind('tarjeta_credito');
    if (
      institutionId === 'visa' ||
      institutionId === 'mastercard' ||
      institutionId === 'amex' ||
      institutionId === 'otra_tarjeta'
    ) {
      const nextInst = net === 'otra' ? 'otra_tarjeta' : net;
      setInstitutionId(nextInst);
      if (!nameTouched) {
        setName(
          net === 'mastercard'
            ? 'Mastercard'
            : net === 'amex'
              ? 'American Express'
              : net === 'visa'
                ? 'Visa'
                : 'Tarjeta de Crédito'
        );
      }
    } else if (!nameTouched) {
      const inst = getInstitutionById(institutionId);
      const netLabel =
        net === 'mastercard'
          ? 'Mastercard'
          : net === 'amex'
            ? 'Amex'
            : net === 'visa'
              ? 'Visa'
              : 'TDC';
      if (inst) {
        setName(`${inst.shortName} ${netLabel}`);
      }
    }
  };

  const numericBalance = Number(balance);
  const previewConverted = Number.isFinite(numericBalance)
    ? currency === 'VES'
      ? formatMoney(toUsdBalance(numericBalance, 'VES', exchangeRate), 'USD')
      : formatMoney(fromUsdToCurrency(numericBalance, 'VES', exchangeRate), 'VES')
    : currency === 'VES'
      ? '$0.00'
      : 'Bs 0';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Ingresa un nombre para la cuenta o tarjeta.');
      return;
    }
    const numBalance = Number(balance);
    if (!Number.isFinite(numBalance)) {
      setError('Ingresa un saldo numérico válido.');
      return;
    }

    onSubmit(
      {
        name: name.trim(),
        kind,
        institutionId,
        cardNetwork: kind === 'tarjeta_credito' ? cardNetwork : undefined,
        tag: tag.trim(),
        isFavorite,
        balance: numBalance,
        creditLimit: kind === 'tarjeta_credito' ? Math.max(0, Number(creditLimit) || 0) : 0,
        cutoffDay:
          kind === 'tarjeta_credito' ? Math.max(1, Math.min(31, Number(cutoffDay) || 18)) : 0,
        dueDay:
          kind === 'tarjeta_credito' ? Math.max(1, Math.min(31, Number(dueDay) || 28)) : 0,
        currency,
      },
      editingAccount?.id
    );
    onClose();
  };

  const resolvedToday = todayStr || formatLocalDate(new Date());

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div
        className={`w-full max-w-xl max-h-[94vh] overflow-y-auto border border-white/[0.1] rounded-3xl shadow-2xl ${
          categoryTab === 'tarjetas'
            ? 'bg-salda-bg p-3.5 sm:p-6 space-y-2.5 sm:space-y-4'
            : 'bg-salda-surface p-4 sm:p-6 space-y-5'
        }`}
      >
        {/* Top Mode Tabs (kept visible on create so user can switch between Bancos / Ubii / Tarjetas TDC) */}
        {categoryTab === 'tarjetas' ? (
          <>
            {!editingAccount && (
              <div
                role="tablist"
                aria-label="Categoría de institución"
                className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-salda-surface border border-white/[0.08]"
              >
                {(
                  [
                    { id: 'bancos', label: 'Bancos' },
                    { id: 'billeteras', label: 'Billeteras' },
                    { id: 'tarjetas', label: 'Tarjetas TDC' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={categoryTab === tab.id}
                    onClick={() => handleSelectCategoryTab(tab.id)}
                    className={`min-h-[30px] sm:min-h-[34px] rounded-xl text-xs font-semibold transition-colors ${
                      categoryTab === tab.id
                        ? 'bg-salda-accent text-salda-accent-ink'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}
            <h2 id="account-modal-title" className="sr-only">
              {editingAccount ? 'Editar tarjeta de crédito' : 'Crear tarjeta de crédito'}
            </h2>
            <CreditCardCreatorSheet
              editingAccount={editingAccount}
              accounts={accounts}
              exchangeRate={exchangeRate}
              todayStr={resolvedToday}
              onBack={onClose}
              onSubmit={(accPayload, existingId) => {
                onSubmit(accPayload, existingId);
                onClose();
              }}
            />
          </>
        ) : (
          <>
            {/* Modal Header with Live Emblem Preview */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <BankBrandEmblem
                  institutionId={institutionId}
                  cardNetwork={kind === 'tarjeta_credito' ? cardNetwork : undefined}
                  size="md"
                />
                <div className="min-w-0">
                  <h2 id="account-modal-title" className="text-lg font-semibold text-white truncate">
                    {editingAccount ? 'Editar cuenta o tarjeta' : 'Nueva cuenta o tarjeta'}
                  </h2>
                  <p className="text-xs text-slate-400 truncate">
                    Elige tu banco, billetera o tarjeta
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar modal de cuenta"
                className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Category Picker Tabs */}
              <div
                role="tablist"
                aria-label="Categoría de institución"
                className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-salda-bg border border-white/[0.08]"
              >
                {(
                  [
                    { id: 'bancos', label: 'Bancos' },
                    { id: 'billeteras', label: 'Billeteras' },
                    { id: 'tarjetas', label: 'Tarjetas TDC' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={categoryTab === tab.id}
                    onClick={() => handleSelectCategoryTab(tab.id)}
                    className={`min-h-[36px] rounded-xl text-xs font-semibold transition-colors ${
                      categoryTab === tab.id
                        ? 'bg-salda-accent text-salda-accent-ink'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

          {/* Visual Institution Emblem Grid */}
          {categoryTab === 'bancos' && (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-300">
                Selecciona tu banco de Venezuela ({VENEZUELA_BANKS.length - 1} bancos oficiales)
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1">
                {VENEZUELA_BANKS.map((bank) => {
                  const selected = institutionId === bank.id;
                  return (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => handlePickInstitution(bank.id)}
                      className={`p-2 rounded-2xl border text-center flex flex-col items-center justify-center gap-1.5 transition-colors ${
                        selected
                          ? 'bg-salda-surface-selected border-salda-accent text-white'
                          : 'bg-salda-bg border-white/[0.07] hover:border-white/20 text-slate-300'
                      }`}
                    >
                      <BankBrandEmblem institutionId={bank.id} size="md" />
                      <span className="text-[11px] font-medium leading-tight line-clamp-2">
                        {bank.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {categoryTab === 'billeteras' && (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-slate-300">
                Billeteras digitales y efectivo
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[296px] overflow-y-auto pr-1">
                {VENEZUELA_WALLETS_AND_CASH.map((wallet) => {
                  const selected = institutionId === wallet.id;
                  return (
                    <button
                      key={wallet.id}
                      type="button"
                      onClick={() => handlePickInstitution(wallet.id)}
                      className={`p-2 rounded-2xl border text-center flex flex-col items-center justify-center gap-1.5 transition-colors ${
                        selected
                          ? 'bg-salda-surface-selected border-salda-accent text-white'
                          : 'bg-salda-bg border-white/[0.07] hover:border-white/20 text-slate-300'
                      }`}
                    >
                      <BankBrandEmblem institutionId={wallet.id} size="md" />
                      <span className="text-[11px] font-medium leading-tight line-clamp-2">
                        {wallet.shortName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Account Name & Favorite Star */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-9 space-y-1.5">
              <label htmlFor="acc-name" className="block text-xs font-medium text-slate-300">
                Nombre de la cuenta o tarjeta
              </label>
              <input
                id="acc-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setNameTouched(true);
                  setName(e.target.value);
                }}
                placeholder="Ej: Banesco Nómina, BDV, Ubii o Visa Mercantil"
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2.5 text-sm text-white outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="button"
                onClick={() => setIsFavorite((v) => !v)}
                aria-pressed={isFavorite}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  isFavorite
                    ? 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                    : 'bg-salda-bg border-white/[0.1] text-slate-300 hover:text-white'
                }`}
              >
                <Star className="w-3.5 h-3.5" fill={isFavorite ? 'currentColor' : 'none'} />
                Favorita
              </button>
            </div>
          </div>

          {/* Currency & Balance with live dual-currency conversion */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-300">Moneda de la cuenta</span>
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-salda-bg border border-white/[0.1]">
                <button
                  type="button"
                  onClick={() => setCurrency('VES')}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    currency === 'VES'
                      ? 'bg-salda-accent text-salda-accent-ink'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Bs. Bolívares
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('USD')}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    currency === 'USD'
                      ? 'bg-salda-accent text-salda-accent-ink'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  $ Dólares
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="acc-balance" className="block text-xs font-medium text-slate-300">
                {kind === 'tarjeta_credito'
                  ? `Saldo utilizado (${currency})`
                  : `Saldo disponible (${currency})`}
              </label>
              <input
                id="acc-balance"
                type="number"
                step="0.01"
                value={balance}
                onChange={(e) => setBalance(e.target.value)}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm font-mono tabular-nums text-white outline-none"
              />
              <div
                data-testid="account-modal-dual-preview"
                className="text-[11px] font-mono tabular-nums text-salda-accent"
              >
                Equivalente: ≈ {previewConverted} (tasa Bs {exchangeRate})
              </div>
            </div>
          </div>

          {/* Optional Tag */}
          <div className="space-y-1.5">
            <label htmlFor="acc-tag" className="block text-xs font-medium text-slate-300">
              Etiqueta (opcional)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ACCOUNT_TAGS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTag(tag === preset ? '' : preset)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                    tag === preset
                      ? 'bg-salda-accent/20 border-salda-accent text-salda-accent-hover'
                      : 'bg-salda-bg border-white/[0.08] text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <input
              id="acc-tag"
              type="text"
              maxLength={40}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Ej: Principal, Nómina, Fondo de emergencia..."
              className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
          </div>

          {/* Credit Card Billing Fields */}
          {kind === 'tarjeta_credito' && (
            <div className="grid grid-cols-3 gap-3 pt-1">
              <div className="space-y-1.5">
                <label htmlFor="acc-limit" className="block text-xs font-medium text-slate-300">
                  Límite ({currency})
                </label>
                <input
                  id="acc-limit"
                  type="number"
                  min="0"
                  step="1"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm font-mono tabular-nums text-white outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="acc-cutoff" className="block text-xs font-medium text-slate-300">
                  Día corte
                </label>
                <input
                  id="acc-cutoff"
                  type="number"
                  min="1"
                  max="31"
                  value={cutoffDay}
                  onChange={(e) => setCutoffDay(e.target.value)}
                  className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm font-mono tabular-nums text-white outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="acc-due" className="block text-xs font-medium text-slate-300">
                  Día pago
                </label>
                <input
                  id="acc-due"
                  type="number"
                  min="1"
                  max="31"
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm font-mono tabular-nums text-white outline-none"
                />
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="text-xs text-rose-400 font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
            >
              {editingAccount ? 'Guardar cambios' : 'Guardar cuenta'}
            </button>
          </div>
        </form>
          </>
        )}
      </div>
    </div>
  );
};

interface PaydayModalProps {
  open: boolean;
  editingPayday: PaydaySchedule | null;
  accounts: FinancialAccount[];
  onClose: () => void;
  onSubmit: (payday: Omit<PaydaySchedule, 'id' | 'userId'>, existingId?: string) => void;
}

export const PaydayFormModal: React.FC<PaydayModalProps> = ({
  open,
  editingPayday,
  accounts,
  onClose,
  onSubmit,
}) => {
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('450');
  const [frequency, setFrequency] = useState<PaymentFrequency>('quincenal');
  const [dayOne, setDayOne] = useState('15');
  const [dayTwo, setDayTwo] = useState('30');
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingPayday) {
      setLabel(editingPayday.label);
      setAmount(String(editingPayday.amount));
      setFrequency(editingPayday.frequency);
      setDayOne(String(editingPayday.dayOne));
      setDayTwo(String(editingPayday.dayTwo || 30));
      setAccountId(editingPayday.accountId || accounts[0]?.id || '');
    } else {
      setLabel('');
      setAmount('450');
      setFrequency('quincenal');
      setDayOne('15');
      setDayTwo('30');
      setAccountId(accounts.find((a) => a.kind !== 'tarjeta_credito')?.id || accounts[0]?.id || '');
    }
  }, [open, editingPayday, accounts]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) {
      setError('Ingresa un nombre para este ingreso o cobro.');
      return;
    }
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('El monto recibido debe ser mayor a cero.');
      return;
    }

    onSubmit(
      {
        label: label.trim(),
        amount: numAmount,
        frequency,
        dayOne: Math.max(1, Math.min(31, Number(dayOne) || 15)),
        dayTwo: frequency === 'quincenal' ? Math.max(1, Math.min(31, Number(dayTwo) || 30)) : 0,
        accountId: accountId || accounts[0]?.id || '',
      },
      editingPayday?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="payday-modal-title"
    >
      <div className="w-full max-w-md bg-salda-surface border border-white/[0.1] rounded-3xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <h2 id="payday-modal-title" className="text-lg font-semibold text-white">
            {editingPayday ? 'Editar día de cobro' : 'Configurar día de cobro'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de cobro"
            className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="payday-label" className="block text-xs font-medium text-slate-300">
              Nombre del ingreso
            </label>
            <input
              id="payday-label"
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Ej: Quincena Empresa"
              className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm text-white outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="payday-amount" className="block text-xs font-medium text-slate-300">
                Monto por cobro (USD)
              </label>
              <input
                id="payday-amount"
                type="number"
                step="0.01"
                min="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm font-mono tabular-nums text-white outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="payday-freq" className="block text-xs font-medium text-slate-300">
                Frecuencia
              </label>
              <select
                id="payday-freq"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as PaymentFrequency)}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm text-white outline-none"
              >
                <option value="quincenal">Quincenal</option>
                <option value="mensual">Mensual</option>
                <option value="semanal">Semanal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="payday-day1" className="block text-xs font-medium text-slate-300">
                {frequency === 'semanal' ? 'Día semana (1=Lun..7=Dom)' : 'Primer día del mes'}
              </label>
              <input
                id="payday-day1"
                type="number"
                min="1"
                max={frequency === 'semanal' ? '7' : '31'}
                value={dayOne}
                onChange={(e) => setDayOne(e.target.value)}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm font-mono tabular-nums text-white outline-none"
              />
            </div>

            {frequency === 'quincenal' && (
              <div className="space-y-1.5">
                <label htmlFor="payday-day2" className="block text-xs font-medium text-slate-300">
                  Segundo día del mes
                </label>
                <input
                  id="payday-day2"
                  type="number"
                  min="1"
                  max="31"
                  value={dayTwo}
                  onChange={(e) => setDayTwo(e.target.value)}
                  className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm font-mono tabular-nums text-white outline-none"
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="payday-account" className="block text-xs font-medium text-slate-300">
              Cuenta donde recibes el cobro
            </label>
            <select
              id="payday-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-xl px-3 py-2 text-sm text-white outline-none"
            >
              {accounts
                .filter((a) => a.kind !== 'tarjeta_credito')
                .map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
            </select>
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-400 font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/[0.06]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold"
            >
              {editingPayday ? 'Guardar cambios' : 'Guardar cobro'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
