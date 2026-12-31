import type { AccountKind, CurrencyCode, DebtProvider, ExchangeRates, PaymentFrequency } from '../types/finance';
import { fromUsdToCurrency, fromUsdWithRates, parseLocalDate, toUsdBalance } from './debtEngine';

export function formatMoney(amount: number, currency: CurrencyCode = 'USD'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (currency === 'VES') {
    return `Bs ${Math.round(safe).toLocaleString('es-VE', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;
  }
  if (currency === 'EUR') {
    return `€${safe.toLocaleString('es-ES', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  if (currency === 'USDT') {
    return `₮${safe.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `$${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDisplayMoney(
  amountUsd: number,
  options: {
    currency: CurrencyCode;
    exchangeRate: number;
    rates?: Partial<ExchangeRates>;
    masked?: boolean;
    showPlusSign?: boolean;
  }
): string {
  if (options.masked) {
    if (options.currency === 'VES') return 'Bs ••••••';
    if (options.currency === 'EUR') return '€ ••••';
    if (options.currency === 'USDT') return '₮ ••••';
    return '$ ••••';
  }
  const safeUsd = Number.isFinite(amountUsd) ? amountUsd : 0;
  const converted =
    options.currency === 'USD'
      ? safeUsd
      : options.currency === 'VES'
        ? safeUsd * Math.max(0.01, options.exchangeRate)
        : fromUsdWithRates(safeUsd, options.currency, options.exchangeRate, options.rates);
  const absFormatted = formatMoney(Math.abs(converted), options.currency);
  if (converted < -0.005) return `-${absFormatted}`;
  if (options.showPlusSign && converted > 0.005) return `+${absFormatted}`;
  return absFormatted;
}

export function formatAccountDualCurrency(
  amount: number,
  accountCurrency: 'USD' | 'VES',
  exchangeRate = 52,
  masked = false
): { primary: string; secondary: string } {
  if (masked) {
    return accountCurrency === 'VES'
      ? { primary: 'Bs ••••••', secondary: '$ ••••' }
      : { primary: '$ ••••', secondary: 'Bs ••••••' };
  }
  if (accountCurrency === 'VES') {
    const usdEquiv = toUsdBalance(amount, 'VES', exchangeRate);
    return {
      primary: formatMoney(amount, 'VES'),
      secondary: formatMoney(usdEquiv, 'USD'),
    };
  }
  const vesEquiv = fromUsdToCurrency(amount, 'VES', exchangeRate);
  return {
    primary: formatMoney(amount, 'USD'),
    secondary: formatMoney(vesEquiv, 'VES'),
  };
}

export function formatShortDate(dateStr: string): string {
  const date = parseLocalDate(dateStr);
  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatMonthYear(dateStr: string): string {
  const date = parseLocalDate(dateStr);
  const month = date.toLocaleDateString('es-ES', { month: 'long' });
  const capitalizedMonth = month.charAt(0).toUpperCase() + month.slice(1);
  return `${capitalizedMonth} ${date.getFullYear()}`;
}

export function getProviderLabel(provider: DebtProvider, customName?: string): string {
  if (customName && customName.trim()) {
    return customName.trim();
  }
  const map: Record<DebtProvider, string> = {
    cashea: 'Cashea',
    krece: 'Krece',
    ubii: 'UBII',
    tarjeta_credito: 'Tarjeta de Crédito',
    prestamo: 'Préstamo',
    otro: 'Otro',
  };
  return map[provider];
}

export function getFrequencyLabel(freq: PaymentFrequency): string {
  const map: Record<PaymentFrequency, string> = {
    quincenal: 'Quincenal',
    mensual: 'Mensual',
    semanal: 'Semanal',
  };
  return map[freq];
}

export function getAccountKindLabel(kind: AccountKind): string {
  const map: Record<AccountKind, string> = {
    banco: 'Cuenta Bancaria',
    billetera_ubii: 'Billetera',
    tarjeta_credito: 'Tarjeta de Crédito',
    efectivo: 'Efectivo',
  };
  return map[kind];
}
