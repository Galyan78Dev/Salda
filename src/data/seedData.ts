import type {
  DebtItem,
  FinancialAccount,
  MonthlyBudget,
  MovementRecord,
  PaydaySchedule,
  PaymentRecord,
  RecurringExpense,
  SavingsGoal,
  UserPreferences,
  WidgetId,
} from '../types/finance';
import { formatMonthKey, getPreviousMonthKey } from '../utils/budgetGoalsEngine';
import { addPeriodToDate, formatLocalDate } from '../utils/debtEngine';

export const DEFAULT_WIDGET_ORDER: WidgetId[] = [
  'kpis',
  'payoff_chart',
  'upcoming_timeline',
  'ai_advisor',
  'accounts_cards',
  'debts_overview',
];

export const WIDGET_CATALOG: Record<
  WidgetId,
  { title: string; description: string }
> = {
  kpis: {
    title: 'Resumen Ejecutivo y Fecha Cero',
    description: 'Deuda total, liquidez disponible, cuotas del mes y fecha estimada libre de deudas.',
  },
  payoff_chart: {
    title: 'Proyección y Gráficos de Progreso',
    description: 'Curva de reducción de deuda, comparativa con abono extra y distribución por método.',
  },
  upcoming_timeline: {
    title: 'Cuotas Pendientes y Días de Cobro',
    description: 'Alertas anticipadas de vencimiento cruzadas con tus fechas de cobro.',
  },
  ai_advisor: {
    title: 'Asistente IA y Recordatorios',
    description: 'Priorización automática y recordatorios personalizados impulsados por IA.',
  },
  accounts_cards: {
    title: 'Cuentas y Tarjetas de Crédito',
    description: 'Saldos en banco, UBII, efectivo y porcentaje de uso de tus tarjetas.',
  },
  debts_overview: {
    title: 'Mis Deudas y Financiamientos',
    description: 'Avance de cuotas para Cashea, Krece, UBII, tarjetas y préstamos.',
  },
};

