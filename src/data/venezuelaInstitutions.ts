import type { AccountKind, CardNetwork, FinancialAccount } from '../types/finance';

export type InstitutionCategory = 'banco' | 'billetera' | 'efectivo' | 'tarjeta';

export interface InstitutionOption {
  id: string;
  name: string;
  shortName: string;
  category: InstitutionCategory;
  defaultKind: AccountKind;
  defaultCurrency: 'USD' | 'VES';
  primaryColor: string;
  secondaryColor: string;
  surfaceTint: string;
  cardNetwork?: CardNetwork;
  logoUrl?: string;
  logoFit?: 'card' | 'icon';
}

export const VENEZUELA_BANKS: InstitutionOption[] = [
  {
    id: 'bdv',
    name: 'Banco de Venezuela',
    shortName: 'BDV',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#D61F2C',
    secondaryColor: '#003876',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/bdv.png',
  },
  {
    id: 'banesco',
    name: 'Banesco',
    shortName: 'Banesco',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#007953',
    secondaryColor: '#E31837',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/banesco.png',
  },
  {
    id: 'provincial',
    name: 'BBVA Provincial',
    shortName: 'Provincial',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#004481',
    secondaryColor: '#2DCCCD',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/provincial.png',
  },
  {
    id: 'mercantil',
    name: 'Mercantil',
    shortName: 'Mercantil',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#0056A3',
    secondaryColor: '#F58220',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/mercantil.png',
  },
  {
    id: 'bnc',
    name: 'BNC (Banco Nacional de Crédito)',
    shortName: 'BNC',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#004E92',
    secondaryColor: '#F37021',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/bnc.png',
  },
  {
    id: 'bicentenario',
    name: 'Banco Bicentenario del Pueblo',
    shortName: 'Bicentenario',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#2563EB',
    secondaryColor: '#FACC15',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/bicentenario.png',
  },
  {
    id: 'bancamiga',
    name: 'Bancamiga',
    shortName: 'Bancamiga',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#009A44',
    secondaryColor: '#8DC63F',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/bancamiga.png',
  },
  {
    id: 'tesoro',
    name: 'Banco del Tesoro',
    shortName: 'Tesoro',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#1D4ED8',
    secondaryColor: '#D4AF37',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/tesoro.png',
  },
  {
    id: 'exterior',
    name: 'Banco Exterior',
    shortName: 'Exterior',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#00529B',
    secondaryColor: '#F7941D',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/exterior.png',
  },
  {
    id: 'venezolano_credito',
    name: 'Venezolano de Crédito',
    shortName: 'Venezolano',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#004B44',
    secondaryColor: '#0F766E',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/venezolano_credito.png',
  },
  {
    id: 'plaza',
    name: 'Banco Plaza',
    shortName: 'Plaza',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#111827',
    secondaryColor: '#4B5563',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/plaza.png',
  },
  {
    id: 'bancaribe',
    name: 'Bancaribe',
    shortName: 'Bancaribe',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#0072CE',
    secondaryColor: '#38BDF8',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/bancaribe.png',
  },
  {
    id: 'sofitasa',
    name: 'Banco Sofitasa',
    shortName: 'Sofitasa',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#004B93',
    secondaryColor: '#E31837',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/sofitasa.png',
  },
  {
    id: 'caroni',
    name: 'Banco Caroní',
    shortName: 'Caroní',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#8B7D5B',
    secondaryColor: '#A89B74',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/caroni.png',
  },
  {
    id: 'activo',
    name: 'Banco Activo',
    shortName: 'Activo',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#1E2975',
    secondaryColor: '#4F46E5',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/activo.png',
  },
  {
    id: 'delsur',
    name: 'DelSur Banco Universal',
    shortName: 'DelSur',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#E31837',
    secondaryColor: '#FACC15',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/delsur.png',
  },
  {
    id: 'banplus',
    name: 'Banplus',
    shortName: 'Banplus',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#005596',
    secondaryColor: '#94A3B8',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/banplus.png',
  },
  {
    id: 'cien_banco',
    name: '100% Banco',
    shortName: '100% Banco',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#1E3A8A',
    secondaryColor: '#F97316',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/cien_banco.png',
  },
  {
    id: 'mi_banco',
    name: 'Mi Banco',
    shortName: 'Mi Banco',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#0EA5E9',
    secondaryColor: '#F97316',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/mi_banco.png',
  },
  {
    id: 'bancrecer',
    name: 'Bancrecer',
    shortName: 'Bancrecer',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#D61F2C',
    secondaryColor: '#F26522',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/bancrecer.png',
  },
  {
    id: 'bfc',
    name: 'BFC (Banco Fondo Común)',
    shortName: 'BFC',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'VES',
    primaryColor: '#004B9B',
    secondaryColor: '#F59E0B',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/banks/bfc.png',
  },
  {
    id: 'otro_banco',
    name: 'Otro Banco',
    shortName: 'Otro',
    category: 'banco',
    defaultKind: 'banco',
    defaultCurrency: 'USD',
    primaryColor: '#64748B',
    secondaryColor: '#94A3B8',
    surfaceTint: '#1A1F26',
  },
];

