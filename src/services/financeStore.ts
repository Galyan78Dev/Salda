import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { createSeedData, DEFAULT_WIDGET_ORDER } from '../data/seedData';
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

const LOCAL_STORAGE_KEY = 'salda_finance_workspace_v1';

export interface WorkspaceState {
  debts: DebtItem[];
  accounts: FinancialAccount[];
  paydays: PaydaySchedule[];
  payments: PaymentRecord[];
  movements: MovementRecord[];
  recurrings: RecurringExpense[];
  budgets: MonthlyBudget[];
  goals: SavingsGoal[];
  preferences: UserPreferences;
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '');
  const randomPart =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `${cleanPrefix}-${randomPart}`.slice(0, 120);
}

export function loadLocalWorkspace(): WorkspaceState {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) {
      const seeded = createSeedData('demo-user');
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    const seeded = createSeedData('demo-user');
    return {
      debts: Array.isArray(parsed.debts) ? parsed.debts : seeded.debts,
      accounts: Array.isArray(parsed.accounts) ? parsed.accounts : seeded.accounts,
      paydays: Array.isArray(parsed.paydays) ? parsed.paydays : seeded.paydays,
      payments: Array.isArray(parsed.payments) ? parsed.payments : seeded.payments,
      movements: Array.isArray(parsed.movements) ? parsed.movements : [],
      recurrings: Array.isArray(parsed.recurrings) ? parsed.recurrings : seeded.recurrings,
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : seeded.budgets,
      goals:
        Array.isArray(parsed.goals) && parsed.goals.length > 0
          ? parsed.goals
          : seeded.goals,
      preferences: parsed.preferences
        ? {
            ...seeded.preferences,
            ...parsed.preferences,
            widgetOrder: normalizeWidgetOrder(parsed.preferences.widgetOrder),
            hiddenWidgets: Array.isArray(parsed.preferences.hiddenWidgets)
              ? parsed.preferences.hiddenWidgets.slice(0, 8)
              : [],
          }
        : seeded.preferences,
    };
  } catch {
    return createSeedData('demo-user');
  }
}

export function saveLocalWorkspace(state: WorkspaceState): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues in private browsing
  }
}

function normalizeWidgetOrder(order?: WidgetId[]): WidgetId[] {
  if (!Array.isArray(order) || order.length === 0) return [...DEFAULT_WIDGET_ORDER];
  const validSet = new Set<WidgetId>(DEFAULT_WIDGET_ORDER);
  const filtered = order.filter((id): id is WidgetId => validSet.has(id));
  for (const def of DEFAULT_WIDGET_ORDER) {
    if (!filtered.includes(def)) filtered.push(def);
  }
  return filtered.slice(0, 8);
}