export function createSeedData(userId = 'demo-user'): {
  accounts: FinancialAccount[];
  debts: DebtItem[];
  paydays: PaydaySchedule[];
  payments: PaymentRecord[];
  movements: MovementRecord[];
  recurrings: RecurringExpense[];
  budgets: MonthlyBudget[];
  goals: SavingsGoal[];
  preferences: UserPreferences;
} {
  const today = new Date();
  const todayStr = formatLocalDate(today);
  const currentMonthKey = formatMonthKey(today.getFullYear(), today.getMonth());
  const prevMonthKey = getPreviousMonthKey(currentMonthKey);
  const in2Days = formatLocalDate(new Date(today.getTime() + 2 * 86400000));
  const in5Days = formatLocalDate(new Date(today.getTime() + 5 * 86400000));
  const in9Days = formatLocalDate(new Date(today.getTime() + 9 * 86400000));
  const in12Days = formatLocalDate(new Date(today.getTime() + 12 * 86400000));

  const accounts: FinancialAccount[] = [
    {
      id: 'acc-banesco',
      userId,
      name: 'Banesco',
      kind: 'banco',
      institutionId: 'banesco',
      tag: 'Principal',
      isFavorite: true,
      balance: 18200.0,
      creditLimit: 0,
      cutoffDay: 0,
      dueDay: 0,
      currency: 'VES',
    },
    {
      id: 'acc-ubii',
      userId,
      name: 'Ubii Pagos',
      kind: 'billetera_ubii',
      institutionId: 'ubii',
      tag: 'Gastos diarios',
      isFavorite: false,
      balance: 5200.0,
      creditLimit: 0,
      cutoffDay: 0,
      dueDay: 0,
      currency: 'VES',
    },
    {
      id: 'acc-tdc-mercantil',
      userId,
      name: 'Mercantil Visa Clásica',
      kind: 'tarjeta_credito',
      institutionId: 'mercantil',
      cardNetwork: 'visa',
      tag: 'Crédito',
      isFavorite: true,
      balance: 310.0,
      creditLimit: 600.0,
      cutoffDay: 18,
      dueDay: 28,
      currency: 'USD',
    },
    {
      id: 'acc-efectivo',
      userId,
      name: 'Reserva Efectivo $',
      kind: 'efectivo',
      institutionId: 'efectivo_usd',
      tag: 'Ahorro',
      isFavorite: false,
      balance: 285.0,
      creditLimit: 0,
      cutoffDay: 0,
      dueDay: 0,
      currency: 'USD',
    },
  ];

  const debts: DebtItem[] = [
    {
      id: 'debt-cashea-1',
      userId,
      title: 'Cashea · Zapatillas Nike & Hogar',
      provider: 'cashea',
      totalAmount: 240,
      initialPaid: 96,
      remainingAmount: 96,
      interestRateApr: 0,
      frequency: 'quincenal',
      totalInstallments: 3,
      paidInstallments: 1,
      installmentAmount: 48,
      nextDueDate: in2Days,
      linkedAccountId: 'acc-banesco',
      status: 'activa',
      notes: 'Compra sin interés en 3 cuotas quincenales',
    },
    {
      id: 'debt-krece-1',
      userId,
      title: 'Krece · Smartphone Redmi Note',
      provider: 'krece',
      totalAmount: 360,
      initialPaid: 126,
      remainingAmount: 195,
      interestRateApr: 12,
      frequency: 'quincenal',
      totalInstallments: 6,
      paidInstallments: 1,
      installmentAmount: 39,
      nextDueDate: in5Days,
      linkedAccountId: 'acc-banesco',
      status: 'activa',
      notes: 'Cuota quincenal automática',
    },
    {
      id: 'debt-ubii-1',
      userId,
      title: 'UBII Crédito · Línea Express',
      provider: 'ubii',
      totalAmount: 280,
      initialPaid: 0,
      remainingAmount: 210,
      interestRateApr: 18,
      frequency: 'quincenal',
      totalInstallments: 8,
      paidInstallments: 2,
      installmentAmount: 35,
      nextDueDate: in9Days,
      linkedAccountId: 'acc-ubii',
      status: 'activa',
      notes: 'Debitar desde Billetera UBII',
    },
    {
      id: 'debt-tdc-1',
      userId,
      title: 'Mercantil Visa Clásica',
      provider: 'tarjeta_credito',
      totalAmount: 380,
      initialPaid: 0,
      remainingAmount: 310,
      interestRateApr: 36,
      frequency: 'mensual',
      totalInstallments: 6,
      paidInstallments: 1,
      installmentAmount: 62,
      nextDueDate: in12Days,
      cutoffDay: 18,
      dueDay: 28,
      creditLimit: 600,
      linkedAccountId: 'acc-tdc-mercantil',
      status: 'activa',
      notes: 'Prioridad alta por tasa de interés anual',
    },
  ];

  const paydays: PaydaySchedule[] = [
    {
      id: 'payday-quincena',
      userId,
      label: 'Nómina Quincenal',
      amount: 460,
      frequency: 'quincenal',
      dayOne: 15,
      dayTwo: 30,
      accountId: 'acc-banesco',
    },
    {
      id: 'payday-freelance',
      userId,
      label: 'Ingreso Freelance / Bonos',
      amount: 160,
      frequency: 'mensual',
      dayOne: 22,
      dayTwo: 0,
      accountId: 'acc-ubii',
    },
  ];

  const payments: PaymentRecord[] = [
    {
      id: 'pay-hist-1',
      userId,
      debtId: 'debt-cashea-1',
      debtTitle: 'Cashea · Zapatillas Nike & Hogar',
      amount: 48,
      paidDate: addPeriodToDate(todayStr, 'quincenal', -1),
      installmentNumber: 1,
      accountId: 'acc-banesco',
    },
    {
      id: 'pay-hist-2',
      userId,
      debtId: 'debt-ubii-1',
      debtTitle: 'UBII Crédito · Línea Express',
      amount: 35,
      paidDate: addPeriodToDate(todayStr, 'quincenal', -1),
      installmentNumber: 2,
      accountId: 'acc-ubii',
    },
  ];

  const preferences: UserPreferences = {
    userId,
    widgetOrder: [...DEFAULT_WIDGET_ORDER],
    hiddenWidgets: [],
    alertDaysBefore: 3,
    monthlyExtraBudget: 60,
    strategy: 'avalancha',
  };

  const movements: MovementRecord[] = [];

  // Seed previous month budget so "Copiar del mes anterior" works immediately while current month opens on "Sin presupuesto"
  const budgets: MonthlyBudget[] = [
    {
      id: `budget-${prevMonthKey}`,
      userId,
      monthKey: prevMonthKey,
      categories: [
        {
          id: 'bcat-prev-comida',
          name: 'Comida y Mercado',
          categoryKey: 'Comida',
          limitAmount: 160,
          currency: 'USD',
          color: '#38BDF8',
          icon: 'utensils',
        },
        {
          id: 'bcat-prev-transporte',
          name: 'Transporte',
          categoryKey: 'Transporte',
          limitAmount: 45,
          currency: 'USD',
          color: '#38BDF8',
          icon: 'car',
        },
        {
          id: 'bcat-prev-servicios',
          name: 'Servicios y Datos',
          categoryKey: 'Servicios',
          limitAmount: 50,
          currency: 'USD',
          color: '#FACC15',
          icon: 'bolt',
        },
        {
          id: 'bcat-prev-compras',
          name: 'Compras / POS',
          categoryKey: 'Compras',
          limitAmount: 65,
          currency: 'USD',
          color: '#F472B6',
          icon: 'bag',
        },
      ],
    },
  ];

  const goals: SavingsGoal[] = [
    {
      id: 'goal-emergencia',
      userId,
      title: 'Fondo de Emergencia',
      kind: 'emergencia',
      targetAmount: 50,
      savedAmount: 0,
      currency: 'USD',
      status: 'activa',
      notes: 'Colchón rápido para imprevistos o cuotas urgentes',
    },
    {
      id: 'goal-generales',
      userId,
      title: 'Ahorros Generales',
      kind: 'generales',
      targetAmount: 400,
      savedAmount: 145.02,
      currency: 'USD',
      status: 'activa',
      notes: 'Reserva libre mensual en dólares o bolívares',
    },
  ];

  const recurrings: RecurringExpense[] = [
    {
      id: 'rec-internet',
      userId,
      title: 'Internet / Fibra',
      category: 'Servicios',
      amount: 25,
      currency: 'USD',
      frequency: 'mensual',
      dueDay: Math.min(28, Math.max(1, today.getDate() + 4)),
      accountId: 'acc-banesco',
      active: true,
      paidDates: [],
      notes: 'Plan residencial mensual',
    },
    {
      id: 'rec-streaming',
      userId,
      title: 'Streaming (Netflix)',
      category: 'Entretenimiento',
      amount: 8,
      currency: 'USD',
      frequency: 'mensual',
      dueDay: 26,
      accountId: 'acc-ubii',
      active: true,
      paidDates: [],
      notes: 'Suscripción mensual automática',
    },
  ];

  return { accounts, debts, paydays, payments, movements, recurrings, budgets, goals, preferences };
}