export const VENEZUELA_WALLETS_AND_CASH: InstitutionOption[] = [
  {
    id: 'binance',
    name: 'Binance',
    shortName: 'Binance',
    category: 'billetera',
    defaultKind: 'billetera_ubii',
    defaultCurrency: 'USD',
    primaryColor: '#F3BA2F',
    secondaryColor: '#FDE047',
    surfaceTint: '#11161D',
    logoUrl: '/assets/wallets/binance.png',
    logoFit: 'icon',
  },
  {
    id: 'kontigo',
    name: 'Kontigo',
    shortName: 'Kontigo',
    category: 'billetera',
    defaultKind: 'billetera_ubii',
    defaultCurrency: 'USD',
    primaryColor: '#FF6B00',
    secondaryColor: '#FF9A3C',
    surfaceTint: '#2E1403',
    logoUrl: '/assets/wallets/kontigo.png',
    logoFit: 'icon',
  },
  {
    id: 'todoticket',
    name: 'Todoticket',
    shortName: 'Todoticket',
    category: 'billetera',
    defaultKind: 'billetera_ubii',
    defaultCurrency: 'VES',
    primaryColor: '#FF5A00',
    secondaryColor: '#FF8A3D',
    surfaceTint: '#2E1102',
    logoUrl: '/assets/wallets/todoticket.png',
    logoFit: 'icon',
  },
  {
    id: 'ubii',
    name: 'Ubii Pagos',
    shortName: 'Ub App',
    category: 'billetera',
    defaultKind: 'billetera_ubii',
    defaultCurrency: 'VES',
    primaryColor: '#009FE3',
    secondaryColor: '#38BDF8',
    surfaceTint: '#0A2233',
    logoUrl: '/assets/wallets/ubii.png',
    logoFit: 'icon',
  },
  {
    id: 'wally',
    name: 'Wally',
    shortName: 'Wally',
    category: 'billetera',
    defaultKind: 'billetera_ubii',
    defaultCurrency: 'USD',
    primaryColor: '#6D28D9',
    secondaryColor: '#F59E0B',
    surfaceTint: '#1E1138',
    logoUrl: '/assets/wallets/wally.png',
    logoFit: 'icon',
  },
  {
    id: 'zinli',
    name: 'Zinli',
    shortName: 'Zinli',
    category: 'billetera',
    defaultKind: 'billetera_ubii',
    defaultCurrency: 'USD',
    primaryColor: '#5B3FD3',
    secondaryColor: '#34D399',
    surfaceTint: '#1D1433',
    logoUrl: '/assets/wallets/zinli.png',
    logoFit: 'icon',
  },
  {
    id: 'quantfury',
    name: 'Quantfury',
    shortName: 'Quantfury',
    category: 'billetera',
    defaultKind: 'billetera_ubii',
    defaultCurrency: 'USD',
    primaryColor: '#14B8A6',
    secondaryColor: '#0F172A',
    surfaceTint: '#07222B',
    logoUrl: '/assets/wallets/quantfury.png',
    logoFit: 'icon',
  },
  {
    id: 'avila_pay',
    name: 'Ávila Pay',
    shortName: 'Ávila Pay',
    category: 'billetera',
    defaultKind: 'billetera_ubii',
    defaultCurrency: 'VES',
    primaryColor: '#2563EB',
    secondaryColor: '#D97706',
    surfaceTint: '#FFFFFF',
    logoUrl: '/assets/wallets/avila_pay.png',
    logoFit: 'icon',
  },
  {
    id: 'coco_wallet',
    name: 'Coco Wallet',
    shortName: 'Coco Wallet',
    category: 'billetera',
    defaultKind: 'billetera_ubii',
    defaultCurrency: 'USD',
    primaryColor: '#4ADE80',
    secondaryColor: '#22C55E',
    surfaceTint: '#0D1410',
    logoUrl: '/assets/wallets/coco_wallet.png',
    logoFit: 'icon',
  },
  {
    id: 'efectivo_bs',
    name: 'Efectivo Bs',
    shortName: 'Efectivo Bs',
    category: 'efectivo',
    defaultKind: 'efectivo',
    defaultCurrency: 'VES',
    primaryColor: '#EA580C',
    secondaryColor: '#FB923C',
    surfaceTint: '#2B1609',
  },
  {
    id: 'efectivo_usd',
    name: 'Efectivo $',
    shortName: 'Efectivo $',
    category: 'efectivo',
    defaultKind: 'efectivo',
    defaultCurrency: 'USD',
    primaryColor: '#65A30D',
    secondaryColor: '#A3E635',
    surfaceTint: '#19240C',
  },
];

