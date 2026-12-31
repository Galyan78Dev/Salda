import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Banknote,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Delete,
  Receipt,
  Star,
} from 'lucide-react';
import type { CardNetwork, FinancialAccount } from '../types/finance';
import {
  CREDIT_CARD_NETWORKS,
  getInstitutionById,
  inferInstitutionId,
  VENEZUELA_BANKS,
} from '../data/venezuelaInstitutions';
import {
  applyCardKeypadKey,
  computeUpcomingCardStatementDates,
  fromUsdToCurrency,
  toUsdBalance,
  type KeypadKey,
} from '../utils/debtEngine';
import { formatMoney } from '../utils/formatters';
import { BankBrandEmblem } from './BankBrandEmblem';

export type ActiveCardKeypadField =
  | 'creditLimit'
  | 'minPayment'
  | 'balance'
  | 'last4'
  | 'cutoffDay'
  | 'dueDay';

interface CreditCardCreatorSheetProps {
  editingAccount: FinancialAccount | null;
  accounts: FinancialAccount[];
  exchangeRate: number;
  todayStr: string;
  onBack: () => void;
  onSubmit: (acc: Omit<FinancialAccount, 'id' | 'userId'>, existingId?: string) => void;
}

const NETWORK_LABELS: Record<CardNetwork, string> = {
  mastercard: 'Mastercard',
  visa: 'Visa',
  amex: 'American Express',
  otra: 'Otra tarjeta',
};

const FIELD_LABELS: Record<ActiveCardKeypadField, string> = {
  creditLimit: 'Límite de crédito',
  minPayment: 'Pago mínimo',
  balance: 'Saldo que debes',
  last4: 'Últimos 4 dígitos',
  cutoffDay: 'Día de corte (1-31)',
  dueDay: 'Día límite de pago (1-31)',
};