function sanitizeDebtPayload(debt: DebtItem, userId: string, isCreate: boolean) {
  const base: Record<string, unknown> = {
    userId,
    title: debt.title.trim().slice(0, 100) || 'Deuda',
    provider: debt.provider,
    currency: debt.currency === 'VES' ? 'VES' : 'USD',
    totalAmount: Number(debt.totalAmount) || 0,
    initialPaid: Number(debt.initialPaid) || 0,
    remainingAmount: Math.max(0, Number(debt.remainingAmount) || 0),
    interestRateApr: Math.max(0, Number(debt.interestRateApr) || 0),
    frequency: debt.frequency,
    totalInstallments: Math.max(1, Math.min(360, Math.round(debt.totalInstallments || 1))),
    paidInstallments: Math.max(0, Math.round(debt.paidInstallments || 0)),
    installmentAmount: Math.max(0, Number(debt.installmentAmount) || 0),
    nextDueDate: /^\d{4}-\d{2}-\d{2}$/.test(debt.nextDueDate)
      ? debt.nextDueDate
      : new Date().toISOString().slice(0, 10),
    linkedAccountId: (debt.linkedAccountId || '').slice(0, 128),
    status: debt.status === 'saldada' ? 'saldada' : 'activa',
    updatedAt: serverTimestamp(),
  };

  if (debt.customProviderId) {
    base.customProviderId = debt.customProviderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  }
  if (debt.customProviderName) {
    base.customProviderName = debt.customProviderName.trim().slice(0, 50);
  }
  if (debt.customProviderColor && /^#[0-9a-fA-F]{3,8}$/.test(debt.customProviderColor)) {
    base.customProviderColor = debt.customProviderColor;
  }
  if (
    debt.customProviderIcon === 'bag' ||
    debt.customProviderIcon === 'store' ||
    debt.customProviderIcon === 'bolt' ||
    debt.customProviderIcon === 'wallet' ||
    debt.customProviderIcon === 'card' ||
    debt.customProviderIcon === 'sparkles'
  ) {
    base.customProviderIcon = debt.customProviderIcon;
  }
  if (debt.purchaseDate && /^\d{4}-\d{2}-\d{2}$/.test(debt.purchaseDate)) {
    base.purchaseDate = debt.purchaseDate;
  }
  if (typeof debt.cutoffDay === 'number') {
    base.cutoffDay = Math.max(0, Math.min(31, Math.round(debt.cutoffDay)));
  }
  if (typeof debt.dueDay === 'number') {
    base.dueDay = Math.max(0, Math.min(31, Math.round(debt.dueDay)));
  }
  if (typeof debt.creditLimit === 'number') {
    base.creditLimit = Math.max(0, Number(debt.creditLimit));
  }
  if (debt.notes) {
    base.notes = debt.notes.trim().slice(0, 300);
  }
  if (isCreate) {
    base.createdAt = serverTimestamp();
  }
  return base;
}

function sanitizeAccountPayload(account: FinancialAccount, userId: string, isCreate: boolean) {
  const cleanInstitution = (account.institutionId || '').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40);
  const cleanTag = (account.tag || '').trim().slice(0, 40);
  const payload: Record<string, unknown> = {
    userId,
    name: account.name.trim().slice(0, 80) || 'Cuenta',
    kind: account.kind,
    institutionId: cleanInstitution,
    tag: cleanTag,
    isFavorite: Boolean(account.isFavorite),
    balance: Number(account.balance) || 0,
    creditLimit: Math.max(0, Number(account.creditLimit) || 0),
    cutoffDay: Math.max(0, Math.min(31, Math.round(account.cutoffDay || 0))),
    dueDay: Math.max(0, Math.min(31, Math.round(account.dueDay || 0))),
    currency: account.currency === 'VES' ? 'VES' : 'USD',
    updatedAt: serverTimestamp(),
  };
  if (
    account.cardNetwork === 'visa' ||
    account.cardNetwork === 'mastercard' ||
    account.cardNetwork === 'amex' ||
    account.cardNetwork === 'otra'
  ) {
    payload.cardNetwork = account.cardNetwork;
  }
  if (account.last4) {
    const cleanLast4 = account.last4.replace(/\D/g, '').slice(0, 4);
    if (cleanLast4) payload.last4 = cleanLast4;
  }
  if (typeof account.minPayment === 'number' && Number.isFinite(account.minPayment) && account.minPayment >= 0) {
    payload.minPayment = Math.max(0, Number(account.minPayment));
  }
  if (account.linkedBankAccountId) {
    payload.linkedBankAccountId = account.linkedBankAccountId.slice(0, 128);
  }
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