export const CREDIT_CARD_NETWORKS: InstitutionOption[] = [
  {
    id: 'visa',
    name: 'Visa',
    shortName: 'Visa',
    category: 'tarjeta',
    defaultKind: 'tarjeta_credito',
    defaultCurrency: 'USD',
    primaryColor: '#1A1F71',
    secondaryColor: '#F7B600',
    surfaceTint: '#111638',
    cardNetwork: 'visa',
  },
  {
    id: 'mastercard',
    name: 'Mastercard',
    shortName: 'Mastercard',
    category: 'tarjeta',
    defaultKind: 'tarjeta_credito',
    defaultCurrency: 'USD',
    primaryColor: '#EB001B',
    secondaryColor: '#F79E1B',
    surfaceTint: '#291211',
    cardNetwork: 'mastercard',
  },
  {
    id: 'amex',
    name: 'American Express',
    shortName: 'Amex',
    category: 'tarjeta',
    defaultKind: 'tarjeta_credito',
    defaultCurrency: 'USD',
    primaryColor: '#006FCF',
    secondaryColor: '#60A5FA',
    surfaceTint: '#0A2036',
    cardNetwork: 'amex',
  },
  {
    id: 'otra_tarjeta',
    name: 'Otra Tarjeta',
    shortName: 'Tarjeta',
    category: 'tarjeta',
    defaultKind: 'tarjeta_credito',
    defaultCurrency: 'USD',
    primaryColor: '#E11D48',
    secondaryColor: '#FB7185',
    surfaceTint: '#290E18',
    cardNetwork: 'otra',
  },
];

export const ALL_INSTITUTIONS: InstitutionOption[] = [
  ...VENEZUELA_BANKS,
  ...VENEZUELA_WALLETS_AND_CASH,
  ...CREDIT_CARD_NETWORKS,
];

export const ACCOUNT_TAGS = [
  'Principal',
  'Nómina',
  'Ahorro',
  'Crédito',
  'Fondo de emergencia',
  'Gastos diarios',
];