export const CreditCardCreatorSheet: React.FC<CreditCardCreatorSheetProps> = ({
  editingAccount,
  accounts,
  exchangeRate,
  todayStr,
  onBack,
  onSubmit,
}) => {
  const bankAccounts = useMemo(
    () => accounts.filter((a) => a.kind !== 'tarjeta_credito'),
    [accounts]
  );

  const [currency, setCurrency] = useState<'VES' | 'USD'>(() =>
    editingAccount ? editingAccount.currency : 'VES'
  );
  const [cardNetwork, setCardNetwork] = useState<CardNetwork>(() =>
    editingAccount?.cardNetwork || 'mastercard'
  );
  const [networkMenuOpen, setNetworkMenuOpen] = useState(false);

  const [linkedBankAccountId, setLinkedBankAccountId] = useState<string>(() => {
    if (editingAccount?.linkedBankAccountId) return editingAccount.linkedBankAccountId;
    return bankAccounts[0]?.id || '';
  });
  const [issuerInstitutionId, setIssuerInstitutionId] = useState<string>(() => {
    if (editingAccount) return inferInstitutionId(editingAccount);
    if (bankAccounts[0]) return inferInstitutionId(bankAccounts[0]);
    return 'banesco';
  });
  const [bankPickerOpen, setBankPickerOpen] = useState(false);

  const [name, setName] = useState<string>(() =>
    editingAccount?.name || 'Credito Banesco'
  );
  const [nameTouched, setNameTouched] = useState<boolean>(() => Boolean(editingAccount));
  const [last4, setLast4] = useState<string>(() => editingAccount?.last4 || '7584');
  const [creditLimitStr, setCreditLimitStr] = useState<string>(() =>
    editingAccount ? String(editingAccount.creditLimit || 0) : '120000'
  );
  const [minPaymentStr, setMinPaymentStr] = useState<string>(() =>
    editingAccount?.minPayment !== undefined ? String(editingAccount.minPayment) : '10000'
  );
  const [balanceStr, setBalanceStr] = useState<string>(() =>
    editingAccount ? String(editingAccount.balance || 0) : '20000'
  );
  const [cutoffDayStr, setCutoffDayStr] = useState<string>(() =>
    editingAccount?.cutoffDay ? String(editingAccount.cutoffDay) : '5'
  );
  const [dueDayStr, setDueDayStr] = useState<string>(() =>
    editingAccount?.dueDay ? String(editingAccount.dueDay) : '10'
  );
  const [isFavorite, setIsFavorite] = useState<boolean>(() =>
    Boolean(editingAccount?.isFavorite)
  );
  const [activeField, setActiveField] = useState<ActiveCardKeypadField>('creditLimit');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!editingAccount && bankAccounts[0] && !linkedBankAccountId) {
      setLinkedBankAccountId(bankAccounts[0].id);
      setIssuerInstitutionId(inferInstitutionId(bankAccounts[0]));
    }
  }, [editingAccount, bankAccounts, linkedBankAccountId]);

  const linkedAccount = useMemo(
    () => bankAccounts.find((a) => a.id === linkedBankAccountId) ?? bankAccounts[0],
    [bankAccounts, linkedBankAccountId]
  );

  const issuerMeta = useMemo(
    () => getInstitutionById(issuerInstitutionId),
    [issuerInstitutionId]
  );

  const numericLimit = Number(creditLimitStr) || 0;
  const numericMin = Number(minPaymentStr) || 0;
  const numericBalance = Number(balanceStr) || 0;
  const numericCutoff = Math.min(31, Math.max(1, Number(cutoffDayStr) || 5));
  const numericDue = Math.min(31, Math.max(1, Number(dueDayStr) || 10));

  const cycleInfo = useMemo(
    () => computeUpcomingCardStatementDates(numericCutoff, numericDue, todayStr),
    [numericCutoff, numericDue, todayStr]
  );

  const convertedLimitPreview = useMemo(() => {
    if (currency === 'VES') {
      return `≈ ${formatMoney(toUsdBalance(numericLimit, 'VES', exchangeRate), 'USD')}`;
    }
    return `≈ ${formatMoney(fromUsdToCurrency(numericLimit, 'VES', exchangeRate), 'VES')}`;
  }, [currency, numericLimit, exchangeRate]);

  const handleCurrencyToggle = (nextCurrency: 'VES' | 'USD') => {
    if (nextCurrency === currency) return;
    setCurrency(nextCurrency);
    // If default placeholder numbers were untouched on a fresh card, adapt sensibly
    if (!editingAccount && !nameTouched) {
      if (nextCurrency === 'USD' && creditLimitStr === '120000') {
        setCreditLimitStr('1200');
        setMinPaymentStr('100');
        setBalanceStr('200');
      } else if (nextCurrency === 'VES' && creditLimitStr === '1200') {
        setCreditLimitStr('120000');
        setMinPaymentStr('10000');
        setBalanceStr('20000');
      }
    }
  };

  const handlePickLinkedAccount = (acc: FinancialAccount) => {
    setLinkedBankAccountId(acc.id);
    const instId = inferInstitutionId(acc);
    setIssuerInstitutionId(instId);
    setBankPickerOpen(false);
    if (!nameTouched) {
      const inst = getInstitutionById(instId);
      setName(`Credito ${inst?.shortName || acc.name}`);
    }
  };

  const handlePickBankInstitution = (bankId: string) => {
    setIssuerInstitutionId(bankId);
    setLinkedBankAccountId('');
    setBankPickerOpen(false);
    if (!nameTouched) {
      const inst = getInstitutionById(bankId);
      setName(`Credito ${inst?.shortName || 'Tarjeta'}`);
    }
  };

  const handleKeypadPress = (key: KeypadKey) => {
    setError(null);
    if (activeField === 'creditLimit') {
      setCreditLimitStr((curr) => applyCardKeypadKey(curr, key, 'money'));
    } else if (activeField === 'minPayment') {
      setMinPaymentStr((curr) => applyCardKeypadKey(curr, key, 'money'));
    } else if (activeField === 'balance') {
      setBalanceStr((curr) => applyCardKeypadKey(curr, key, 'money'));
    } else if (activeField === 'last4') {
      setLast4((curr) => applyCardKeypadKey(curr, key, 'last4'));
    } else if (activeField === 'cutoffDay') {
      setCutoffDayStr((curr) => applyCardKeypadKey(curr, key, 'day'));
    } else if (activeField === 'dueDay') {
      setDueDayStr((curr) => applyCardKeypadKey(curr, key, 'day'));
    }
  };

  const handleSave = () => {
    if (!name.trim()) {
      setError('Ingresa un nombre para identificar tu tarjeta.');
      return;
    }
    if (!Number.isFinite(numericLimit) || numericLimit <= 0) {
      setError('Ingresa un límite de crédito mayor a cero.');
      return;
    }
    if (numericBalance < 0) {
      setError('El saldo adeudado no puede ser negativo.');
      return;
    }

    onSubmit(
      {
        name: name.trim(),
        kind: 'tarjeta_credito',
        institutionId: issuerInstitutionId || cardNetwork,
        cardNetwork,
        last4: last4.replace(/\D/g, '').slice(0, 4) || undefined,
        minPayment: Math.max(0, numericMin),
        linkedBankAccountId: linkedAccount?.id || undefined,
        tag: editingAccount?.tag || 'Crédito',
        isFavorite,
        balance: Math.max(0, numericBalance),
        creditLimit: Math.max(0, numericLimit),
        cutoffDay: numericCutoff,
        dueDay: numericDue,
        currency,
      },
      editingAccount?.id
    );
  };

  const formattedHeroLimit = useMemo(() => {
    if (currency === 'VES') {
      return Math.round(numericLimit).toLocaleString('es-VE', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      });
    }
    return numericLimit.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }, [numericLimit, currency]);

  const networkIconId =
    cardNetwork === 'otra' ? 'otra_tarjeta' : cardNetwork;

  const isStepReady = Boolean(name.trim()) && numericLimit > 0;

  return (
    <div
      data-testid="credit-card-creator"
      className="flex flex-col gap-2.5 sm:gap-3.5 text-white select-none"
    >
      {/* Top Row: < Back + 3-Segment Progress Track + Currency Toggle */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Volver atrás"
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#191B17] hover:bg-[#232620] border border-white/[0.08] flex items-center justify-center text-slate-200 transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        {/* 3-Segment Progress Track matching screenshot */}
        <div className="flex-1 grid grid-cols-3 gap-1.5" aria-hidden="true">
          <span className="h-1.5 rounded-full bg-salda-accent" />
          <span className="h-1.5 rounded-full bg-salda-accent" />
          <span
            className={`h-1.5 rounded-full transition-colors ${
              isStepReady ? 'bg-salda-accent/55' : 'bg-[#282B24]'
            }`}
          />
        </div>

        {/* Bs / $ Currency Switcher */}
        <div
          role="group"
          aria-label="Moneda de la tarjeta"
          className="inline-flex items-center p-0.5 rounded-full bg-salda-bg border border-white/[0.08] shrink-0"
        >
          <button
            type="button"
            onClick={() => handleCurrencyToggle('VES')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
              currency === 'VES'
                ? 'bg-salda-accent text-salda-accent-ink'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Bs
          </button>
          <button
            type="button"
            onClick={() => handleCurrencyToggle('USD')}
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors ${
              currency === 'USD'
                ? 'bg-salda-accent text-salda-accent-ink'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            $ USD
          </button>
        </div>
      </div>

      {/* Centered Card Network Icon + Dropdown */}
      <div className="flex flex-col items-center gap-1 sm:gap-1.5 pt-0.5 sm:pt-1 relative">
        <button
          type="button"
          onClick={() => setNetworkMenuOpen((o) => !o)}
          aria-label="Seleccionar red de tarjeta"
          aria-expanded={networkMenuOpen}
          className="flex flex-col items-center gap-1 sm:gap-1.5 group focus:outline-none"
        >
          <span className="w-11 h-11 sm:w-14 sm:h-14 rounded-2xl bg-[#1A1C18] border border-white/[0.08] group-hover:border-salda-accent/40 flex items-center justify-center transition-colors shadow-inner">
            <BankBrandEmblem institutionId={networkIconId} size="md" className="border-0 bg-transparent scale-90 sm:scale-100" />
          </span>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-300 group-hover:text-white">
            <span>{NETWORK_LABELS[cardNetwork]}</span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </span>
        </button>

        {networkMenuOpen && (
          <div
            role="menu"
            className="absolute top-[86px] z-30 w-52 rounded-2xl bg-salda-surface-hover border border-white/[0.12] shadow-2xl p-1.5 space-y-0.5"
          >
            {CREDIT_CARD_NETWORKS.map((net) => {
              const netKey = net.cardNetwork || 'otra';
              return (
                <button
                  key={net.id}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setCardNetwork(netKey);
                    setNetworkMenuOpen(false);
                  }}
                  className={`w-full px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-medium transition-colors ${
                    cardNetwork === netKey
                      ? 'bg-[#2C3321] text-salda-accent'
                      : 'text-slate-200 hover:bg-white/[0.06]'
                  }`}
                >
                  <BankBrandEmblem institutionId={net.id} size="xs" />
                  <span>{net.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Big Hero Credit Limit Input */}
      <div className="flex flex-col items-center text-center space-y-0.5 sm:space-y-1">
        <button
          type="button"
          onClick={() => setActiveField('creditLimit')}
          aria-label={`Editar límite de crédito (${currency})`}
          className={`px-4 py-1 sm:py-1.5 rounded-2xl transition-colors ${
            activeField === 'creditLimit'
              ? 'bg-white/[0.03] ring-1 ring-salda-accent/40'
              : 'hover:bg-white/[0.02]'
          }`}
        >
          <div className="flex items-baseline justify-center gap-2">
            <span className="text-lg sm:text-xl font-bold text-slate-400">
              {currency === 'VES' ? 'Bs' : '$'}
            </span>
            <span
              data-testid="card-hero-limit"
              className="font-display text-3xl sm:text-[42px] font-bold tracking-tight text-white tabular-nums leading-none"
            >
              {formattedHeroLimit}
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>Límite de crédito</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums text-salda-accent">{convertedLimitPreview}</span>
        </div>
      </div>

      {/* Linked Bank / Issuer Pill Selector */}
      <div className="flex justify-center relative">
        <button
          type="button"
          onClick={() => setBankPickerOpen((o) => !o)}
          aria-label="Cambiar banco o cuenta vinculada"
          aria-expanded={bankPickerOpen}
          className="inline-flex items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-salda-surface hover:bg-[#1D201A] border border-white/[0.08] transition-colors max-w-full"
        >
          <BankBrandEmblem institutionId={issuerInstitutionId} size="sm" />
          <div className="text-left min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs sm:text-sm font-semibold text-white truncate">
                {linkedAccount?.name || issuerMeta?.shortName || 'Banco'}
              </span>
              {(linkedAccount?.tag || issuerMeta?.category === 'banco') && (
                <span className="px-1.5 py-0.5 rounded-full bg-white/[0.08] text-[10px] font-medium text-slate-300">
                  {linkedAccount?.tag || 'Banco'}
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-400">
              {linkedAccount
                ? formatMoney(linkedAccount.balance, linkedAccount.currency)
                : issuerMeta?.name || 'Banco emisor'}
            </div>
          </div>
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        {bankPickerOpen && (
          <div
            role="listbox"
            aria-label="Elegir cuenta o banco"
            className="absolute top-14 z-30 w-[320px] sm:w-[360px] max-h-[352px] overflow-y-auto rounded-2xl bg-salda-surface-hover border border-white/[0.12] shadow-2xl p-2.5 space-y-1.5"
          >
            {bankAccounts.length > 0 && (
              <>
                <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Tus cuentas
                </div>
                {bankAccounts.map((acc) => (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => handlePickLinkedAccount(acc)}
                    className={`w-full px-2 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors ${
                      linkedAccount?.id === acc.id
                        ? 'bg-[#2C3321] text-salda-accent'
                        : 'text-slate-200 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <BankBrandEmblem account={acc} size="sm" />
                      <span className="truncate font-medium">{acc.name}</span>
                    </div>
                    <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                      {formatMoney(acc.balance, acc.currency)}
                    </span>
                  </button>
                ))}
              </>
            )}

            <div className="px-2 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Bancos de Venezuela
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {VENEZUELA_BANKS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => handlePickBankInstitution(b.id)}
                  className={`px-1.5 py-2 rounded-xl flex flex-col items-center gap-1 text-center text-[10px] transition-colors border ${
                    issuerInstitutionId === b.id && !linkedBankAccountId
                      ? 'bg-[#2C3321] border-salda-accent text-salda-accent'
                      : 'border-transparent text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  <BankBrandEmblem institutionId={b.id} size="sm" />
                  <span className="leading-tight line-clamp-1">{b.shortName}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Nombre + Últimos 4 Card matching screenshot */}
      <div className="rounded-2xl bg-salda-surface-alt border border-white/[0.08] divide-y divide-white/[0.06]">
        <div className="px-4 py-2 sm:py-3 flex items-center justify-between gap-3">
          <label htmlFor="cc-name-input" className="text-sm text-slate-300 shrink-0">
            Nombre
          </label>
          <div className="flex items-center gap-2 flex-1 justify-end min-w-0">
            <input
              id="cc-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setNameTouched(true);
                setName(e.target.value);
              }}
              placeholder="Credito Banesco"
              className="w-full text-right bg-transparent text-sm sm:text-base font-medium text-white placeholder:text-slate-500 outline-none"
            />
            <button
              type="button"
              onClick={() => setIsFavorite((f) => !f)}
              aria-label={isFavorite ? 'Quitar tarjeta de favoritas' : 'Marcar tarjeta como favorita'}
              aria-pressed={isFavorite}
              className={`p-1 rounded-full transition-colors ${
                isFavorite ? 'text-amber-400' : 'text-slate-500 hover:text-slate-300'
              }`}
            >
              <Star className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>

        <div
          className={`px-4 py-2 sm:py-3 flex items-center justify-between gap-3 transition-colors ${
            activeField === 'last4' ? 'bg-white/[0.03]' : ''
          }`}
        >
          <label htmlFor="cc-last4-input" className="text-sm text-slate-300 shrink-0">
            Últimos 4
          </label>
          <input
            id="cc-last4-input"
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={last4}
            onFocus={() => setActiveField('last4')}
            onChange={(e) => {
              setActiveField('last4');
              setLast4(e.target.value.replace(/\D/g, '').slice(0, 4));
            }}
            placeholder="7584"
            className="w-28 text-right bg-transparent font-mono tabular-nums text-sm sm:text-base font-medium text-white placeholder:text-slate-500 outline-none"
          />
        </div>
      </div>

      {/* Horizontal Scrollable Parameter Chips matching both screenshots */}
      <div
        role="group"
        aria-label="Parámetros de corte y pago"
        className="flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar"
      >
        <button
          type="button"
          onClick={() => setActiveField('cutoffDay')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-full border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            activeField === 'cutoffDay'
              ? 'bg-salda-surface-selected border-salda-accent text-salda-accent'
              : 'bg-[#171915] border-white/[0.08] text-slate-200 hover:border-white/20'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span className="font-mono tabular-nums">Corte: {cutoffDayStr || '—'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveField('dueDay')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-full border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            activeField === 'dueDay'
              ? 'bg-salda-surface-selected border-salda-accent text-salda-accent'
              : 'bg-[#171915] border-white/[0.08] text-slate-200 hover:border-white/20'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span className="font-mono tabular-nums">Pago: {dueDayStr || '—'}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveField('minPayment')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-full border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            activeField === 'minPayment'
              ? 'bg-salda-surface-selected border-salda-accent text-salda-accent'
              : 'bg-[#171915] border-white/[0.08] text-slate-200 hover:border-white/20'
          }`}
        >
          <Banknote className="w-3.5 h-3.5" />
          <span className="font-mono tabular-nums">
            Mín: {formatMoney(numericMin, currency)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveField('balance')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-full border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
            activeField === 'balance'
              ? 'bg-salda-surface-selected border-salda-accent text-salda-accent'
              : 'bg-[#171915] border-white/[0.08] text-slate-200 hover:border-white/20'
          }`}
        >
          <Receipt className="w-3.5 h-3.5" />
          <span className="font-mono tabular-nums">
            Debes: {formatMoney(numericBalance, currency)}
          </span>
        </button>
      </div>

      {/* Natural-Language Statement Forecast Sentence matching screenshot */}
      <div className="text-center space-y-0.5 px-2">
        <p data-testid="card-cycle-sentence" className="text-xs text-slate-400 leading-snug sm:leading-relaxed">
          {cycleInfo.sentence}
        </p>
        <p className="text-[11px] font-medium text-salda-accent/90">
          Teclado activo: {FIELD_LABELS[activeField]}
        </p>
      </div>

      {error && (
        <p role="alert" className="text-center text-xs text-rose-400 font-medium">
          {error}
        </p>
      )}

      {/* Custom Numeric Keypad + Lime ">" Submit Button matching screenshot */}
      <div
        role="group"
        aria-label="Teclado numérico de tarjeta"
        className="grid grid-cols-4 gap-1.5 sm:gap-2 pt-0.5"
      >
        {/* Row 1: 1, 2, 3, C */}
        {(['1', '2', '3'] as const).map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => handleKeypadPress(digit)}
            className="h-10 sm:h-12 rounded-full bg-[#171915] hover:bg-[#22251F] active:scale-95 border border-white/[0.06] text-base sm:text-lg font-medium text-white transition-all"
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          onClick={() => handleKeypadPress('clear')}
          aria-label="Limpiar campo"
          className="h-10 sm:h-12 rounded-full bg-[#171915] hover:bg-[#251E15] active:scale-95 border border-white/[0.06] text-base sm:text-lg font-bold text-amber-400 transition-all"
        >
          C
        </button>

        {/* Row 2: 4, 5, 6, > (Lime Confirm/Save) */}
        {(['4', '5', '6'] as const).map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => handleKeypadPress(digit)}
            className="h-10 sm:h-12 rounded-full bg-[#171915] hover:bg-[#22251F] active:scale-95 border border-white/[0.06] text-base sm:text-lg font-medium text-white transition-all"
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          onClick={handleSave}
          aria-label={editingAccount ? 'Guardar cambios de tarjeta' : 'Guardar tarjeta de crédito'}
          className="h-10 sm:h-12 rounded-full bg-salda-accent hover:bg-salda-accent-hover active:scale-95 text-salda-accent-ink font-bold flex items-center justify-center shadow-lg transition-all"
        >
          <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6 stroke-[2.75]" />
        </button>

        {/* Row 3: 7, 8, 9, . (decimal for money fields) */}
        {(['7', '8', '9'] as const).map((digit) => (
          <button
            key={digit}
            type="button"
            onClick={() => handleKeypadPress(digit)}
            className="h-10 sm:h-12 rounded-full bg-[#171915] hover:bg-[#22251F] active:scale-95 border border-white/[0.06] text-base sm:text-lg font-medium text-white transition-all"
          >
            {digit}
          </button>
        ))}
        {activeField === 'creditLimit' || activeField === 'minPayment' || activeField === 'balance' ? (
          <button
            type="button"
            onClick={() => handleKeypadPress('.')}
            aria-label="Punto decimal"
            className="h-10 sm:h-12 rounded-full bg-salda-surface-alt hover:bg-[#1E211B] active:scale-95 border border-white/[0.04] text-base sm:text-lg font-semibold text-slate-300 transition-all"
          >
            .
          </button>
        ) : (
          <span aria-hidden="true" className="h-10 sm:h-12" />
        )}

        {/* Row 4: 00, 0, Backspace, spacer */}
        <button
          type="button"
          onClick={() => handleKeypadPress('00')}
          className="h-10 sm:h-12 rounded-full bg-[#171915] hover:bg-[#22251F] active:scale-95 border border-white/[0.06] text-base sm:text-lg font-medium text-white transition-all"
        >
          00
        </button>
        <button
          type="button"
          onClick={() => handleKeypadPress('0')}
          className="h-10 sm:h-12 rounded-full bg-[#171915] hover:bg-[#22251F] active:scale-95 border border-white/[0.06] text-base sm:text-lg font-medium text-white transition-all"
        >
          0
        </button>
        <button
          type="button"
          onClick={() => handleKeypadPress('backspace')}
          aria-label="Borrar último dígito"
          className="h-10 sm:h-12 rounded-full bg-[#171915] hover:bg-[#22251F] active:scale-95 border border-white/[0.06] text-slate-200 flex items-center justify-center transition-all"
        >
          <Delete className="w-5 h-5" />
        </button>
        <span aria-hidden="true" className="h-10 sm:h-12" />
      </div>
    </div>
  );
};