function sanitizePaydayPayload(payday: PaydaySchedule, userId: string, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    userId,
    label: payday.label.trim().slice(0, 80) || 'Cobro',
    amount: Math.max(0, Number(payday.amount) || 0),
    frequency: payday.frequency,
    dayOne: Math.max(1, Math.min(31, Math.round(payday.dayOne || 15))),
    dayTwo: Math.max(0, Math.min(31, Math.round(payday.dayTwo || 0))),
    accountId: (payday.accountId || '').slice(0, 128),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

function sanitizePreferencesPayload(prefs: UserPreferences, userId: string) {
  const customApps = Array.isArray(prefs.customFinancingApps)
    ? prefs.customFinancingApps.slice(0, 20).map((app) => ({
        id: (app.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
        name: (app.name || 'App').trim().slice(0, 50),
        color: /^#[0-9a-fA-F]{3,8}$/.test(app.color || '') ? app.color : '#38BDF8',
        icon: app.icon || 'bag',
        defaultInitialPercent: Math.max(0, Math.min(95, Number(app.defaultInitialPercent) || 0)),
        defaultInstallments: Math.max(1, Math.min(360, Math.round(app.defaultInstallments || 4))),
        defaultFrequency:
          app.defaultFrequency === 'semanal' || app.defaultFrequency === 'mensual'
            ? app.defaultFrequency
            : 'quincenal',
        defaultApr: Math.max(0, Math.min(500, Number(app.defaultApr) || 0)),
      }))
    : [];

  const safeRates = prefs.exchangeRates
    ? {
        bcvUsdVes: Math.max(0.01, Number(prefs.exchangeRates.bcvUsdVes) || 52),
        bcvEurVes: Math.max(0.01, Number(prefs.exchangeRates.bcvEurVes) || 56.5),
        parallelUsdVes: Math.max(0.01, Number(prefs.exchangeRates.parallelUsdVes) || 60),
        usdtVes: Math.max(0.01, Number(prefs.exchangeRates.usdtVes) || 59.5),
        manualUsdVes: Math.max(0.01, Number(prefs.exchangeRates.manualUsdVes) || 52),
        activeRateSource:
          prefs.exchangeRates.activeRateSource === 'paralelo' ||
          prefs.exchangeRates.activeRateSource === 'usdt' ||
          prefs.exchangeRates.activeRateSource === 'manual'
            ? prefs.exchangeRates.activeRateSource
            : 'bcv',
      }
    : undefined;

  const basePrefs: Record<string, unknown> = {
    userId,
    widgetOrder: normalizeWidgetOrder(prefs.widgetOrder),
    hiddenWidgets: (prefs.hiddenWidgets || []).slice(0, 8),
    alertDaysBefore: Math.max(0, Math.min(30, Math.round(prefs.alertDaysBefore ?? 3))),
    monthlyExtraBudget: Math.max(0, Number(prefs.monthlyExtraBudget) || 0),
    strategy: prefs.strategy === 'bola_de_nieve' ? 'bola_de_nieve' : 'avalancha',
    customFinancingApps: customApps,
    updatedAt: serverTimestamp(),
  };
  if (safeRates) {
    basePrefs.exchangeRates = safeRates;
  }
  return basePrefs;
}

function sanitizeRecurringPayload(
  recurring: RecurringExpense,
  userId: string,
  isCreate: boolean
) {
  const safeCurrency =
    recurring.currency === 'VES' || recurring.currency === 'EUR' || recurring.currency === 'USDT'
      ? recurring.currency
      : 'USD';
  const safePaidDates = Array.isArray(recurring.paidDates)
    ? recurring.paidDates
        .filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
        .slice(-36)
    : [];

  const payload: Record<string, unknown> = {
    userId,
    title: recurring.title.trim().slice(0, 80) || 'Servicio recurrente',
    category: recurring.category.trim().slice(0, 40) || 'Servicios',
    amount: Math.max(0.01, Number(recurring.amount) || 0.01),
    currency: safeCurrency,
    frequency:
      recurring.frequency === 'semanal' || recurring.frequency === 'quincenal'
        ? recurring.frequency
        : 'mensual',
    dueDay: Math.max(1, Math.min(31, Math.round(recurring.dueDay || 1))),
    accountId: (recurring.accountId || '').slice(0, 128),
    active: Boolean(recurring.active),
    paidDates: safePaidDates,
    updatedAt: serverTimestamp(),
  };
  if (typeof recurring.dueDayTwo === 'number' && recurring.dueDayTwo > 0) {
    payload.dueDayTwo = Math.max(1, Math.min(31, Math.round(recurring.dueDayTwo)));
  }
  if (recurring.notes) {
    payload.notes = recurring.notes.trim().slice(0, 200);
  }
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

function sanitizeBudgetPayload(budget: MonthlyBudget, userId: string, isCreate: boolean) {
  const safeCategories = (budget.categories || []).slice(0, 25).map((cat) => ({
    id: (cat.id || generateSafeId('bcat')).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
    name: (cat.name || 'Categoría').trim().slice(0, 50),
    categoryKey: (cat.categoryKey || cat.name || 'General').trim().slice(0, 40),
    limitAmount: Math.max(0, Number(cat.limitAmount) || 0),
    currency: cat.currency === 'VES' ? 'VES' : 'USD',
    color: /^#[0-9a-fA-F]{3,8}$/.test(cat.color || '') ? cat.color : '#38BDF8',
    icon: (cat.icon || 'bag').slice(0, 24),
    includeDebtPayments: Boolean(cat.includeDebtPayments),
  }));

  const payload: Record<string, unknown> = {
    userId,
    monthKey: /^\d{4}-\d{2}$/.test(budget.monthKey)
      ? budget.monthKey
      : new Date().toISOString().slice(0, 7),
    categories: safeCategories,
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

function sanitizeGoalPayload(goal: SavingsGoal, userId: string, isCreate: boolean) {
  const payload: Record<string, unknown> = {
    userId,
    title: goal.title.trim().slice(0, 80) || 'Meta',
    kind:
      goal.kind === 'emergencia' || goal.kind === 'generales' ? goal.kind : 'meta',
    targetAmount: Math.max(0.01, Number(goal.targetAmount) || 0.01),
    savedAmount: Math.max(0, Number(goal.savedAmount) || 0),
    currency: goal.currency === 'VES' ? 'VES' : 'USD',
    status:
      goal.status === 'cumplida' || goal.status === 'completada'
        ? goal.status
        : 'activa',
    updatedAt: serverTimestamp(),
  };
  if (goal.deadlineDate && /^\d{4}-\d{2}-\d{2}$/.test(goal.deadlineDate)) {
    payload.deadlineDate = goal.deadlineDate;
  }
  if (goal.linkedAccountId) {
    payload.linkedAccountId = goal.linkedAccountId.slice(0, 128);
  }
  if (goal.notes) {
    payload.notes = goal.notes.trim().slice(0, 200);
  }
  if (isCreate) {
    payload.createdAt = serverTimestamp();
  }
  return payload;
}

export function subscribeUserWorkspace(
  userId: string,
  callbacks: {
    onDebts: (debts: DebtItem[]) => void;
    onAccounts: (accounts: FinancialAccount[]) => void;
    onPaydays: (paydays: PaydaySchedule[]) => void;
    onPayments: (payments: PaymentRecord[]) => void;
    onMovements: (movements: MovementRecord[]) => void;
    onRecurrings?: (recurrings: RecurringExpense[]) => void;
    onBudgets: (budgets: MonthlyBudget[]) => void;
    onGoals: (goals: SavingsGoal[]) => void;
    onPreferences: (prefs: UserPreferences | null) => void;
    onError: (err: Error) => void;
  }
): () => void {
  const unsubDebts = onSnapshot(
    query(collection(db, 'debts'), where('userId', '==', userId), limit(100)),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as DebtItem), id: d.id }));
      callbacks.onDebts(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'debts');
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubAccounts = onSnapshot(
    query(collection(db, 'accounts'), where('userId', '==', userId), limit(50)),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as FinancialAccount), id: d.id }));
      callbacks.onAccounts(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'accounts');
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubPaydays = onSnapshot(
    query(collection(db, 'paydays'), where('userId', '==', userId), limit(30)),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as PaydaySchedule), id: d.id }));
      callbacks.onPaydays(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'paydays');
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubPayments = onSnapshot(
    query(collection(db, 'payments'), where('userId', '==', userId), limit(100)),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as PaymentRecord), id: d.id }));
      callbacks.onPayments(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'payments');
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubMovements = onSnapshot(
    query(collection(db, 'movements'), where('userId', '==', userId), limit(100)),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as MovementRecord), id: d.id }));
      callbacks.onMovements(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'movements');
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubBudgets = onSnapshot(
    query(collection(db, 'budgets'), where('userId', '==', userId), limit(36)),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as MonthlyBudget), id: d.id }));
      callbacks.onBudgets(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'budgets');
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubGoals = onSnapshot(
    query(collection(db, 'goals'), where('userId', '==', userId), limit(50)),
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as SavingsGoal), id: d.id }));
      callbacks.onGoals(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, 'goals');
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubPrefs = onSnapshot(
    doc(db, 'userPreferences', userId),
    (snap) => {
      if (!snap.exists()) {
        callbacks.onPreferences(null);
        return;
      }
      const data = snap.data() as UserPreferences;
      callbacks.onPreferences({
        ...data,
        widgetOrder: normalizeWidgetOrder(data.widgetOrder),
        hiddenWidgets: Array.isArray(data.hiddenWidgets) ? data.hiddenWidgets : [],
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, `userPreferences/${userId}`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubRecurrings = callbacks.onRecurrings
    ? onSnapshot(
        query(collection(db, 'recurrings'), where('userId', '==', userId), limit(60)),
        (snap) => {
          const items = snap.docs.map((d) => ({ ...(d.data() as RecurringExpense), id: d.id }));
          callbacks.onRecurrings?.(items);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.LIST, 'recurrings');
          } catch (wrapped) {
            callbacks.onError(wrapped as Error);
          }
        }
      )
    : null;

  return () => {
    unsubDebts();
    unsubAccounts();
    unsubPaydays();
    unsubPayments();
    unsubMovements();
    unsubBudgets();
    unsubGoals();
    unsubPrefs();
    unsubRecurrings?.();
  };
}

export async function saveDebtCloud(debt: DebtItem, userId: string, isCreate: boolean) {
  const path = `debts/${debt.id}`;
  try {
    if (isCreate) {
      await setDoc(doc(db, 'debts', debt.id), sanitizeDebtPayload(debt, userId, true));
    } else {
      await updateDoc(doc(db, 'debts', debt.id), sanitizeDebtPayload(debt, userId, false));
    }
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteDebtCloud(debtId: string) {
  try {
    await deleteDoc(doc(db, 'debts', debtId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `debts/${debtId}`);
  }
}

export async function saveAccountCloud(
  account: FinancialAccount,
  userId: string,
  isCreate: boolean
) {
  const path = `accounts/${account.id}`;
  try {
    if (isCreate) {
      await setDoc(doc(db, 'accounts', account.id), sanitizeAccountPayload(account, userId, true));
    } else {
      await updateDoc(doc(db, 'accounts', account.id), sanitizeAccountPayload(account, userId, false));
    }
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteAccountCloud(accountId: string) {
  try {
    await deleteDoc(doc(db, 'accounts', accountId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `accounts/${accountId}`);
  }
}

export async function savePaydayCloud(payday: PaydaySchedule, userId: string, isCreate: boolean) {
  const path = `paydays/${payday.id}`;
  try {
    if (isCreate) {
      await setDoc(doc(db, 'paydays', payday.id), sanitizePaydayPayload(payday, userId, true));
    } else {
      await updateDoc(doc(db, 'paydays', payday.id), sanitizePaydayPayload(payday, userId, false));
    }
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deletePaydayCloud(paydayId: string) {
  try {
    await deleteDoc(doc(db, 'paydays', paydayId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `paydays/${paydayId}`);
  }
}

export async function recordPaymentCloud(params: {
  userId: string;
  updatedDebt: DebtItem;
  payment: PaymentRecord;
  updatedAccount?: FinancialAccount;
}) {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'debts', params.updatedDebt.id), {
      remainingAmount: params.updatedDebt.remainingAmount,
      paidInstallments: params.updatedDebt.paidInstallments,
      nextDueDate: params.updatedDebt.nextDueDate,
      status: params.updatedDebt.status,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'payments', params.payment.id), {
      userId: params.userId,
      debtId: params.payment.debtId,
      debtTitle: params.payment.debtTitle.slice(0, 100),
      amount: params.payment.amount,
      currency: params.payment.currency === 'VES' ? 'VES' : 'USD',
      paidDate: params.payment.paidDate,
      installmentNumber: params.payment.installmentNumber,
      accountId: params.payment.accountId,
      createdAt: serverTimestamp(),
    });
    if (params.updatedAccount) {
      batch.update(doc(db, 'accounts', params.updatedAccount.id), {
        balance: params.updatedAccount.balance,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'payments/batch');
  }
}

export async function recordMovementCloud(params: {
  userId: string;
  movement: MovementRecord;
  updatedAccount?: FinancialAccount;
}) {
  try {
    const batch = writeBatch(db);
    const safeCurr =
      params.movement.currency === 'VES' ||
      params.movement.currency === 'EUR' ||
      params.movement.currency === 'USDT'
        ? params.movement.currency
        : 'USD';
    const movData: Record<string, unknown> = {
      userId: params.userId,
      type:
        params.movement.type === 'ingreso'
          ? 'ingreso'
          : params.movement.type === 'transferencia_tdc'
            ? 'transferencia_tdc'
            : 'gasto',
      title: params.movement.title.trim().slice(0, 100) || 'Movimiento',
      category: params.movement.category.trim().slice(0, 40) || 'General',
      amount: Math.max(0.01, Number(params.movement.amount) || 0),
      currency: safeCurr,
      date: /^\d{4}-\d{2}-\d{2}$/.test(params.movement.date)
        ? params.movement.date
        : new Date().toISOString().slice(0, 10),
      accountId: (params.movement.accountId || '').slice(0, 128),
      createdAt: serverTimestamp(),
    };
    if (params.movement.paymentMethod) {
      movData.paymentMethod = params.movement.paymentMethod;
    }
    if (params.movement.destinationAccountId) {
      movData.destinationAccountId = params.movement.destinationAccountId.slice(0, 128);
    }
    if (typeof params.movement.destinationAmount === 'number') {
      movData.destinationAmount = Math.max(0, Number(params.movement.destinationAmount));
    }
    if (params.movement.destinationCurrency) {
      movData.destinationCurrency = params.movement.destinationCurrency;
    }
    if (params.movement.linkedDebtId) {
      movData.linkedDebtId = params.movement.linkedDebtId.slice(0, 128);
    }
    if (params.movement.recurringId) {
      movData.recurringId = params.movement.recurringId.slice(0, 128);
    }
    batch.set(doc(db, 'movements', params.movement.id), movData);
    if (params.updatedAccount) {
      batch.update(doc(db, 'accounts', params.updatedAccount.id), {
        balance: params.updatedAccount.balance,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'movements/batch');
  }
}

export async function recordCardPaymentTransferCloud(params: {
  userId: string;
  movement: MovementRecord;
  updatedSourceAccount: FinancialAccount;
  updatedCardAccount: FinancialAccount;
  updatedLinkedDebt?: DebtItem;
}) {
  try {
    const batch = writeBatch(db);
    const safeCurr =
      params.movement.currency === 'VES' ||
      params.movement.currency === 'EUR' ||
      params.movement.currency === 'USDT'
        ? params.movement.currency
        : 'USD';
    const movData: Record<string, unknown> = {
      userId: params.userId,
      type: 'transferencia_tdc',
      title: params.movement.title.trim().slice(0, 100) || 'Pago de tarjeta',
      category: params.movement.category.trim().slice(0, 40) || 'Tarjetas',
      paymentMethod: params.movement.paymentMethod || 'transferencia',
      amount: Math.max(0.01, Number(params.movement.amount) || 0),
      currency: safeCurr,
      date: /^\d{4}-\d{2}-\d{2}$/.test(params.movement.date)
        ? params.movement.date
        : new Date().toISOString().slice(0, 10),
      accountId: (params.movement.accountId || '').slice(0, 128),
      destinationAccountId: params.updatedCardAccount.id,
      destinationAmount: Math.max(0, Number(params.movement.destinationAmount) || 0),
      destinationCurrency: params.updatedCardAccount.currency,
      createdAt: serverTimestamp(),
    };
    if (params.updatedLinkedDebt) {
      movData.linkedDebtId = params.updatedLinkedDebt.id;
    }
    batch.set(doc(db, 'movements', params.movement.id), movData);
    batch.update(doc(db, 'accounts', params.updatedSourceAccount.id), {
      balance: params.updatedSourceAccount.balance,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'accounts', params.updatedCardAccount.id), {
      balance: params.updatedCardAccount.balance,
      updatedAt: serverTimestamp(),
    });
    if (params.updatedLinkedDebt) {
      batch.update(doc(db, 'debts', params.updatedLinkedDebt.id), {
        remainingAmount: params.updatedLinkedDebt.remainingAmount,
        paidInstallments: params.updatedLinkedDebt.paidInstallments,
        nextDueDate: params.updatedLinkedDebt.nextDueDate,
        status: params.updatedLinkedDebt.status,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'movements/card-transfer');
  }
}

export async function saveRecurringCloud(
  recurring: RecurringExpense,
  userId: string,
  isCreate: boolean
) {
  const path = `recurrings/${recurring.id}`;
  try {
    if (isCreate) {
      await setDoc(doc(db, 'recurrings', recurring.id), sanitizeRecurringPayload(recurring, userId, true));
    } else {
      await updateDoc(doc(db, 'recurrings', recurring.id), sanitizeRecurringPayload(recurring, userId, false));
    }
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteRecurringCloud(recurringId: string) {
  try {
    await deleteDoc(doc(db, 'recurrings', recurringId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `recurrings/${recurringId}`);
  }
}

export async function markRecurringPaidCloud(params: {
  userId: string;
  updatedRecurring: RecurringExpense;
  movement: MovementRecord;
  updatedAccount?: FinancialAccount;
}) {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'recurrings', params.updatedRecurring.id), {
      paidDates: (params.updatedRecurring.paidDates ?? []).slice(-36),
      updatedAt: serverTimestamp(),
    });
    const safeCurr =
      params.movement.currency === 'VES' ||
      params.movement.currency === 'EUR' ||
      params.movement.currency === 'USDT'
        ? params.movement.currency
        : 'USD';
    batch.set(doc(db, 'movements', params.movement.id), {
      userId: params.userId,
      type: 'gasto',
      title: params.movement.title.trim().slice(0, 100),
      category: params.movement.category.trim().slice(0, 40),
      paymentMethod: params.movement.paymentMethod || 'transferencia',
      amount: Math.max(0.01, Number(params.movement.amount) || 0),
      currency: safeCurr,
      date: params.movement.date,
      accountId: params.movement.accountId,
      recurringId: params.updatedRecurring.id,
      createdAt: serverTimestamp(),
    });
    if (params.updatedAccount) {
      batch.update(doc(db, 'accounts', params.updatedAccount.id), {
        balance: params.updatedAccount.balance,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'recurrings/pay');
  }
}

export async function deleteMovementCloud(movementId: string) {
  try {
    await deleteDoc(doc(db, 'movements', movementId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `movements/${movementId}`);
  }
}

export async function saveBudgetCloud(budget: MonthlyBudget, userId: string, isCreate: boolean) {
  const path = `budgets/${budget.id}`;
  try {
    if (isCreate) {
      await setDoc(doc(db, 'budgets', budget.id), sanitizeBudgetPayload(budget, userId, true));
    } else {
      await updateDoc(doc(db, 'budgets', budget.id), sanitizeBudgetPayload(budget, userId, false));
    }
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteBudgetCloud(budgetId: string) {
  try {
    await deleteDoc(doc(db, 'budgets', budgetId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `budgets/${budgetId}`);
  }
}

export async function saveGoalCloud(goal: SavingsGoal, userId: string, isCreate: boolean) {
  const path = `goals/${goal.id}`;
  try {
    if (isCreate) {
      await setDoc(doc(db, 'goals', goal.id), sanitizeGoalPayload(goal, userId, true));
    } else {
      await updateDoc(doc(db, 'goals', goal.id), sanitizeGoalPayload(goal, userId, false));
    }
  } catch (err) {
    handleFirestoreError(err, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteGoalCloud(goalId: string) {
  try {
    await deleteDoc(doc(db, 'goals', goalId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `goals/${goalId}`);
  }
}

export async function recordGoalContributionCloud(params: {
  userId: string;
  updatedGoal: SavingsGoal;
  updatedAccount?: FinancialAccount;
}) {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'goals', params.updatedGoal.id), {
      savedAmount: params.updatedGoal.savedAmount,
      status: params.updatedGoal.status,
      updatedAt: serverTimestamp(),
    });
    if (params.updatedAccount) {
      batch.update(doc(db, 'accounts', params.updatedAccount.id), {
        balance: params.updatedAccount.balance,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'goals/batch');
  }
}

export async function savePreferencesCloud(prefs: UserPreferences, userId: string) {
  const path = `userPreferences/${userId}`;
  try {
    await setDoc(doc(db, 'userPreferences', userId), sanitizePreferencesPayload(prefs, userId));
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function seedCloudWorkspace(userId: string, state: WorkspaceState) {
  try {
    const batch = writeBatch(db);
    const accountIdMap = new Map<string, string>();

    for (const acc of state.accounts.slice(0, 8)) {
      const nextId = generateSafeId('acc');
      accountIdMap.set(acc.id, nextId);
      batch.set(doc(db, 'accounts', nextId), sanitizeAccountPayload(acc, userId, true));
    }
    for (const debt of state.debts.slice(0, 10)) {
      const nextDebtId = generateSafeId('debt');
      const remappedDebt: DebtItem = {
        ...debt,
        linkedAccountId: accountIdMap.get(debt.linkedAccountId) ?? debt.linkedAccountId,
      };
      batch.set(doc(db, 'debts', nextDebtId), sanitizeDebtPayload(remappedDebt, userId, true));
    }
    for (const payday of state.paydays.slice(0, 6)) {
      const nextPaydayId = generateSafeId('payday');
      const remappedPayday: PaydaySchedule = {
        ...payday,
        accountId: accountIdMap.get(payday.accountId) ?? payday.accountId,
      };
      batch.set(
        doc(db, 'paydays', nextPaydayId),
        sanitizePaydayPayload(remappedPayday, userId, true)
      );
    }
    for (const budget of (state.budgets ?? []).slice(0, 6)) {
      const nextBudgetId = generateSafeId('budget');
      batch.set(doc(db, 'budgets', nextBudgetId), sanitizeBudgetPayload(budget, userId, true));
    }
    for (const goal of (state.goals ?? []).slice(0, 10)) {
      const nextGoalId = generateSafeId('goal');
      batch.set(doc(db, 'goals', nextGoalId), sanitizeGoalPayload(goal, userId, true));
    }
    batch.set(
      doc(db, 'userPreferences', userId),
      sanitizePreferencesPayload(state.preferences, userId)
    );
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seedCloudWorkspace');
  }
}
