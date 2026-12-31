import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Bell,
  BellRing,
  Calculator,
  CalendarDays,
  ChevronDown,
  Cloud,
  CloudOff,
  CreditCard,
  History,
  Home,
  LayoutGrid,
  Lock,
  LogOut,
  Menu,
  PieChart,
  PiggyBank,
  Plus,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UploadCloud,
  Wallet,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './services/firebase';
import {
  deleteAccountCloud,
  deleteBudgetCloud,
  deleteDebtCloud,
  deleteGoalCloud,
  deleteMovementCloud,
  deletePaydayCloud,
  deleteRecurringCloud,
  generateSafeId,
  loadLocalWorkspace,
  markRecurringPaidCloud,
  recordCardPaymentTransferCloud,
  recordGoalContributionCloud,
  recordMovementCloud,
  recordPaymentCloud,
  saveAccountCloud,
  saveBudgetCloud,
  saveDebtCloud,
  saveGoalCloud,
  saveLocalWorkspace,
  savePaydayCloud,
  savePreferencesCloud,
  saveRecurringCloud,
  seedCloudWorkspace,
  subscribeUserWorkspace,
  type WorkspaceState,
} from './services/financeStore';
import { createSeedData, DEFAULT_WIDGET_ORDER } from './data/seedData';
import { VisualThemeSwitcher } from './components/VisualThemeSwitcher';
import type {
  BcvRateInfo,
  CurrencyCode,
  CustomFinancingApp,
  DebtItem,
  ExchangeRates,
  FinancialAccount,
  MonthlyBudget,
  MonthlyBudgetCategory,
  MovementRecord,
  MovementType,
  PaydaySchedule,
  PaymentRecord,
  PayoffStrategy,
  RateSourceMode,
  RecurringExpense,
  SavingsGoal,
  UserPreferences,
  WidgetId,
} from './types/finance';
import {
  applyGoalContribution,
  copyBudgetFromMonth,
} from './utils/budgetGoalsEngine';
import {
  DEFAULT_EXCHANGE_RATES,
  applyCardPaymentTransfer,
  applyInstallmentPayment,
  applyQuickMovementToAccount,
  formatLocalDate,
  fromUsdToCurrency,
  generatePendingInstallments,
  getActiveVesRate,
  getDebtCurrency,
  roundCurrency,
  toUsdBalance,
  toUsdWithRates,
  type PaydayOccurrence,
} from './utils/debtEngine';
import {
  markRecurringOccurrencePaid,
  type RecurringOccurrence,
} from './utils/recurringEngine';
import { formatMoney, formatShortDate } from './utils/formatters';
import { applyInstallmentSourceAccount } from './utils/debtsFilter';
import { DraggableFab } from './components/DraggableFab';
import { HomeHeroSection } from './components/HomeHeroSection';
import { KpiStripWidget } from './components/KpiStripWidget';
import { PayoffChartWidget } from './components/PayoffChartWidget';
import { CashInjectionCalculator } from './components/CashInjectionCalculator';
import { TimelineWidget } from './components/TimelineWidget';
import { AiAdvisorWidget } from './components/AiAdvisorWidget';
import { AccountsCardsWidget } from './components/AccountsCardsWidget';
import { AccountsScreenView } from './components/AccountsScreenView';
import { ReceivablesPayablesView } from './components/ReceivablesPayablesView';
import { BudgetsView } from './components/BudgetsView';
import { SavingsGoalsView } from './components/SavingsGoalsView';
import { RecurringExpensesView } from './components/RecurringExpensesView';
import { DebtsOverviewWidget } from './components/DebtsOverviewWidget';
import { WidgetCustomizerModal } from './components/WidgetCustomizerModal';
import { DebtFormModal } from './components/DebtFormModal';
import { AccountFormModal, PaydayFormModal } from './components/AccountPaydayModal';
import { QuickMovementModal } from './components/QuickMovementModal';
import { PayInstallmentModal } from './components/PayInstallmentModal';
import { AlertsCenterModal } from './components/AlertsCenterModal';
import { EarlyPaydayModal } from './components/EarlyPaydayModal';
import {
  buildEarlyPaydayCollection,
  getEarlyDaysAhead,
  loadEarlyPaydayCollections,
  saveEarlyPaydayCollections,
  type EarlyPaydayCollection,
} from './utils/earlyPayday';
import { RateComparatorModal } from './components/RateComparatorModal';
import { PanaLedgerPanel } from './components/PanaLedgerPanel';
import { PinLockOverlay, PinSettingsModal } from './components/PinLockOverlay';
import { SavingsRulesCard } from './components/SavingsRulesCard';
import {
  buildAlertsList,
  DEFAULT_NOTIFICATION_SETTINGS,
  type NotificationSettings,
} from './utils/alertsAndIcs';
import {
  loadRateHistory,
  recordDailyRateSnapshot,
  saveRateHistory,
  type DailyRateSnapshot,
} from './utils/rateComparator';
import {
  loadPanaEntries,
  savePanaEntries,
  type PanaLoanEntry,
} from './utils/panaLedger';
import {
  getAutoLockMs,
  loadPinConfig,
  type PinSecurityConfig,
} from './utils/pinSecurity';
import {
  evaluateSavingsRule,
  loadSavingsRules,
  saveSavingsRules,
  type SavingsRule,
} from './utils/savingsRules';
import {
  CardPaymentModal,
  type CardPaymentTransferPayload,
} from './components/CardPaymentModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