export function getInstitutionById(id?: string): InstitutionOption | undefined {
  if (!id) return undefined;
  return ALL_INSTITUTIONS.find((item) => item.id === id);
}

export function inferInstitutionId(account: Pick<FinancialAccount, 'name' | 'kind' | 'currency' | 'institutionId' | 'cardNetwork'>): string {
  if (account.institutionId && getInstitutionById(account.institutionId)) {
    return account.institutionId;
  }

  const lower = account.name.toLowerCase();
  if (lower.includes('banesco')) return 'banesco';
  if (lower.includes('venezolano')) return 'venezolano_credito';
  if (lower.includes('venezuela') || lower.includes('bdv')) return 'bdv';
  if (lower.includes('mercantil')) return 'mercantil';
  if (lower.includes('provincial') || lower.includes('bbva')) return 'provincial';
  if (lower.includes('bnc') || lower.includes('nacional de crédito') || lower.includes('nacional de credito')) return 'bnc';
  if (lower.includes('bancamiga')) return 'bancamiga';
  if (lower.includes('bancaribe')) return 'bancaribe';
  if (lower.includes('exterior')) return 'exterior';
  if (lower.includes('plaza')) return 'plaza';
  if (lower.includes('caroní') || lower.includes('caroni')) return 'caroni';
  if (lower.includes('activo')) return 'activo';
  if (lower.includes('delsur') || lower.includes('del sur')) return 'delsur';
  if (lower.includes('100%') || lower.includes('cien')) return 'cien_banco';
  if (lower.includes('banplus')) return 'banplus';
  if (lower.includes('tesoro')) return 'tesoro';
  if (lower.includes('bfc') || lower.includes('fondo común') || lower.includes('fondo comun')) return 'bfc';
  if (lower.includes('bancrecer')) return 'bancrecer';
  if (lower.includes('sofitasa')) return 'sofitasa';
  if (lower.includes('bicentenario') || lower.includes('bdt')) return 'bicentenario';
  if (lower.includes('mi banco')) return 'mi_banco';
  if (lower.includes('ubii') || lower.includes('ub app')) return 'ubii';
  if (lower.includes('todoticket') || lower.includes('alimentación') || lower.includes('alimentacion') || lower.includes('cestaticket')) return 'todoticket';
  if (lower.includes('binance') || lower.includes('usdt')) return 'binance';
  if (lower.includes('kontigo')) return 'kontigo';
  if (lower.includes('quantfury')) return 'quantfury';
  if (lower.includes('ávila') || lower.includes('avila')) return 'avila_pay';
  if (lower.includes('coco')) return 'coco_wallet';
  if (lower.includes('zinli')) return 'zinli';
  if (lower.includes('wally')) return 'wally';

  if (account.kind === 'tarjeta_credito') {
    if (account.cardNetwork === 'mastercard' || lower.includes('master')) return 'mastercard';
    if (account.cardNetwork === 'amex' || lower.includes('amex') || lower.includes('american')) return 'amex';
    if (account.cardNetwork === 'visa' || lower.includes('visa')) return 'visa';
    return 'otra_tarjeta';
  }
  if (account.kind === 'billetera_ubii') return 'ubii';
  if (account.kind === 'efectivo') {
    return account.currency === 'VES' ? 'efectivo_bs' : 'efectivo_usd';
  }
  return 'otro_banco';
}

export function inferCardNetwork(account: Pick<FinancialAccount, 'name' | 'kind' | 'cardNetwork' | 'institutionId'>): CardNetwork | undefined {
  if (account.cardNetwork) return account.cardNetwork;
  if (account.kind !== 'tarjeta_credito') return undefined;
  const lower = account.name.toLowerCase();
  if (account.institutionId === 'mastercard' || lower.includes('master')) return 'mastercard';
  if (account.institutionId === 'amex' || lower.includes('amex') || lower.includes('american')) return 'amex';
  if (account.institutionId === 'visa' || lower.includes('visa')) return 'visa';
  return 'otra';
}
