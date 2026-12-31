export type DebtProvider =
  | 'cashea'
  | 'krece'
  | 'ubii'
  | 'tarjeta_credito'
  | 'prestamo'
  | 'otro';

export type PaymentFrequency = 'quincenal' | 'mensual' | 'semanal';

export type DebtStatus = 'activa' | 'saldada';

export type AccountKind =
  | 'banco'
  | 'billetera_ubii'
  | 'tarjeta_credito'
  | 'efectivo';

export type PayoffStrategy = 'avalancha' | 'bola_de_nieve';

export type CurrencyCode = 'USD' | 'VES' | 'EUR' | 'USDT';

export type RateSourceMode = 'bcv' | 'paralelo' | 'usdt' | 'manual';

export interface ExchangeRates {
  bcvUsdVes: number;
  bcvEurVes: number;
  parallelUsdVes: number;
  usdtVes: number;
  manualUsdVes: number;
  activeRateSource: RateSourceMode;
}

export type WidgetId =
  | 'kpis'
  | 'payoff_chart'
  | 'upcoming_timeline'
  | 'ai_advisor'
  | 'accounts_cards'
  | 'debts_overview';

export type CustomAppIcon = 'bag' | 'store' | 'bolt' | 'wallet' | 'card' | 'sparkles';

export interface CustomFinancingApp {
  id: string;
  name: string;
  color: string;
  icon: CustomAppIcon;
  defaultInitialPercent: number;
  defaultInstallments: number;
  defaultFrequency: PaymentFrequency;
  defaultApr: number;
}

export interface DebtItem {
  id: string;
  userId: string;
  title: string;
  provider: DebtProvider;
  customProviderId?: string;
  customProviderName?: string;
  customProviderColor?: string;
  customProviderIcon?: CustomAppIcon;
  currency?: 'USD' | 'VES';
  totalAmount: number;
  initialPaid: number;
  remainingAmount: number;
  interestRateApr: number;
  frequency: PaymentFrequency;
  totalInstallments: number;
  paidInstallments: number;
  installmentAmount: number;
  nextDueDate: string; // YYYY-MM-DD
  purchaseDate?: string; // YYYY-MM-DD
  cutoffDay?: number;
  dueDay?: number;
  creditLimit?: number;
  linkedAccountId: string;
  status: DebtStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CardNetwork = 'visa' | 'mastercard' | 'amex' | 'otra';

export interface FinancialAccount {
  id: string;
  userId: string;
  name: string;
  kind: AccountKind;
  institutionId?: string;
  cardNetwork?: CardNetwork;
  last4?: string;
  minPayment?: number;
  linkedBankAccountId?: string;
  tag?: string;
  isFavorite?: boolean;
  balance: number;
  creditLimit: number;
  cutoffDay: number;
  dueDay: number;
  currency: 'USD' | 'VES';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaydaySchedule {
  id: string;
  userId: string;
  label: string;
  amount: number;
  frequency: PaymentFrequency;
  dayOne: number;
  dayTwo: number;
  accountId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  debtId: string;
  debtTitle: string;
  amount: number;
  currency?: 'USD' | 'VES';
  paidDate: string;
  installmentNumber: number;
  accountId: string;
  createdAt?: unknown;
}

export type MovementType = 'ingreso' | 'gasto' | 'transferencia_tdc';

export type PaymentMethod =
  | 'pos_tarjeta'
  | 'pago_movil'
  | 'transferencia'
  | 'efectivo'
  | 'otro';

export interface MovementRecord {
  id: string;
  userId: string;
  type: MovementType;
  title: string;
  category: string;
  paymentMethod?: PaymentMethod;
  amount: number;
  currency: CurrencyCode;
  date: string; // YYYY-MM-DD
  accountId: string;
  destinationAccountId?: string;
  destinationAmount?: number;
  destinationCurrency?: CurrencyCode;
  linkedDebtId?: string;
  recurringId?: string;
  createdAt?: unknown;
}

export interface RecurringExpense {
  id: string;
  userId: string;
  title: string;
  category: string;
  amount: number;
  currency: CurrencyCode;
  frequency: PaymentFrequency;
  dueDay: number; // 1..31 for mensual/quincenal, 1..7 for semanal
  dueDayTwo?: number; // optional second day for quincenal
  accountId: string;
  active: boolean;
  paidDates?: string[]; // YYYY-MM-DD occurrences already marked paid
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MonthlyBudgetCategory {
  id: string;
  name: string;
  categoryKey: string;
  limitAmount: number;
  currency: 'USD' | 'VES';
  color: string;
  icon: string;
  includeDebtPayments?: boolean;
}

export interface MonthlyBudget {
  id: string;
  userId: string;
  monthKey: string; // YYYY-MM
  categories: MonthlyBudgetCategory[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SavingsGoalKind = 'emergencia' | 'generales' | 'meta';
export type SavingsGoalStatus = 'activa' | 'completada' | 'cumplida';

export interface SavingsGoal {
  id: string;
  userId: string;
  title: string;
  kind: SavingsGoalKind;
  targetAmount: number;
  savedAmount: number;
  currency: 'USD' | 'VES';
  deadlineDate?: string; // YYYY-MM-DD
  linkedAccountId?: string;
  status: SavingsGoalStatus;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BcvRateInfo {
  rate: number;
  eurRate?: number;
  parallelRate?: number;
  usdtRate?: number;
  source: string;
  updatedAt: string;
  isLive: boolean;
}

export interface UserPreferences {
  userId: string;
  widgetOrder: WidgetId[];
  hiddenWidgets: WidgetId[];
  alertDaysBefore: number;
  monthlyExtraBudget: number;
  strategy: PayoffStrategy;
  customFinancingApps?: CustomFinancingApp[];
  exchangeRates?: ExchangeRates;
  updatedAt?: unknown;
}

export interface AiAnalysisReminder {
  title: string;
  dueDate: string;
  urgency: 'alta' | 'media' | 'baja';
  advice: string;
  debtId?: string;
  accountId?: string;
  suggestedAmountUsd?: number;
}

export interface AiAnalysisResponse {
  summary: string;
  recommendedOrder: string[];
  reminders: AiAnalysisReminder[];
  actionTips: string[];
  generatedAt: string;
}