type NavTab =
  | 'inicio'
  | 'calendario'
  | 'recurrentes'
  | 'presupuestos'
  | 'metas'
  | 'deudas'
  | 'cuentas'
  | 'historial';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('inicio');
  const [focusCalculator, setFocusCalculator] = useState(false);
  const [todayStr] = useState(() => formatLocalDate(new Date()));

  useEffect(() => {
    if (activeTab === 'deudas' && focusCalculator) {
      const timer = window.setTimeout(() => {
        const el = document.getElementById('cash-injection-calculator');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          const input = document.getElementById('cash-injection-amount') as HTMLInputElement | null;
          input?.focus({ preventScroll: true });
        }
        setFocusCalculator(false);
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [activeTab, focusCalculator]);

  // Auth & Cloud Sync state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<{ label: string; onClick: () => void } | null>(
    null
  );

  // Workspace data (defaults immediately to localStorage + seed data so zero blocking walls)
  const [localWorkspace, setLocalWorkspace] = useState<WorkspaceState>(() => loadLocalWorkspace());
  const [cloudDebts, setCloudDebts] = useState<DebtItem[]>([]);
  const [cloudAccounts, setCloudAccounts] = useState<FinancialAccount[]>([]);
  const [cloudPaydays, setCloudPaydays] = useState<PaydaySchedule[]>([]);
  const [cloudPayments, setCloudPayments] = useState<PaymentRecord[]>([]);
  const [cloudMovements, setCloudMovements] = useState<MovementRecord[]>([]);
  const [cloudRecurrings, setCloudRecurrings] = useState<RecurringExpense[]>([]);
  const [cloudBudgets, setCloudBudgets] = useState<MonthlyBudget[]>([]);
  const [cloudGoals, setCloudGoals] = useState<SavingsGoal[]>([]);
  const [cloudPreferences, setCloudPreferences] = useState<UserPreferences | null>(null);

  // Display currency, multi-rate sync & privacy mask (persisted locally)
  const [displayCurrency, setDisplayCurrency] = useState<CurrencyCode>(() => {
    try {
      const saved = localStorage.getItem('salda_display_currency');
      return saved === 'VES' || saved === 'EUR' || saved === 'USDT' ? saved : 'USD';
    } catch {
      return 'USD';
    }
  });
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates>(() => {
    try {
      const raw = localStorage.getItem('salda_exchange_rates_v2');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ExchangeRates>;
        return {
          ...DEFAULT_EXCHANGE_RATES,
          ...parsed,
        };
      }
      const savedRate = Number(localStorage.getItem('salda_exchange_rate'));
      const savedMode = localStorage.getItem('salda_rate_mode');
      const baseRate = Number.isFinite(savedRate) && savedRate > 0 ? savedRate : 52;
      return {
        ...DEFAULT_EXCHANGE_RATES,
        bcvUsdVes: baseRate,
        manualUsdVes: baseRate,
        activeRateSource: savedMode === 'manual' ? 'manual' : 'bcv',
      };
    } catch {
      return { ...DEFAULT_EXCHANGE_RATES };
    }
  });
  const exchangeRate = useMemo(() => getActiveVesRate(exchangeRates), [exchangeRates]);
  const rateMode: RateSourceMode = exchangeRates.activeRateSource;
  const legacyCurrency: 'USD' | 'VES' = displayCurrency === 'VES' ? 'VES' : 'USD';
  const [bcvMeta, setBcvMeta] = useState<BcvRateInfo | null>(null);
  const [rateSyncing, setRateSyncing] = useState(false);
  const [maskAmounts, setMaskAmounts] = useState(false);
  const [minimalHome, setMinimalHome] = useState<boolean>(() => {
    try {
      const v = localStorage.getItem('salda_minimal_home');
      return v === null ? true : v === 'true';
    } catch {
      return true;
    }
  });
  const [movementsFilter, setMovementsFilter] = useState<'todos' | 'movimientos' | 'cuotas'>('todos');

  // Modals
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtItem | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinancialAccount | null>(null);
  const [paydayModalOpen, setPaydayModalOpen] = useState(false);
  const [editingPayday, setEditingPayday] = useState<PaydaySchedule | null>(null);
  const [quickMovementOpen, setQuickMovementOpen] = useState(false);
  const [quickMovementType, setQuickMovementType] = useState<MovementType>('gasto');
  const [quickMovementCategory, setQuickMovementCategory] = useState<string | undefined>(undefined);
  const [cardPaymentOpen, setCardPaymentOpen] = useState(false);
  const [cardPaymentTargetId, setCardPaymentTargetId] = useState<string | null>(null);
  const [payInstallmentTarget, setPayInstallmentTarget] = useState<{
    debtId: string;
    amount: number;
  } | null>(null);
  const [goalCreateTrigger, setGoalCreateTrigger] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [planMenuOpen, setPlanMenuOpen] = useState(false);
  const [alertsModalOpen, setAlertsModalOpen] = useState(false);
  const [rateComparatorOpen, setRateComparatorOpen] = useState(false);
  const [pinSettingsOpen, setPinSettingsOpen] = useState(false);
  const [dismissedBanner, setDismissedBanner] = useState(false);

  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(() => {
    try {
      const raw = localStorage.getItem('salda_notification_settings_v1');
      return raw ? { ...DEFAULT_NOTIFICATION_SETTINGS, ...JSON.parse(raw) } : DEFAULT_NOTIFICATION_SETTINGS;
    } catch {
      return DEFAULT_NOTIFICATION_SETTINGS;
    }
  });
  const [rateHistory, setRateHistory] = useState<DailyRateSnapshot[]>(() => loadRateHistory());
  const [pinConfig, setPinConfig] = useState<PinSecurityConfig>(() => loadPinConfig());
  const [isLocked, setIsLocked] = useState<boolean>(() => loadPinConfig().enabled);
  const [panaEntries, setPanaEntries] = useState<PanaLoanEntry[]>(() => loadPanaEntries('local'));
  const [savingsRules, setSavingsRules] = useState<SavingsRule[]>(() => loadSavingsRules('local'));
  const [earlyPaydayTarget, setEarlyPaydayTarget] = useState<PaydayOccurrence | null>(null);
  const [earlyCollections, setEarlyCollections] = useState<EarlyPaydayCollection[]>(() =>
    loadEarlyPaydayCollections('local')
  );

  useEffect(() => {
    try {
      localStorage.setItem('salda_display_currency', displayCurrency);
    } catch {
      // ignore storage quota errors
    }
  }, [displayCurrency]);

  useEffect(() => {
    try {
      localStorage.setItem('salda_exchange_rates_v2', JSON.stringify(exchangeRates));
      localStorage.setItem('salda_exchange_rate', String(getActiveVesRate(exchangeRates)));
      localStorage.setItem('salda_rate_mode', exchangeRates.activeRateSource);
    } catch {
      // ignore storage quota errors
    }
  }, [exchangeRates]);

  useEffect(() => {
    try {
      localStorage.setItem('salda_minimal_home', String(minimalHome));
    } catch {
      // ignore storage quota errors
    }
  }, [minimalHome]);

  useEffect(() => {
    try {
      localStorage.setItem('salda_notification_settings_v1', JSON.stringify(notificationSettings));
    } catch {
      // ignore storage errors
    }
  }, [notificationSettings]);

  // Reload scoped Pana & Savings Rules when signed-in user changes
  const scopeKey = user ? user.uid : 'local';
  useEffect(() => {
    setPanaEntries(loadPanaEntries(scopeKey));
    setSavingsRules(loadSavingsRules(scopeKey));
    setEarlyCollections(loadEarlyPaydayCollections(scopeKey));
  }, [scopeKey]);

  const handleChangePanaEntries = (next: PanaLoanEntry[]) => {
    setPanaEntries(next);
    savePanaEntries(scopeKey, next);
  };

  const handleChangeSavingsRules = (next: SavingsRule[]) => {
    setSavingsRules(next);
    saveSavingsRules(scopeKey, next);
  };

  const handleConfirmEarlyPayday = async (payload: {
    occurrence: PaydayOccurrence;
    collectedDate: string;
    amountUsd: number;
    accountId: string;
    rateSource: RateSourceMode;
    exchangeRateAtCollection: number;
  }) => {
    const { occurrence, collectedDate, amountUsd, accountId, rateSource, exchangeRateAtCollection } =
      payload;
    const targetAcc = accounts.find((a) => a.id === accountId);
    const lockedVes = Math.round(amountUsd * exchangeRateAtCollection);
    const daysAhead = getEarlyDaysAhead(occurrence.date, collectedDate);
    const dateTag = formatShortDate(collectedDate);
    const rateTag = exchangeRateAtCollection.toFixed(2).replace('.', ',');
    const title = `${occurrence.label}${daysAhead > 0 ? ' (adel.)' : ''} · Tasa ${dateTag}: ${rateTag}`.slice(
      0,
      100
    );

    const record = buildEarlyPaydayCollection({
      id: generateSafeId('early'),
      paydayId: occurrence.paydayId,
      label: occurrence.label,
      scheduledDate: occurrence.date,
      collectedDate,
      amountUsd,
      rateSource,
      exchangeRateAtCollection,
      accountId,
    });

    const nextCollections = [
      record,
      ...earlyCollections.filter((c) => c.occurrenceId !== record.occurrenceId),
    ];
    setEarlyCollections(nextCollections);
    saveEarlyPaydayCollections(scopeKey, nextCollections);
    setEarlyPaydayTarget(null);

    const movementInput: Omit<MovementRecord, 'id' | 'userId'> = {
      type: 'ingreso',
      title,
      category: 'Sueldo / Ingreso',
      paymentMethod: targetAcc?.kind === 'efectivo' ? 'efectivo' : 'transferencia',
      amount: targetAcc?.currency === 'VES' ? lockedVes : roundCurrency(amountUsd),
      currency: targetAcc?.currency === 'VES' ? 'VES' : 'USD',
      date: collectedDate,
      accountId,
    };

    await handleSaveMovement(movementInput);
    showToast(
      `Cobro fijado al ${dateTag} · Tasa Bs ${rateTag}/$ (${formatMoney(lockedVes, 'VES')})`
    );
  };

  // Record 1 real daily rate snapshot whenever rates change
  useEffect(() => {
    if (!Number.isFinite(exchangeRates.bcvUsdVes) || exchangeRates.bcvUsdVes <= 0) return;
    setRateHistory((prev) => {
      const next = recordDailyRateSnapshot(prev, todayStr, exchangeRates, 30);
      saveRateHistory(next);
      return next;
    });
  }, [exchangeRates, todayStr]);

  // Auto-lock timer when PIN security is enabled
  useEffect(() => {
    if (!pinConfig.enabled || isLocked) return;
    const ms = getAutoLockMs(pinConfig.autoLock);
    if (ms === null) return;

    if (pinConfig.autoLock === 'on_hide') {
      const onVis = () => {
        if (document.hidden) setIsLocked(true);
      };
      document.addEventListener('visibilitychange', onVis);
      return () => document.removeEventListener('visibilitychange', onVis);
    }

    let timer = window.setTimeout(() => setIsLocked(true), ms);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIsLocked(true), ms);
    };
    window.addEventListener('pointerdown', reset);
    window.addEventListener('keydown', reset);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pointerdown', reset);
      window.removeEventListener('keydown', reset);
    };
  }, [pinConfig, isLocked]);

  const showToast = (msg: string, action?: { label: string; onClick: () => void }) => {
    setToastMessage(msg);
    setToastAction(action ?? null);
    window.setTimeout(
      () => {
        setToastMessage((curr) => (curr === msg ? null : curr));
        setToastAction((curr) => (curr === action ? null : curr));
      },
      action ? 6000 : 3500
    );
  };

  const fetchBcvRate = async (forceRefresh = false, showSyncToast = false) => {
    setRateSyncing(true);
    try {
      const res = await fetch(`/api/bcv-rate${forceRefresh ? '?refresh=1' : ''}`);
      if (!res.ok) return;
      const data = (await res.json()) as BcvRateInfo;
      setBcvMeta(data);
      if (Number.isFinite(data.rate) && data.rate > 0) {
        setExchangeRates((prev) => ({
          ...prev,
          bcvUsdVes: data.rate,
          bcvEurVes:
            typeof data.eurRate === 'number' && data.eurRate > 0 ? data.eurRate : prev.bcvEurVes,
          parallelUsdVes:
            typeof data.parallelRate === 'number' && data.parallelRate > 0
              ? data.parallelRate
              : prev.parallelUsdVes,
          usdtVes:
            typeof data.usdtRate === 'number' && data.usdtRate > 0 ? data.usdtRate : prev.usdtVes,
        }));
        if (showSyncToast) {
          showToast(
            data.isLive
              ? `Tasas sincronizadas: BCV Bs ${data.rate.toFixed(2)} / $`
              : `Tasas de referencia aplicadas: Bs ${data.rate.toFixed(2)} / $`
          );
        }
      }
    } catch {
      // Keep local fallback rate cleanly if network is unavailable
    } finally {
      setRateSyncing(false);
    }
  };

  useEffect(() => {
    void fetchBcvRate(false, false);
  }, []);

  const handleManualExchangeRate = (nextRate: number) => {
    setExchangeRates((prev) => ({
      ...prev,
      manualUsdVes: nextRate,
      activeRateSource: 'manual',
    }));
    showToast(`Tasa manual fijada en Bs ${nextRate.toFixed(2)} / $`);
  };

  const handleSaveExchangeRates = (nextRates: ExchangeRates) => {
    setExchangeRates(nextRates);
    if (user) {
      void savePreferencesCloud({ ...preferences, exchangeRates: nextRates }, user.uid);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, exchangeRates: nextRates },
      }));
    }
    const activeLabel =
      nextRates.activeRateSource === 'paralelo'
        ? 'Paralelo'
        : nextRates.activeRateSource === 'usdt'
          ? 'USDT'
          : nextRates.activeRateSource === 'manual'
            ? 'Manual'
            : 'BCV';
    showToast(`Tasa ${activeLabel} aplicada: Bs ${getActiveVesRate(nextRates).toFixed(2)} / $`);
  };

  const handleSyncBcvRate = () => {
    setExchangeRates((prev) => ({ ...prev, activeRateSource: 'bcv' }));
    void fetchBcvRate(true, true);
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    setCloudLoading(true);
    setSyncError(null);
    const unsub = subscribeUserWorkspace(user.uid, {
      onDebts: (items) => {
        setCloudDebts(items);
        setCloudLoading(false);
      },
      onAccounts: setCloudAccounts,
      onPaydays: setCloudPaydays,
      onPayments: setCloudPayments,
      onMovements: setCloudMovements,
      onRecurrings: setCloudRecurrings,
      onBudgets: setCloudBudgets,
      onGoals: setCloudGoals,
      onPreferences: (prefs) => {
        setCloudPreferences(prefs);
        if (prefs?.exchangeRates) {
          setExchangeRates((prev) => ({ ...prev, ...prefs.exchangeRates }));
        }
      },
      onError: (err) => {
        setCloudLoading(false);
        setSyncError(err.message);
      },
    });
    return unsub;
  }, [authReady, user]);

  // Persist local workspace whenever changed in local mode
  useEffect(() => {
    if (!user) {
      saveLocalWorkspace(localWorkspace);
    }
  }, [localWorkspace, user]);

  const debts = user ? cloudDebts : localWorkspace.debts;
  const accounts = user ? cloudAccounts : localWorkspace.accounts;
  const paydays = user ? cloudPaydays : localWorkspace.paydays;
  const payments = user ? cloudPayments : localWorkspace.payments;
  const movements = user ? cloudMovements : localWorkspace.movements;
  const recurrings = user ? cloudRecurrings : localWorkspace.recurrings;
  const budgets = user ? cloudBudgets : localWorkspace.budgets;
  const goals = user ? cloudGoals : localWorkspace.goals;
  const preferences: UserPreferences = user
    ? cloudPreferences ?? {
        userId: user.uid,
        widgetOrder: [...DEFAULT_WIDGET_ORDER],
        hiddenWidgets: [],
        alertDaysBefore: 3,
        monthlyExtraBudget: 50,
        strategy: 'avalancha',
      }
    : localWorkspace.preferences;

  const urgentInstallments = useMemo(() => {
    const pending = generatePendingInstallments(
      debts,
      todayStr,
      preferences.alertDaysBefore,
      accounts,
      exchangeRate
    );
    return pending.filter(
      (i) => i.alert.level === 'vencida' || i.alert.level === 'hoy' || i.alert.level === 'urgente'
    );
  }, [debts, todayStr, preferences.alertDaysBefore, accounts, exchangeRate]);

  const actionableAlertsCount = useMemo(
    () =>
      buildAlertsList({
        debts,
        recurrings,
        paydays,
        accounts,
        todayStr,
        alertDaysBefore: notificationSettings.daysBefore || preferences.alertDaysBefore,
        exchangeRate,
      }).length,
    [
      debts,
      recurrings,
      paydays,
      accounts,
      todayStr,
      notificationSettings.daysBefore,
      preferences.alertDaysBefore,
      exchangeRate,
    ]
  );

  // Handlers
  const handleGoogleSignIn = async () => {
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Sesión iniciada con Google');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo iniciar sesión.';
      setSyncError(msg);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    showToast('Sesión cerrada (modo local activo)');
  };

  const handleUploadDemoToCloud = async () => {
    if (!user) return;
    try {
      await seedCloudWorkspace(user.uid, localWorkspace);
      showToast('Datos migrados a tu cuenta en la nube');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Error al sincronizar');
    }
  };

  const handleSavePreferences = async (next: UserPreferences) => {
    if (user) {
      await savePreferencesCloud(next, user.uid);
    } else {
      setLocalWorkspace((prev) => ({ ...prev, preferences: next }));
    }
  };

  const handleUpdateSimulation = (monthlyExtraBudget: number, strategy: PayoffStrategy) => {
    void handleSavePreferences({
      ...preferences,
      monthlyExtraBudget,
      strategy,
    });
  };

  const customFinancingApps = preferences.customFinancingApps ?? [];

  const handleSaveCustomApp = async (newApp: CustomFinancingApp) => {
    const exists = customFinancingApps.some((a) => a.id === newApp.id);
    const nextApps = exists
      ? customFinancingApps.map((a) => (a.id === newApp.id ? newApp : a))
      : [...customFinancingApps, newApp];
    await handleSavePreferences({
      ...preferences,
      customFinancingApps: nextApps,
    });
    showToast(`Aplicación "${newApp.name}" guardada`);
  };

  const handleDeleteCustomApp = async (appId: string) => {
    const nextApps = customFinancingApps.filter((a) => a.id !== appId);
    await handleSavePreferences({
      ...preferences,
      customFinancingApps: nextApps,
    });
    showToast('Aplicación eliminada');
  };

  const handleSaveDebt = async (
    debtInput: Omit<DebtItem, 'id' | 'userId'>,
    existingId?: string
  ) => {
    const isCreate = !existingId;
    const item: DebtItem = {
      ...debtInput,
      id: existingId || generateSafeId('debt'),
      userId: user ? user.uid : 'demo-user',
    };

    if (user) {
      await saveDebtCloud(item, user.uid, isCreate);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        debts: isCreate
          ? [item, ...prev.debts]
          : prev.debts.map((d) => (d.id === item.id ? item : d)),
      }));
    }
    showToast(isCreate ? 'Financiamiento registrado' : 'Deuda actualizada');
  };

  const handleDeleteDebt = async (debtId: string) => {
    const backup = debts.find((d) => d.id === debtId);
    if (user) {
      await deleteDebtCloud(debtId);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        debts: prev.debts.filter((d) => d.id !== debtId),
      }));
    }
    showToast(
      'Deuda eliminada',
      backup
        ? {
            label: 'Deshacer',
            onClick: () => {
              if (user) {
                void saveDebtCloud(backup, user.uid, true);
              } else {
                setLocalWorkspace((prev) => ({
                  ...prev,
                  debts: [backup, ...prev.debts],
                }));
              }
            },
          }
        : undefined
    );
  };

  const executePayInstallment = async (params: {
    debtId: string;
    amount: number;
    sourceAccountId: string;
    paymentDate?: string;
    reference?: string;
  }) => {
    const { debtId, amount, sourceAccountId, paymentDate, reference } = params;
    const effectivePaidDate = paymentDate || todayStr;
    const targetDebt = debts.find((d) => d.id === debtId);
    if (!targetDebt || targetDebt.status === 'saldada') return;

    const debtCurrency = getDebtCurrency(targetDebt);
    const sourceAcc = accounts.find((a) => a.id === sourceAccountId);
    const linkedAcc = accounts.find((a) => a.id === targetDebt.linkedAccountId);
    const lastDebtPayment = payments
      .filter((p) => p.debtId === targetDebt.id)
      .sort((a, b) => b.paidDate.localeCompare(a.paidDate))[0];

    const { updatedDebt, appliedAmount, installmentNumber } = applyInstallmentPayment(
      targetDebt,
      amount,
      {
        paymentDate: effectivePaidDate,
        lastPaymentDate: lastDebtPayment?.paidDate ?? targetDebt.purchaseDate,
        cardDueDay:
          targetDebt.dueDay ||
          (linkedAcc?.kind === 'tarjeta_credito' ? linkedAcc.dueDay : undefined),
      }
    );

    const payment: PaymentRecord = {
      id: generateSafeId('pay'),
      userId: user ? user.uid : 'demo-user',
      debtId: targetDebt.id,
      debtTitle: reference ? `${targetDebt.title} (${reference})` : targetDebt.title,
      amount: appliedAmount,
      currency: debtCurrency,
      paidDate: effectivePaidDate,
      installmentNumber,
      accountId: sourceAcc?.id || targetDebt.linkedAccountId,
    };

    const sourceUpdate = sourceAcc
      ? applyInstallmentSourceAccount({
          sourceAccount: sourceAcc,
          appliedAmount,
          debtCurrency,
          exchangeRate,
        })
      : undefined;
    const updatedAccount = sourceUpdate?.updatedAccount;

    if (user) {
      await recordPaymentCloud({
        userId: user.uid,
        updatedDebt,
        payment,
        updatedAccount,
      });
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        debts: prev.debts.map((d) => (d.id === updatedDebt.id ? updatedDebt : d)),
        payments: [payment, ...prev.payments],
        accounts: updatedAccount
          ? prev.accounts.map((a) => (a.id === updatedAccount.id ? updatedAccount : a))
          : prev.accounts,
      }));
    }

    if (updatedDebt.status === 'saldada') {
      const rule = savingsRules.find((r) => r.enabled && r.trigger === 'on_debt_settled');
      const suggestion = rule
        ? evaluateSavingsRule({
            rule,
            goals,
            baseAmount: targetDebt.installmentAmount || appliedAmount,
            baseCurrency: debtCurrency,
            contextLabel: targetDebt.title,
          })
        : null;
      showToast(
        sourceUpdate?.chargedToCreditCard && sourceAcc
          ? `¡${targetDebt.title} saldada! Cargado a tarjeta ${sourceAcc.name}`
          : `¡${targetDebt.title} saldada por completo!`,
        suggestion
          ? {
              label: `Apartar ${formatMoney(suggestion.amount, suggestion.currency)}`,
              onClick: () =>
                void handleContributeGoal({
                  goalId: suggestion.goalId,
                  amount: suggestion.amount,
                  currency: suggestion.currency,
                  operation: 'deposito',
                }),
            }
          : undefined
      );
    } else if (sourceUpdate?.chargedToCreditCard && sourceAcc) {
      showToast(
        `Cuota pagada con tarjeta ${sourceAcc.name} (${formatMoney(appliedAmount, debtCurrency)})`
      );
    } else if (sourceAcc) {
      showToast(
        `Pago de ${formatMoney(appliedAmount, debtCurrency)} descontado de ${sourceAcc.name}`
      );
    } else {
      showToast(`Pago de ${formatMoney(appliedAmount, debtCurrency)} registrado`);
    }
  };

  const handlePayInstallment = (debtId: string, amount: number) => {
    const targetDebt = debts.find((d) => d.id === debtId);
    if (!targetDebt || targetDebt.status === 'saldada') return;
    setPayInstallmentTarget({ debtId, amount });
  };

  const handleAiPayInstallment = async (debtId: string, amount: number) => {
    const targetDebt = debts.find((d) => d.id === debtId);
    if (!targetDebt || targetDebt.status === 'saldada') return;
    const linked = accounts.find((a) => a.id === targetDebt.linkedAccountId);
    const safeSourceId =
      linked && linked.kind !== 'tarjeta_credito' ? linked.id : '';
    await executePayInstallment({
      debtId,
      amount,
      sourceAccountId: safeSourceId,
    });
  };

  const handleSaveMovement = async (movementInput: Omit<MovementRecord, 'id' | 'userId'>) => {
    const item: MovementRecord = {
      ...movementInput,
      id: generateSafeId('mov'),
      userId: user ? user.uid : 'demo-user',
    };
    const targetAcc = accounts.find((a) => a.id === item.accountId);
    const updatedAccount = targetAcc
      ? applyQuickMovementToAccount(targetAcc, item, exchangeRate, exchangeRates)
      : undefined;

    if (user) {
      await recordMovementCloud({
        userId: user.uid,
        movement: item,
        updatedAccount,
      });
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        movements: [item, ...prev.movements],
        accounts: updatedAccount
          ? prev.accounts.map((a) => (a.id === updatedAccount.id ? updatedAccount : a))
          : prev.accounts,
      }));
    }
    const incomeRule =
      item.type === 'ingreso'
        ? savingsRules.find((r) => r.enabled && r.trigger === 'on_income')
        : undefined;
    const incomeSuggestion =
      incomeRule && item.type === 'ingreso'
        ? evaluateSavingsRule({
            rule: incomeRule,
            goals,
            baseAmount: item.amount,
            baseCurrency: item.currency === 'VES' ? 'VES' : 'USD',
            contextLabel: item.title || 'ingreso',
          })
        : null;
    showToast(
      `${item.type === 'ingreso' ? 'Ingreso' : 'Gasto'} de ${formatMoney(item.amount, item.currency)} guardado`,
      incomeSuggestion
        ? {
            label: `Apartar ${formatMoney(incomeSuggestion.amount, incomeSuggestion.currency)}`,
            onClick: () =>
              void handleContributeGoal({
                goalId: incomeSuggestion.goalId,
                amount: incomeSuggestion.amount,
                currency: incomeSuggestion.currency,
                operation: 'deposito',
              }),
          }
        : undefined
    );
  };

  const handleCardPaymentTransfer = async (payload: CardPaymentTransferPayload) => {
    const sourceAcc = accounts.find((a) => a.id === payload.sourceAccountId);
    const cardAcc = accounts.find((a) => a.id === payload.cardAccountId);
    if (!sourceAcc || !cardAcc) return;

    const effectiveRates: ExchangeRates = {
      ...exchangeRates,
      activeRateSource: payload.rateMode,
      ...(payload.customRate ? { manualUsdVes: payload.customRate } : {}),
    };
    const activeRate = getActiveVesRate(effectiveRates);
    const linkedDebt = debts.find(
      (d) =>
        d.status === 'activa' &&
        d.provider === 'tarjeta_credito' &&
        d.linkedAccountId === cardAcc.id
    );

    const transferResult = applyCardPaymentTransfer({
      sourceAccount: sourceAcc,
      cardAccount: cardAcc,
      amount: payload.amount,
      amountCurrency: payload.amountCurrency,
      exchangeRate: activeRate,
      rates: effectiveRates,
      linkedDebt,
      todayStr: payload.date,
    });

    const movement: MovementRecord = {
      id: generateSafeId('mov-tdc'),
      userId: user ? user.uid : 'demo-user',
      type: 'transferencia_tdc',
      title: `Pago ${cardAcc.name}`,
      category: 'Tarjetas',
      paymentMethod: payload.paymentMethod,
      amount: transferResult.sourceDebitAmount,
      currency: sourceAcc.currency,
      date: payload.date,
      accountId: sourceAcc.id,
      destinationAccountId: cardAcc.id,
      destinationAmount: transferResult.cardCreditAmount,
      destinationCurrency: cardAcc.currency,
      ...(transferResult.updatedLinkedDebt
        ? { linkedDebtId: transferResult.updatedLinkedDebt.id }
        : {}),
    };

    if (user) {
      await recordCardPaymentTransferCloud({
        userId: user.uid,
        movement,
        updatedSourceAccount: transferResult.updatedSourceAccount,
        updatedCardAccount: transferResult.updatedCardAccount,
        updatedLinkedDebt: transferResult.updatedLinkedDebt,
      });
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        movements: [movement, ...prev.movements],
        accounts: prev.accounts.map((a) => {
          if (a.id === transferResult.updatedSourceAccount.id) {
            return transferResult.updatedSourceAccount;
          }
          if (a.id === transferResult.updatedCardAccount.id) {
            return transferResult.updatedCardAccount;
          }
          return a;
        }),
        debts: transferResult.updatedLinkedDebt
          ? prev.debts.map((d) =>
              d.id === transferResult.updatedLinkedDebt!.id
                ? transferResult.updatedLinkedDebt!
                : d
            )
          : prev.debts,
      }));
    }

    showToast(
      `Pago de ${formatMoney(transferResult.cardCreditAmount, cardAcc.currency)} aplicado a ${cardAcc.name}`
    );
  };

  const handleSaveRecurring = async (
    input: Omit<RecurringExpense, 'id' | 'userId'>,
    existingId?: string
  ) => {
    const isCreate = !existingId;
    const item: RecurringExpense = {
      ...input,
      id: existingId || generateSafeId('rec'),
      userId: user ? user.uid : 'demo-user',
    };
    if (user) {
      await saveRecurringCloud(item, user.uid, isCreate);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        recurrings: isCreate
          ? [item, ...prev.recurrings]
          : prev.recurrings.map((r) => (r.id === item.id ? item : r)),
      }));
    }
    showToast(isCreate ? 'Gasto recurrente agregado' : 'Gasto recurrente actualizado');
  };

  const handleDeleteRecurring = async (recurringId: string) => {
    if (user) {
      await deleteRecurringCloud(recurringId);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        recurrings: prev.recurrings.filter((r) => r.id !== recurringId),
      }));
    }
    showToast('Gasto recurrente eliminado');
  };

  const handleToggleRecurring = async (item: RecurringExpense) => {
    const { id, userId: _uid, ...rest } = item;
    await handleSaveRecurring({ ...rest, active: !item.active }, id);
  };

  const handlePayRecurring = async (occ: RecurringOccurrence) => {
    const target = recurrings.find((r) => r.id === occ.recurringId);
    if (!target) return;
    const targetAcc = accounts.find((a) => a.id === target.accountId);
    const { updatedRecurring, movement, updatedAccount } = markRecurringOccurrencePaid({
      recurring: target,
      occurrenceDate: occ.date,
      paidDate: todayStr,
      account: targetAcc,
      movementId: generateSafeId('mov-rec'),
      exchangeRate,
      rates: exchangeRates,
    });

    if (user) {
      await markRecurringPaidCloud({
        userId: user.uid,
        updatedRecurring,
        movement,
        updatedAccount,
      });
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        recurrings: prev.recurrings.map((r) =>
          r.id === updatedRecurring.id ? updatedRecurring : r
        ),
        movements: [movement, ...prev.movements],
        accounts: updatedAccount
          ? prev.accounts.map((a) => (a.id === updatedAccount.id ? updatedAccount : a))
          : prev.accounts,
      }));
    }

    showToast(`${target.title} pagado y enviado a Presupuestos`);
  };

  const handleDeleteMovement = async (movementId: string) => {
    const target = movements.find((m) => m.id === movementId);
    if (!target) return;
    const targetAcc = accounts.find((a) => a.id === target.accountId);
    const destAcc = target.destinationAccountId
      ? accounts.find((a) => a.id === target.destinationAccountId)
      : undefined;

    const reversedAcc = targetAcc
      ? applyQuickMovementToAccount(
          targetAcc,
          {
            type: target.type === 'ingreso' ? 'gasto' : 'ingreso',
            amount: target.amount,
            currency: target.currency,
          },
          exchangeRate,
          exchangeRates
        )
      : undefined;

    const reversedDestAcc =
      target.type === 'transferencia_tdc' && destAcc && target.destinationAmount
        ? {
            ...destAcc,
            balance: roundCurrency(destAcc.balance + target.destinationAmount),
          }
        : undefined;

    if (user) {
      await deleteMovementCloud(movementId);
      if (reversedAcc) {
        await saveAccountCloud(reversedAcc, user.uid, false);
      }
      if (reversedDestAcc) {
        await saveAccountCloud(reversedDestAcc, user.uid, false);
      }
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        movements: prev.movements.filter((m) => m.id !== movementId),
        accounts: prev.accounts.map((a) => {
          if (reversedAcc && a.id === reversedAcc.id) return reversedAcc;
          if (reversedDestAcc && a.id === reversedDestAcc.id) return reversedDestAcc;
          return a;
        }),
      }));
    }
    showToast('Movimiento eliminado');
  };

  const handleSaveAccount = async (
    accInput: Omit<FinancialAccount, 'id' | 'userId'>,
    existingId?: string
  ) => {
    const isCreate = !existingId;
    const item: FinancialAccount = {
      ...accInput,
      id: existingId || generateSafeId('acc'),
      userId: user ? user.uid : 'demo-user',
    };

    if (user) {
      await saveAccountCloud(item, user.uid, isCreate);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        accounts: isCreate
          ? [...prev.accounts, item]
          : prev.accounts.map((a) => (a.id === item.id ? item : a)),
      }));
    }
    showToast(isCreate ? 'Cuenta agregada' : 'Cuenta actualizada');
  };

  const handleDeleteAccount = async (accountId: string) => {
    const backup = accounts.find((a) => a.id === accountId);
    if (user) {
      await deleteAccountCloud(accountId);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        accounts: prev.accounts.filter((a) => a.id !== accountId),
      }));
    }
    showToast(
      'Cuenta eliminada',
      backup
        ? {
            label: 'Deshacer',
            onClick: () => {
              if (user) {
                void saveAccountCloud(backup, user.uid, true);
              } else {
                setLocalWorkspace((prev) => ({
                  ...prev,
                  accounts: [backup, ...prev.accounts],
                }));
              }
            },
          }
        : undefined
    );
  };

  const handleToggleFavoriteAccount = async (acc: FinancialAccount) => {
    const { id, userId: _uid, ...rest } = acc;
    await handleSaveAccount(
      {
        ...rest,
        isFavorite: !acc.isFavorite,
      },
      id
    );
  };

  const handleSavePayday = async (
    paydayInput: Omit<PaydaySchedule, 'id' | 'userId'>,
    existingId?: string
  ) => {
    const isCreate = !existingId;
    const item: PaydaySchedule = {
      ...paydayInput,
      id: existingId || generateSafeId('payday'),
      userId: user ? user.uid : 'demo-user',
    };

    if (user) {
      await savePaydayCloud(item, user.uid, isCreate);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        paydays: isCreate
          ? [...prev.paydays, item]
          : prev.paydays.map((p) => (p.id === item.id ? item : p)),
      }));
    }
    showToast(isCreate ? 'Día de cobro agregado' : 'Cobro actualizado');
  };

  const handleDeletePayday = async (paydayId: string) => {
    if (user) {
      await deletePaydayCloud(paydayId);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        paydays: prev.paydays.filter((p) => p.id !== paydayId),
      }));
    }
    showToast('Cobro eliminado');
  };

  const handleSaveBudget = async (monthKey: string, categories: MonthlyBudgetCategory[]) => {
    const existing = budgets.find((b) => b.monthKey === monthKey);
    const isCreate = !existing;
    const item: MonthlyBudget = {
      id: existing?.id || generateSafeId(`budget-${monthKey}`),
      userId: user ? user.uid : 'demo-user',
      monthKey,
      categories,
    };

    if (user) {
      await saveBudgetCloud(item, user.uid, isCreate);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        budgets: isCreate
          ? [...prev.budgets, item]
          : prev.budgets.map((b) => (b.id === item.id ? item : b)),
      }));
    }
    showToast(`Presupuesto de ${monthKey} guardado`);
  };

  const handleCopyPreviousBudget = async (
    targetMonthKey: string,
    sourceBudget: MonthlyBudget
  ) => {
    const existing = budgets.find((b) => b.monthKey === targetMonthKey);
    const cloned = copyBudgetFromMonth({
      sourceBudget,
      targetMonthKey,
      userId: user ? user.uid : 'demo-user',
      idGenerator: generateSafeId,
    });
    const finalBudget: MonthlyBudget = existing ? { ...cloned, id: existing.id } : cloned;
    const isCreate = !existing;

    if (user) {
      await saveBudgetCloud(finalBudget, user.uid, isCreate);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        budgets: isCreate
          ? [...prev.budgets, finalBudget]
          : prev.budgets.map((b) => (b.id === finalBudget.id ? finalBudget : b)),
      }));
    }
    showToast('Presupuesto copiado del mes anterior');
  };

  const handleDeleteBudget = async (budgetId: string) => {
    if (user) {
      await deleteBudgetCloud(budgetId);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        budgets: prev.budgets.filter((b) => b.id !== budgetId),
      }));
    }
    showToast('Presupuesto reiniciado');
  };

  const handleSaveGoal = async (
    goalInput: Omit<SavingsGoal, 'id' | 'userId'>,
    existingId?: string
  ) => {
    const existingMatch = existingId ? goals.find((g) => g.id === existingId) : undefined;
    const isCreate = !existingMatch;
    const item: SavingsGoal = {
      ...goalInput,
      id: existingId || generateSafeId('goal'),
      userId: user ? user.uid : 'demo-user',
    };

    if (user) {
      await saveGoalCloud(item, user.uid, isCreate);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        goals: isCreate
          ? [item, ...prev.goals]
          : prev.goals.map((g) => (g.id === item.id ? item : g)),
      }));
    }
    showToast(isCreate ? 'Meta creada' : 'Meta actualizada');
  };

  const handleDeleteGoal = async (goalId: string) => {
    if (user) {
      await deleteGoalCloud(goalId);
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        goals: prev.goals.filter((g) => g.id !== goalId),
      }));
    }
    showToast('Meta eliminada');
  };

  const handleContributeGoal = async (params: {
    goalId: string;
    amount: number;
    currency: 'USD' | 'VES';
    operation: 'deposito' | 'retiro';
    accountId?: string;
  }) => {
    let targetGoal = goals.find((g) => g.id === params.goalId);
    let isBucketCreate = false;
    if (!targetGoal) {
      if (params.goalId === 'goal-emergencia') {
        targetGoal = {
          id: generateSafeId('goal-emergencia'),
          userId: user ? user.uid : 'demo-user',
          title: 'Fondo de Emergencia',
          kind: 'emergencia',
          targetAmount: 50,
          savedAmount: 0,
          currency: 'USD',
          status: 'activa',
        };
        isBucketCreate = true;
      } else if (params.goalId === 'goal-generales') {
        targetGoal = {
          id: generateSafeId('goal-generales'),
          userId: user ? user.uid : 'demo-user',
          title: 'Ahorros Generales',
          kind: 'generales',
          targetAmount: 400,
          savedAmount: 145.02,
          currency: 'USD',
          status: 'activa',
        };
        isBucketCreate = true;
      } else {
        return;
      }
    }

    const sourceAcc = params.accountId
      ? accounts.find((a) => a.id === params.accountId)
      : undefined;

    const { updatedGoal, updatedAccount } = applyGoalContribution({
      goal: targetGoal,
      deltaAmount: params.amount,
      deltaCurrency: params.currency,
      operation: params.operation,
      account: sourceAcc,
      exchangeRate,
    });

    if (user) {
      if (isBucketCreate) {
        await saveGoalCloud(updatedGoal, user.uid, true);
        if (updatedAccount) {
          await saveAccountCloud(updatedAccount, user.uid, false);
        }
      } else {
        await recordGoalContributionCloud({
          userId: user.uid,
          updatedGoal,
          updatedAccount,
        });
      }
    } else {
      setLocalWorkspace((prev) => ({
        ...prev,
        goals: isBucketCreate
          ? [...prev.goals, updatedGoal]
          : prev.goals.map((g) => (g.id === updatedGoal.id ? updatedGoal : g)),
        accounts: updatedAccount
          ? prev.accounts.map((a) => (a.id === updatedAccount.id ? updatedAccount : a))
          : prev.accounts,
      }));
    }

    showToast(
      params.operation === 'deposito'
        ? `Abono a ${targetGoal.title} registrado`
        : `Retiro de ${targetGoal.title} registrado`
    );
  };

  const handleMarkGoalFulfilled = async (goalId: string) => {
    const target = goals.find((g) => g.id === goalId);
    if (!target) return;
    const { id, userId: _uid, ...rest } = target;
    await handleSaveGoal(
      {
        ...rest,
        status: 'cumplida',
      },
      id
    );
    showToast(`¡Meta "${target.title}" marcada como cumplida!`);
  };

  const visibleWidgets = useMemo(
    () =>
      preferences.widgetOrder.filter((id) => !preferences.hiddenWidgets.includes(id)),
    [preferences.widgetOrder, preferences.hiddenWidgets]
  );

  const displayedHomeWidgets = useMemo(() => {
    if (!minimalHome) return visibleWidgets;
    const essential = visibleWidgets.filter(
      (id) => id === 'upcoming_timeline' || id === 'ai_advisor'
    );
    return essential.length > 0 ? essential : visibleWidgets.slice(0, 2);
  }, [minimalHome, visibleWidgets]);

  const renderWidget = (id: WidgetId) => {
    switch (id) {
      case 'kpis':
        return (
          <div key={id} className="lg:col-span-2">
            <KpiStripWidget
              debts={debts}
              accounts={accounts}
              exchangeRate={exchangeRate}
              monthlyExtraBudget={preferences.monthlyExtraBudget}
              strategy={preferences.strategy}
              alertDaysBefore={preferences.alertDaysBefore}
              todayStr={todayStr}
            />
          </div>
        );
      case 'payoff_chart':
        return (
          <div key={id} className="lg:col-span-2">
            <PayoffChartWidget
              debts={debts}
              exchangeRate={exchangeRate}
              monthlyExtraBudget={preferences.monthlyExtraBudget}
              strategy={preferences.strategy}
              todayStr={todayStr}
              onUpdateSimulation={handleUpdateSimulation}
            />
          </div>
        );
      case 'upcoming_timeline':
        return (
          <div key={id} className="lg:col-span-1">
            <TimelineWidget
              debts={debts}
              paydays={paydays}
              accounts={accounts}
              earlyCollections={earlyCollections}
              exchangeRate={exchangeRate}
              alertDaysBefore={preferences.alertDaysBefore}
              todayStr={todayStr}
              onPayInstallment={handlePayInstallment}
              onCollectPaydayEarly={setEarlyPaydayTarget}
              onOpenCalendar={() => setActiveTab('calendario')}
            />
          </div>
        );
      case 'ai_advisor':
        return (
          <div key={id} className="lg:col-span-1">
            <AiAdvisorWidget
              debts={debts}
              accounts={accounts}
              paydays={paydays}
              strategy={preferences.strategy}
              monthlyExtraBudget={preferences.monthlyExtraBudget}
              alertDaysBefore={preferences.alertDaysBefore}
              exchangeRate={exchangeRate}
              todayStr={todayStr}
              onPayInstallment={handleAiPayInstallment}
            />
          </div>
        );
      case 'accounts_cards':
        return (
          <div key={id} className="lg:col-span-2 min-w-0">
            <AccountsCardsWidget
              accounts={accounts}
              paydays={paydays}
              exchangeRate={exchangeRate}
              masked={maskAmounts}
              splitOnDesktop
              onAddAccount={() => {
                setEditingAccount(null);
                setAccountModalOpen(true);
              }}
              onEditAccount={(acc) => {
                setEditingAccount(acc);
                setAccountModalOpen(true);
              }}
              onDeleteAccount={handleDeleteAccount}
              onToggleFavoriteAccount={handleToggleFavoriteAccount}
              onAddPayday={() => {
                setEditingPayday(null);
                setPaydayModalOpen(true);
              }}
              onEditPayday={(p) => {
                setEditingPayday(p);
                setPaydayModalOpen(true);
              }}
              onDeletePayday={handleDeletePayday}
            />
          </div>
        );
      case 'debts_overview':
        return (
          <div key={id} className="lg:col-span-2">
            <DebtsOverviewWidget
              debts={debts}
              accounts={accounts}
              paydays={paydays}
              payments={payments}
              customApps={customFinancingApps}
              exchangeRate={exchangeRate}
              alertDaysBefore={preferences.alertDaysBefore}
              todayStr={todayStr}
              onAddDebt={() => {
                setEditingDebt(null);
                setDebtModalOpen(true);
              }}
              onEditDebt={(debt) => {
                setEditingDebt(debt);
                setDebtModalOpen(true);
              }}
              onDeleteDebt={handleDeleteDebt}
              onPayInstallment={handlePayInstallment}
            />
          </div>
        );
    }
  };

  const userInitials = useMemo(() => {
    if (user?.displayName) {
      return user.displayName
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
    }
    if (user?.email) {
      return user.email.slice(0, 2).toUpperCase();
    }
    return 'SL';
  }, [user]);

  return (
    <div className="min-h-screen bg-salda-bg text-slate-100 flex flex-col overflow-x-hidden">
      {/* Top Bar: Mobile compact header matching reference + Desktop strict 3-zone contract */}
      <header className="sticky top-0 z-30 bg-salda-bg/90 backdrop-blur-md border-b border-white/[0.06]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Mobile left avatar -> Cloud sync trigger */}
          <button
            type="button"
            onClick={user ? handleSignOut : handleGoogleSignIn}
            aria-label={user ? 'Cerrar sesión de Google' : 'Guardar en la nube con Google'}
            className="md:hidden w-10 h-10 rounded-full salda-avatar-gradient border border-white/[0.12] text-xs font-bold text-white flex items-center justify-center shrink-0"
          >
            {userInitials}
          </button>

          {/* Zone 1: Brand mark */}
          <a
            href="#inicio"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('inicio');
            }}
            className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <path d="M12 2L2 12H12V2Z" style={{ fill: 'var(--salda-logo-1)' }} />
              <path d="M12 12L22 2V12H12Z" style={{ fill: 'var(--salda-logo-2)' }} />
              <path d="M12 12V22L22 12H12Z" style={{ fill: 'var(--salda-logo-3)' }} />
            </svg>
            <span>Salda</span>
          </a>

          {/* Zone 2: Clean 5-zone desktop navigation */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-6 relative"
          >
            {(
              [
                { id: 'inicio', label: 'Inicio' },
                { id: 'deudas', label: 'Deudas' },
                { id: 'calendario', label: 'Agenda' },
                { id: 'cuentas', label: 'Cuentas' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPlanMenuOpen(false);
                  setActiveTab(item.id);
                }}
                className={`py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  activeTab === item.id
                    ? 'text-white border-salda-accent'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            ))}
            <div className="relative">
              <button
                type="button"
                data-testid="desktop-plan-menu-btn"
                onClick={() => setPlanMenuOpen((curr) => !curr)}
                aria-expanded={planMenuOpen}
                className={`inline-flex items-center gap-1 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  activeTab === 'presupuestos' ||
                  activeTab === 'metas' ||
                  activeTab === 'recurrentes' ||
                  activeTab === 'historial'
                    ? 'text-white border-salda-accent'
                    : 'text-slate-400 border-transparent hover:text-slate-200'
                }`}
              >
                Plan
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${planMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>
              {planMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setPlanMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    className="absolute right-0 top-full mt-2 w-80 z-50 rounded-2xl bg-salda-surface border border-white/[0.1] p-2.5 shadow-xl space-y-1"
                  >
                    {(
                      [
                        { id: 'presupuestos', label: 'Presupuestos', icon: PieChart },
                        { id: 'metas', label: 'Metas y reglas de ahorro', icon: PiggyBank },
                        { id: 'recurrentes', label: 'Gastos recurrentes', icon: Repeat },
                        { id: 'historial', label: 'Movimientos y pagos', icon: History },
                      ] as const
                    ).map((entry) => {
                      const Icon = entry.icon;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActiveTab(entry.id);
                            setPlanMenuOpen(false);
                          }}
                          className={`w-full px-3 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 transition-colors ${
                            activeTab === entry.id
                              ? 'bg-salda-surface-selected text-white'
                              : 'text-slate-200 hover:bg-white/[0.06]'
                          }`}
                        >
                          <Icon className="w-4 h-4 text-salda-accent shrink-0" />
                          <span>{entry.label}</span>
                        </button>
                      );
                    })}
                    <div className="my-1 border-t border-white/[0.08]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlanMenuOpen(false);
                        setRateComparatorOpen(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 text-slate-200 hover:bg-white/[0.06]"
                    >
                      <ArrowLeftRight className="w-4 h-4 text-salda-accent shrink-0" />
                      <span>Comparador de tasas</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlanMenuOpen(false);
                        setPinSettingsOpen(true);
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium flex items-center gap-2.5 text-slate-200 hover:bg-white/[0.06]"
                    >
                      <ShieldCheck className="w-4 h-4 text-salda-accent shrink-0" />
                      <span>Seguridad con PIN</span>
                    </button>
                    <div className="pt-1.5 mt-1 border-t border-white/[0.08] px-1">
                      <VisualThemeSwitcher />
                    </div>
                  </div>
                </>
              )}
            </div>
          </nav>

          {/* Zone 3: Primary CTA + Alerts Bell + Mobile utilities */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="header-alerts-btn"
              onClick={() => setAlertsModalOpen(true)}
              aria-label={`Alertas y recordatorios (${actionableAlertsCount})`}
              className="relative w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] flex items-center justify-center text-slate-200 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {actionableAlertsCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {actionableAlertsCount > 9 ? '9+' : actionableAlertsCount}
                </span>
              )}
            </button>
            <div className="hidden md:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              aria-label="Personalizar widgets de inicio"
              className="md:hidden w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] flex items-center justify-center text-slate-200 transition-colors"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingDebt(null);
                setDebtModalOpen(true);
              }}
              className="hidden md:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Nueva deuda
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 pt-3 sm:pt-5 pb-24 md:pb-8 space-y-5">
        {/* Non-home tabs header (deudas & historial; cuentas renders its own header) */}
        {(activeTab === 'deudas' || activeTab === 'historial') && (
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-white">
                {activeTab === 'deudas'
                  ? 'Financiamientos y Cuotas'
                  : 'Movimientos y Pagos'}
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                {activeTab === 'deudas'
                  ? 'Cashea, Krece, UBII, tarjetas de crédito y otras apps en $ o Bs.'
                  : 'Ingresos, gastos rápidos y cuotas abonadas en una sola lista.'}
              </p>
            </div>
          </div>
        )}

        {/* Cloud sync error if any */}
        {syncError && (
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-xs text-rose-200 flex items-center justify-between gap-3"
          >
            <span>Error de sincronización: {syncError}</span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="text-rose-300 hover:text-white font-medium"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Views */}
        {activeTab === 'inicio' && (
          <div className="space-y-6">
            <HomeHeroSection
              debts={debts}
              accounts={accounts}
              paydays={paydays}
              movements={movements}
              payments={payments}
              recurrings={recurrings}
              earlyCollections={earlyCollections}
              monthlyExtraBudget={preferences.monthlyExtraBudget}
              strategy={preferences.strategy}
              todayStr={todayStr}
              currency={displayCurrency}
              exchangeRate={exchangeRate}
              exchangeRates={exchangeRates}
              rateMode={rateMode}
              bcvMeta={bcvMeta}
              rateSyncing={rateSyncing}
              masked={maskAmounts}
              onToggleMask={() => setMaskAmounts((m) => !m)}
              onChangeCurrency={setDisplayCurrency}
              onChangeExchangeRate={handleManualExchangeRate}
              onSaveExchangeRates={handleSaveExchangeRates}
              onSyncBcvRate={handleSyncBcvRate}
              onQuickMovement={(type) => {
                setQuickMovementCategory(undefined);
                setQuickMovementType(type);
                setQuickMovementOpen(true);
              }}
              onOpenMovements={() => setActiveTab('historial')}
              onOpenAccounts={() => setActiveTab('cuentas')}
              onOpenCalendar={() => setActiveTab('calendario')}
              onOpenRecurrings={() => setActiveTab('recurrentes')}
              onOpenAddPayday={() => {
                setEditingPayday(null);
                setPaydayModalOpen(true);
              }}
              onOpenCustomizeWidgets={() => setCustomizerOpen(true)}
              onOpenDebts={() => setActiveTab('deudas')}
              onOpenBudgets={() => setActiveTab('presupuestos')}
              onOpenGoals={() => setActiveTab('metas')}
              onEditAccount={(acc) => {
                setEditingAccount(acc);
                setAccountModalOpen(true);
              }}
              onAddAccount={() => {
                setEditingAccount(null);
                setAccountModalOpen(true);
              }}
              onOpenRateComparator={() => setRateComparatorOpen(true)}
            />

            {/* Proactive early-warning banner */}
            {!dismissedBanner && urgentInstallments.length > 0 && (
              <div
                role="status"
                className="p-3.5 rounded-2xl bg-salda-surface border border-amber-500/25 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <BellRing className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="text-xs text-slate-200">
                    <span className="font-semibold text-amber-300">
                      Recordatorio anticipado:
                    </span>{' '}
                    Tienes {urgentInstallments.length}{' '}
                    {urgentInstallments.length === 1 ? 'cuota próxima' : 'cuotas próximas'} ({urgentInstallments[0].debtTitle} · {formatMoney(urgentInstallments[0].nativeAmount, urgentInstallments[0].currency)} · {urgentInstallments[0].alert.label}).
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedBanner(true)}
                  className="text-xs text-slate-400 hover:text-slate-200 font-medium whitespace-nowrap"
                >
                  Ocultar aviso
                </button>
              </div>
            )}

            {/* Customizable Widgets Header & Controls */}
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                <div>
                  <h2 className="text-lg sm:text-xl font-semibold text-white">
                    Tus widgets
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {minimalHome
                      ? 'Vista minimal enfocada en próximas cuotas y tu asesor IA.'
                      : 'Proyección de deudas, cuotas con días de cobro y asistente IA.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {visibleWidgets.length > 2 && (
                    <button
                      type="button"
                      onClick={() => setMinimalHome((m) => !m)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
                    >
                      {minimalHome ? `Ver todos (${visibleWidgets.length})` : 'Vista minimal'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setCustomizerOpen(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] text-xs font-medium text-slate-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    <LayoutGrid className="w-3.5 h-3.5 text-salda-accent" />
                    Personalizar inicio
                  </button>

                  {user ? (
                    <div className="flex items-center gap-2">
                      {debts.length === 0 && !cloudLoading && (
                        <button
                          type="button"
                          onClick={handleUploadDemoToCloud}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-salda-accent-deep/40 hover:bg-salda-accent-deep/70 border border-salda-accent/30 text-xs font-medium text-salda-accent-hover transition-colors whitespace-nowrap shrink-0"
                        >
                          <UploadCloud className="w-3.5 h-3.5" />
                          Importar ejemplo
                        </button>
                      )}
                      <div className="hidden sm:inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-salda-surface border border-white/[0.08] text-xs text-slate-300">
                        <Cloud className="w-3.5 h-3.5 text-salda-accent" />
                        <span className="max-w-[140px] truncate">{user.email || 'Sincronizado'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={handleSignOut}
                        aria-label="Cerrar sesión de Google"
                        className="hidden sm:inline-flex p-2 rounded-xl bg-salda-surface hover:bg-[#1D201A] border border-white/[0.08] text-slate-400 hover:text-slate-100 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-salda-surface hover:bg-[#1D201A] border border-white/[0.08] text-xs font-medium text-slate-300 transition-colors whitespace-nowrap shrink-0"
                    >
                      <CloudOff className="w-3.5 h-3.5 text-slate-400" />
                      Guardar en la nube
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
                {displayedHomeWidgets.length === 0 ? (
                  <div className="lg:col-span-2 bg-salda-surface border border-white/[0.08] rounded-2xl p-8 text-center space-y-3">
                    <p className="text-sm text-slate-300">
                      Ocultaste todos los widgets de tu pantalla de inicio.
                    </p>
                    <button
                      type="button"
                      onClick={() => setCustomizerOpen(true)}
                      className="px-4 py-2 rounded-lg bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-semibold"
                    >
                      Mostrar widgets
                    </button>
                  </div>
                ) : (
                  displayedHomeWidgets.map((widgetId) => renderWidget(widgetId))
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'calendario' && (
          <ReceivablesPayablesView
            debts={debts}
            paydays={paydays}
            payments={payments}
            movements={movements}
            recurrings={recurrings}
            earlyCollections={earlyCollections}
            accounts={accounts}
            alertDaysBefore={preferences.alertDaysBefore}
            todayStr={todayStr}
            currency={legacyCurrency}
            exchangeRate={exchangeRate}
            exchangeRates={exchangeRates}
            masked={maskAmounts}
            onBackHome={() => setActiveTab('inicio')}
            onOpenHistory={() => setActiveTab('historial')}
            onToggleMask={() => setMaskAmounts((m) => !m)}
            onChangeCurrency={setDisplayCurrency}
            onPayInstallment={handlePayInstallment}
            onCollectPaydayEarly={setEarlyPaydayTarget}
            onPayRecurring={handlePayRecurring}
            onOpenRecurrings={() => setActiveTab('recurrentes')}
            onAddDebt={() => {
              setEditingDebt(null);
              setDebtModalOpen(true);
            }}
            onEditDebt={(debt) => {
              setEditingDebt(debt);
              setDebtModalOpen(true);
            }}
            onAddPayday={() => {
              setEditingPayday(null);
              setPaydayModalOpen(true);
            }}
            onEditPayday={(p) => {
              setEditingPayday(p);
              setPaydayModalOpen(true);
            }}
          />
        )}

        {activeTab === 'recurrentes' && (
          <RecurringExpensesView
            recurrings={recurrings}
            accounts={accounts}
            todayStr={todayStr}
            displayCurrency={displayCurrency}
            exchangeRate={exchangeRate}
            exchangeRates={exchangeRates}
            masked={maskAmounts}
            onBackHome={() => setActiveTab('inicio')}
            onSaveRecurring={handleSaveRecurring}
            onDeleteRecurring={handleDeleteRecurring}
            onToggleActive={handleToggleRecurring}
            onPayOccurrence={handlePayRecurring}
          />
        )}

        {activeTab === 'presupuestos' && (
          <BudgetsView
            budgets={budgets}
            movements={movements}
            payments={payments}
            recurrings={recurrings}
            accounts={accounts}
            todayStr={todayStr}
            currency={legacyCurrency}
            exchangeRate={exchangeRate}
            exchangeRates={exchangeRates}
            masked={maskAmounts}
            onBackHome={() => setActiveTab('inicio')}
            onSaveBudget={handleSaveBudget}
            onCopyPreviousBudget={handleCopyPreviousBudget}
            onDeleteBudget={handleDeleteBudget}
            onQuickExpense={(cat) => {
              setQuickMovementCategory(cat);
              setQuickMovementType('gasto');
              setQuickMovementOpen(true);
            }}
          />
        )}

        {activeTab === 'metas' && (
          <div className="space-y-5">
            <SavingsGoalsView
              goals={goals}
              accounts={accounts}
              todayStr={todayStr}
              currency={legacyCurrency}
              exchangeRate={exchangeRate}
              masked={maskAmounts}
              externalCreateTrigger={goalCreateTrigger}
              onBackHome={() => setActiveTab('inicio')}
              onSaveGoal={handleSaveGoal}
              onDeleteGoal={handleDeleteGoal}
              onContributeGoal={handleContributeGoal}
              onMarkFulfilled={handleMarkGoalFulfilled}
            />
            <SavingsRulesCard
              goals={goals}
              rules={savingsRules}
              onChangeRules={handleChangeSavingsRules}
              onToast={showToast}
            />
          </div>
        )}

        {activeTab === 'deudas' && (
          <div className="space-y-5">
            <DebtsOverviewWidget
              debts={debts}
              accounts={accounts}
              paydays={paydays}
              payments={payments}
              customApps={customFinancingApps}
              exchangeRate={exchangeRate}
              alertDaysBefore={preferences.alertDaysBefore}
              todayStr={todayStr}
              onAddDebt={() => {
                setEditingDebt(null);
                setDebtModalOpen(true);
              }}
              onEditDebt={(debt) => {
                setEditingDebt(debt);
                setDebtModalOpen(true);
              }}
              onDeleteDebt={handleDeleteDebt}
              onPayInstallment={handlePayInstallment}
            />
            <PanaLedgerPanel
              entries={panaEntries}
              todayStr={todayStr}
              exchangeRate={exchangeRate}
              onChangeEntries={handleChangePanaEntries}
              onToast={showToast}
            />
            <PayoffChartWidget
              debts={debts}
              exchangeRate={exchangeRate}
              monthlyExtraBudget={preferences.monthlyExtraBudget}
              strategy={preferences.strategy}
              todayStr={todayStr}
              onUpdateSimulation={handleUpdateSimulation}
            />
            <CashInjectionCalculator
              debts={debts}
              exchangeRate={exchangeRate}
              monthlyExtraBudget={preferences.monthlyExtraBudget}
              strategy={preferences.strategy}
              todayStr={todayStr}
            />
          </div>
        )}

        {activeTab === 'cuentas' && (
          <div className="space-y-6">
            <AccountsScreenView
              accounts={accounts}
              paydays={paydays}
              currency={legacyCurrency}
              exchangeRate={exchangeRate}
              rateMode={rateMode}
              rateSyncing={rateSyncing}
              masked={maskAmounts}
              onBackHome={() => setActiveTab('inicio')}
              onToggleMask={() => setMaskAmounts((m) => !m)}
              onChangeCurrency={setDisplayCurrency}
              onChangeExchangeRate={handleManualExchangeRate}
              onSyncBcvRate={handleSyncBcvRate}
              onAddAccount={() => {
                setEditingAccount(null);
                setAccountModalOpen(true);
              }}
              onEditAccount={(acc) => {
                setEditingAccount(acc);
                setAccountModalOpen(true);
              }}
              onDeleteAccount={handleDeleteAccount}
              onToggleFavoriteAccount={handleToggleFavoriteAccount}
              onPayCard={(card) => {
                setCardPaymentTargetId(card.id);
                setCardPaymentOpen(true);
              }}
              onAddPayday={() => {
                setEditingPayday(null);
                setPaydayModalOpen(true);
              }}
              onEditPayday={(p) => {
                setEditingPayday(p);
                setPaydayModalOpen(true);
              }}
              onDeletePayday={handleDeletePayday}
            />
            <TimelineWidget
              debts={debts}
              paydays={paydays}
              accounts={accounts}
              earlyCollections={earlyCollections}
              exchangeRate={exchangeRate}
              alertDaysBefore={preferences.alertDaysBefore}
              todayStr={todayStr}
              onPayInstallment={handlePayInstallment}
              onCollectPaydayEarly={setEarlyPaydayTarget}
              onOpenCalendar={() => setActiveTab('calendario')}
            />
          </div>
        )}

        {activeTab === 'historial' && (
          <section
            className="bg-salda-surface border border-white/[0.08] rounded-2xl p-5 space-y-4"
            aria-label="Movimientos y Pagos Realizados"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
                  <History className="w-5 h-5 text-salda-accent" />
                  Registro unificado
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Ingresos, gastos rápidos y cuotas abonadas en $ USD o Bs.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setQuickMovementCategory(undefined);
                    setQuickMovementType('ingreso');
                    setQuickMovementOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-300 transition-colors"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  + Ingreso
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuickMovementCategory(undefined);
                    setQuickMovementType('gasto');
                    setQuickMovementOpen(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-semibold text-rose-300 transition-colors"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  - Gasto / POS
                </button>
                {accounts.some((a) => a.kind === 'tarjeta_credito') && (
                  <button
                    type="button"
                    onClick={() => {
                      setCardPaymentTargetId(null);
                      setCardPaymentOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-salda-accent/15 hover:bg-salda-accent/25 border border-salda-accent/35 text-xs font-semibold text-salda-accent-hover transition-colors"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Pagar TDC
                  </button>
                )}
                {!user && (
                  <button
                    type="button"
                    onClick={() => {
                      const fresh = createSeedData('demo-user');
                      setLocalWorkspace(fresh);
                      showToast('Datos de demostración restaurados');
                    }}
                    className="text-xs text-slate-400 hover:text-slate-200 underline ml-1"
                  >
                    Restaurar ejemplo
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-salda-bg border border-white/[0.06] w-fit">
              {(
                [
                  { id: 'todos', label: 'Todos' },
                  { id: 'movimientos', label: 'Ingresos / Gastos' },
                  { id: 'cuotas', label: 'Cuotas pagadas' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMovementsFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    movementsFilter === tab.id
                      ? 'bg-[#22261E] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {(() => {
              const items: Array<
                | { kind: 'movement'; date: string; data: MovementRecord }
                | { kind: 'payment'; date: string; data: PaymentRecord }
              > = [
                ...(movementsFilter !== 'cuotas'
                  ? movements.map((m) => ({ kind: 'movement' as const, date: m.date, data: m }))
                  : []),
                ...(movementsFilter !== 'movimientos'
                  ? payments.map((p) => ({ kind: 'payment' as const, date: p.paidDate, data: p }))
                  : []),
              ].sort((a, b) => b.date.localeCompare(a.date));

              if (items.length === 0) {
                return (
                  <div className="py-8 text-center text-xs text-slate-400 border-t border-white/[0.06]">
                    Aún no hay movimientos ni pagos registrados en esta vista.
                  </div>
                );
              }

              return (
                <div className="divide-y divide-white/[0.06]">
                  {items.map((entry) => {
                    if (entry.kind === 'movement') {
                      const m = entry.data;
                      const accName =
                        accounts.find((a) => a.id === m.accountId)?.name || 'Cuenta';
                      const destAccName = m.destinationAccountId
                        ? accounts.find((a) => a.id === m.destinationAccountId)?.name
                        : undefined;
                      const isIncome = m.type === 'ingreso';
                      const isTransfer = m.type === 'transferencia_tdc';
                      const usdEquiv = toUsdWithRates(
                        m.amount,
                        m.currency,
                        exchangeRate,
                        exchangeRates
                      );
                      return (
                        <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                                isIncome
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : isTransfer
                                    ? 'bg-salda-accent/15 text-salda-accent'
                                    : 'bg-rose-500/15 text-rose-400'
                              }`}
                            >
                              {isIncome ? (
                                <ArrowDownLeft className="w-4 h-4" />
                              ) : isTransfer ? (
                                <CreditCard className="w-4 h-4" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-sm font-medium text-slate-100 truncate">
                                  {m.title}
                                </span>
                                {m.paymentMethod === 'pos_tarjeta' && (
                                  <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px] font-mono">
                                    POS
                                  </span>
                                )}
                                {isTransfer && (
                                  <span className="px-1.5 py-0.5 rounded bg-salda-accent/15 text-salda-accent-hover text-[10px] font-semibold">
                                    Pago TDC
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                                <span>{m.category}</span>
                                <span aria-hidden="true">·</span>
                                <span>{formatShortDate(m.date)}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {accName}
                                  {destAccName ? ` → ${destAccName}` : ''}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <div
                                className={`font-mono tabular-nums text-sm font-semibold ${
                                  isIncome
                                    ? 'text-emerald-400'
                                    : isTransfer
                                      ? 'text-salda-accent-hover'
                                      : 'text-rose-400'
                                }`}
                              >
                                {isIncome ? '+' : '-'}
                                {formatMoney(m.amount, m.currency)}
                              </div>
                              {isTransfer && m.destinationAmount && m.destinationCurrency && m.destinationCurrency !== m.currency ? (
                                <div className="font-mono tabular-nums text-[10px] text-slate-400">
                                  → {formatMoney(m.destinationAmount, m.destinationCurrency)}
                                </div>
                              ) : m.currency !== 'USD' ? (
                                <div className="font-mono tabular-nums text-[10px] text-slate-500">
                                  ≈ {formatMoney(usdEquiv, 'USD')}
                                </div>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleDeleteMovement(m.id)}
                              aria-label={`Eliminar movimiento ${m.title}`}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    }

                    const p = entry.data;
                    const accName =
                      accounts.find((a) => a.id === p.accountId)?.name || 'Cuenta vinculada';
                    const pCurrency = p.currency === 'VES' ? 'VES' : 'USD';
                    return (
                      <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-100 truncate">
                            {p.debtTitle}
                          </div>
                          <div className="text-xs text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                            <span className="font-mono tabular-nums text-salda-accent-hover">
                              Cuota #{p.installmentNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatShortDate(p.paidDate)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{accName}</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono tabular-nums text-sm font-semibold text-salda-accent">
                            -{formatMoney(p.amount, pCurrency)}
                          </div>
                          {pCurrency === 'VES' && (
                            <div className="font-mono tabular-nums text-[10px] text-slate-500">
                              ≈ {formatMoney(toUsdBalance(p.amount, 'VES', exchangeRate), 'USD')}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </section>
        )}
      </main>

      {/* Mobile Floating Draggable "+" Button */}
      <DraggableFab
        onClick={() => {
          if (activeTab === 'cuentas') {
            setEditingAccount(null);
            setAccountModalOpen(true);
          } else if (activeTab === 'historial' || activeTab === 'presupuestos') {
            setQuickMovementCategory(undefined);
            setQuickMovementType('gasto');
            setQuickMovementOpen(true);
          } else if (activeTab === 'metas') {
            setGoalCreateTrigger((n) => n + 1);
          } else {
            setEditingDebt(null);
            setDebtModalOpen(true);
          }
        }}
        ariaLabel={
          activeTab === 'cuentas'
            ? 'Agregar nueva cuenta'
            : activeTab === 'historial' || activeTab === 'presupuestos'
              ? 'Registrar gasto POS rápido'
              : activeTab === 'metas'
                ? 'Crear nueva meta de ahorro'
                : 'Registrar nueva deuda'
        }
      >
        <Plus className="w-6 h-6 stroke-[2.25]" />
      </DraggableFab>

      {/* Mobile Bottom Tab Bar (core daily workflows: Inicio · Deudas · Agenda · Cuentas · Menú) */}
      <nav
        aria-label="Navegación móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 h-16 bg-salda-surface/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-5 items-center px-1"
      >
        {(
          [
            { id: 'inicio', label: 'Inicio', ariaLabel: 'Inicio', icon: Home },
            { id: 'deudas', label: 'Deudas', ariaLabel: 'Deudas y cuotas', icon: CreditCard },
            { id: 'calendario', label: 'Agenda', ariaLabel: 'Por cobrar y pagar', icon: CalendarDays },
            { id: 'cuentas', label: 'Cuentas', ariaLabel: 'Cuentas y tarjetas', icon: Wallet },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id && !mobileMenuOpen;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setActiveTab(tab.id);
              }}
              aria-label={tab.ariaLabel}
              className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors"
            >
              <span
                className={`px-2.5 py-1 rounded-full transition-colors ${
                  isActive ? 'bg-salda-accent-deep text-salda-accent' : 'text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span
                className={`text-[10px] font-medium whitespace-nowrap ${
                  isActive ? 'text-salda-accent' : 'text-slate-400'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMobileMenuOpen((curr) => !curr)}
          aria-label="Abrir menú"
          aria-expanded={mobileMenuOpen}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors"
        >
          <span
            className={`px-2.5 py-1 rounded-full transition-colors ${
              mobileMenuOpen ||
              activeTab === 'deudas' ||
              activeTab === 'cuentas' ||
              activeTab === 'historial' ||
              activeTab === 'recurrentes'
                ? 'bg-salda-accent-deep text-salda-accent'
                : 'text-slate-400'
            }`}
          >
            <Menu className="w-4 h-4" />
          </span>
          <span
            className={`text-[10px] font-medium whitespace-nowrap ${
              mobileMenuOpen ||
              activeTab === 'deudas' ||
              activeTab === 'cuentas' ||
              activeTab === 'historial' ||
              activeTab === 'recurrentes'
                ? 'text-salda-accent'
                : 'text-slate-400'
            }`}
          >
            Menú
          </span>
        </button>
      </nav>

      {/* Mobile Menú Drawer Sheet */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/70 flex items-end"
          onClick={() => setMobileMenuOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Menú de secciones"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[88vh] overflow-y-auto rounded-t-3xl bg-salda-surface border-t border-white/[0.1] p-5 pb-8 space-y-4"
          >
            <div className="flex items-center justify-between">
              <span className="font-display text-base font-bold text-white">Más herramientas</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Cerrar menú"
                className="p-2 rounded-full text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { id: 'presupuestos', label: 'Presupuestos', icon: PieChart },
                  { id: 'metas', label: 'Metas y reglas', icon: PiggyBank },
                  { id: 'recurrentes', label: 'Recurrentes', icon: Repeat },
                  { id: 'historial', label: 'Movimientos', icon: History },
                ] as const
              ).map((entry) => {
                const Icon = entry.icon;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(entry.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`p-3.5 rounded-2xl border text-left flex items-center gap-2.5 text-xs font-semibold transition-colors ${
                      activeTab === entry.id
                        ? 'bg-salda-surface-selected border-salda-accent text-salda-accent-hover'
                        : 'bg-salda-bg border-white/[0.08] text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{entry.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setRateComparatorOpen(true);
                }}
                className="p-3.5 rounded-2xl border bg-salda-bg border-white/[0.08] text-left flex items-center gap-2.5 text-xs font-semibold text-slate-200"
              >
                <ArrowLeftRight className="w-4 h-4 shrink-0 text-salda-accent" />
                <span>Comparador tasas</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setPinSettingsOpen(true);
                }}
                className="p-3.5 rounded-2xl border bg-salda-bg border-white/[0.08] text-left flex items-center gap-2.5 text-xs font-semibold text-slate-200"
              >
                <Lock className="w-4 h-4 shrink-0 text-salda-accent" />
                <span>Seguridad PIN</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('deudas');
                  setFocusCalculator(true);
                  setMobileMenuOpen(false);
                }}
                className="col-span-2 p-3.5 rounded-2xl border bg-salda-surface-selected hover:bg-salda-surface-selected border-salda-accent/40 text-left flex items-center justify-between gap-2.5 text-xs font-semibold text-salda-accent-hover transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Calculator className="w-4 h-4 shrink-0 text-salda-accent" />
                  <span>Calculadora de abono extra</span>
                </span>
                <span className="text-[10px] font-medium text-slate-300">Simular impacto</span>
              </button>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setCardPaymentTargetId(null);
                  setCardPaymentOpen(true);
                }}
                className="flex-1 py-2.5 rounded-xl bg-salda-accent/15 border border-salda-accent/35 text-xs font-semibold text-salda-accent-hover"
              >
                Pagar tarjeta TDC
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setCustomizerOpen(true);
                }}
                className="flex-1 py-2.5 rounded-xl bg-salda-bg border border-white/[0.08] text-xs font-semibold text-slate-200"
              >
                Personalizar inicio
              </button>
            </div>
            <div className="pt-3 border-t border-white/[0.08]">
              <VisualThemeSwitcher />
            </div>
            <PWAInstallButton fullWidth />
          </div>
        </div>
      )}

      {/* Modals */}
      <WidgetCustomizerModal
        open={customizerOpen}
        preferences={preferences}
        onClose={() => setCustomizerOpen(false)}
        onSavePreferences={handleSavePreferences}
      />

      <DebtFormModal
        open={debtModalOpen}
        editingDebt={editingDebt}
        accounts={accounts}
        customApps={customFinancingApps}
        exchangeRate={exchangeRate}
        todayStr={todayStr}
        onClose={() => setDebtModalOpen(false)}
        onSubmit={handleSaveDebt}
        onSaveCustomApp={handleSaveCustomApp}
        onDeleteCustomApp={handleDeleteCustomApp}
      />

      <AccountFormModal
        open={accountModalOpen}
        editingAccount={editingAccount}
        accounts={accounts}
        exchangeRate={exchangeRate}
        todayStr={todayStr}
        onClose={() => setAccountModalOpen(false)}
        onSubmit={handleSaveAccount}
      />

      <PaydayFormModal
        open={paydayModalOpen}
        editingPayday={editingPayday}
        accounts={accounts}
        onClose={() => setPaydayModalOpen(false)}
        onSubmit={handleSavePayday}
      />

      <QuickMovementModal
        open={quickMovementOpen}
        accounts={accounts}
        exchangeRate={exchangeRate}
        exchangeRates={exchangeRates}
        todayStr={todayStr}
        initialType={quickMovementType}
        initialCategory={quickMovementCategory}
        onClose={() => {
          setQuickMovementOpen(false);
          setQuickMovementCategory(undefined);
        }}
        onSubmit={handleSaveMovement}
        onOpenCardPayment={() => {
          setCardPaymentTargetId(null);
          setCardPaymentOpen(true);
        }}
      />

      <CardPaymentModal
        open={cardPaymentOpen}
        accounts={accounts}
        initialCardId={cardPaymentTargetId}
        exchangeRates={exchangeRates}
        todayStr={todayStr}
        onClose={() => {
          setCardPaymentOpen(false);
          setCardPaymentTargetId(null);
        }}
        onSubmit={handleCardPaymentTransfer}
      />

      <PayInstallmentModal
        open={Boolean(payInstallmentTarget)}
        debt={
          payInstallmentTarget
            ? debts.find((d) => d.id === payInstallmentTarget.debtId) ?? null
            : null
        }
        suggestedAmount={payInstallmentTarget?.amount ?? 0}
        accounts={accounts}
        customApps={customFinancingApps}
        exchangeRate={exchangeRate}
        todayStr={todayStr}
        onClose={() => setPayInstallmentTarget(null)}
        onConfirm={executePayInstallment}
      />

      <EarlyPaydayModal
        open={Boolean(earlyPaydayTarget)}
        occurrence={earlyPaydayTarget}
        accounts={accounts}
        todayStr={todayStr}
        exchangeRates={exchangeRates}
        rateHistory={rateHistory}
        onClose={() => setEarlyPaydayTarget(null)}
        onConfirm={handleConfirmEarlyPayday}
      />

      <AlertsCenterModal
        open={alertsModalOpen}
        debts={debts}
        recurrings={recurrings}
        paydays={paydays}
        accounts={accounts}
        todayStr={todayStr}
        alertDaysBefore={preferences.alertDaysBefore}
        exchangeRate={exchangeRate}
        settings={notificationSettings}
        onUpdateSettings={setNotificationSettings}
        onPayDebt={handlePayInstallment}
        onClose={() => setAlertsModalOpen(false)}
        onToast={showToast}
      />

      <RateComparatorModal
        open={rateComparatorOpen}
        exchangeRates={exchangeRates}
        history={rateHistory}
        rateSyncing={rateSyncing}
        onSyncRates={handleSyncBcvRate}
        onSelectActiveSource={(mode) =>
          handleSaveExchangeRates({ ...exchangeRates, activeRateSource: mode })
        }
        onClose={() => setRateComparatorOpen(false)}
      />

      <PinSettingsModal
        open={pinSettingsOpen}
        config={pinConfig}
        onChangeConfig={setPinConfig}
        onLockNow={() => setIsLocked(true)}
        onClose={() => setPinSettingsOpen(false)}
        onToast={showToast}
      />

      {pinConfig.enabled && isLocked && (
        <PinLockOverlay
          config={pinConfig}
          onUnlock={() => {
            setIsLocked(false);
            if (pinConfig.maskAmountsOnUnlock) {
              setMaskAmounts(true);
            }
          }}
        />
      )}

      <OfflineIndicator />

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-5 left-4 md:left-auto md:right-5 z-50 px-4 py-2.5 rounded-xl bg-salda-surface-strong border border-salda-accent/40 text-xs font-medium text-slate-100 shadow-xl flex items-center gap-3 max-w-[92vw]"
        >
          <span>{toastMessage}</span>
          {toastAction && (
            <button
              type="button"
              onClick={() => {
                toastAction.onClick();
                setToastMessage(null);
                setToastAction(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-salda-accent text-salda-accent-ink font-bold text-[11px] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              {toastAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
