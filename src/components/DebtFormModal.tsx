import React, { useEffect, useMemo, useState } from 'react';
import { Plus, RotateCcw, Trash2, X } from 'lucide-react';
import type {
  CustomAppIcon,
  CustomFinancingApp,
  DebtItem,
  DebtProvider,
  FinancialAccount,
  PaymentFrequency,
} from '../types/finance';
import {
  calculateFinancingTerms,
  fromUsdToCurrency,
  PROVIDER_PRESETS,
  toUsdBalance,
} from '../utils/debtEngine';
import {
  encodeCustomAppId,
  findFinancingAppByName,
  getFinancingAppByCatalogId,
  isPanaDebt,
  VENEZUELA_FINANCING_APPS,
  type FinancingAppCatalogItem,
} from '../data/financingAppsCatalog';
import { formatMoney, formatShortDate } from '../utils/formatters';
import { CustomAppIconGlyph, PanaBrandEmblem, ProviderBrandEmblem } from './ProviderBrandEmblem';

const CUSTOM_APP_COLORS = [
  '#38BDF8',
  '#FACC15',
  '#22D3EE',
  '#10B981',
  '#F97316',
  '#8B5CF6',
  '#EC4899',
  '#E11D48',
];

const CUSTOM_APP_ICONS: Array<{ id: CustomAppIcon; label: string }> = [
  { id: 'bag', label: 'Bolsa' },
  { id: 'store', label: 'Tienda' },
  { id: 'bolt', label: 'Rayo' },
  { id: 'wallet', label: 'Billetera' },
  { id: 'card', label: 'Tarjeta' },
  { id: 'sparkles', label: 'Otro' },
];

interface DebtFormModalProps {
  open: boolean;
  editingDebt: DebtItem | null;
  accounts: FinancialAccount[];
  customApps?: CustomFinancingApp[];
  exchangeRate?: number;
  todayStr: string;
  onClose: () => void;
  onSubmit: (debtInput: Omit<DebtItem, 'id' | 'userId'>, existingId?: string) => void;
  onSaveCustomApp?: (app: CustomFinancingApp) => void;
  onDeleteCustomApp?: (appId: string) => void;
}

export const DebtFormModal: React.FC<DebtFormModalProps> = ({
  open,
  editingDebt,
  accounts,
  customApps = [],
  exchangeRate = 52,
  todayStr,
  onClose,
  onSubmit,
  onSaveCustomApp,
  onDeleteCustomApp,
}) => {
  const [provider, setProvider] = useState<DebtProvider>('cashea');
  const [isPanaSelected, setIsPanaSelected] = useState(false);
  const [selectedCustomAppId, setSelectedCustomAppId] = useState<string | null>(null);
  const [creatingApp, setCreatingApp] = useState(false);
  const [newAppName, setNewAppName] = useState('');
  const [newAppCatalogId, setNewAppCatalogId] = useState<string | null>(null);
  const [newAppColor, setNewAppColor] = useState(CUSTOM_APP_COLORS[0]);
  const [newAppIcon, setNewAppIcon] = useState<CustomAppIcon>('bag');
  const [newAppInitPct, setNewAppInitPct] = useState('30');
  const [newAppInstallments, setNewAppInstallments] = useState('4');
  const [newAppFreq, setNewAppFreq] = useState<PaymentFrequency>('quincenal');
  const [newAppApr, setNewAppApr] = useState('0');
  const [appFormError, setAppFormError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'VES'>('USD');
  const [manualCurrencyChoice, setManualCurrencyChoice] = useState(false);
  const [totalAmount, setTotalAmount] = useState('240');
  const [initialPct, setInitialPct] = useState('40');
  const [totalInstallments, setTotalInstallments] = useState('3');
  const [paidInstallments, setPaidInstallments] = useState('0');
  const [interestRateApr, setInterestRateApr] = useState('0');
  const [frequency, setFrequency] = useState<PaymentFrequency>('quincenal');
  const [purchaseDate, setPurchaseDate] = useState(todayStr);
  const [nextDueDate, setNextDueDate] = useState(todayStr);
  const [manualDueOverride, setManualDueOverride] = useState(false);
  const [cutoffDay, setCutoffDay] = useState('18');
  const [dueDay, setDueDay] = useState('28');
  const [linkedAccountId, setLinkedAccountId] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  const selectedCustomApp = useMemo(
    () =>
      selectedCustomAppId && selectedCustomAppId !== 'pana'
        ? customApps.find((a) => a.id === selectedCustomAppId) ?? null
        : null,
    [customApps, selectedCustomAppId]
  );

  const selectedCatalogPreview = useMemo(
    () => (newAppCatalogId ? getFinancingAppByCatalogId(newAppCatalogId) : null),
    [newAppCatalogId]
  );

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === linkedAccountId),
    [accounts, linkedAccountId]
  );
  const usesBillingCycle =
    provider === 'tarjeta_credito' || selectedAccount?.kind === 'tarjeta_credito';

  useEffect(() => {
    if (!open) return;
    setError(null);
    setCreatingApp(false);
    setAppFormError(null);
    setNewAppName('');
    setNewAppCatalogId(null);
    if (editingDebt) {
      const editingPana = isPanaDebt(editingDebt);
      setProvider(editingDebt.provider);
      setIsPanaSelected(editingPana);
      setSelectedCustomAppId(editingPana ? 'pana' : editingDebt.customProviderId || null);
      setTitle(editingDebt.title);
      setCurrency(editingDebt.currency === 'VES' ? 'VES' : 'USD');
      setManualCurrencyChoice(true);
      setTotalAmount(String(editingDebt.totalAmount));
      const pct =
        editingDebt.totalAmount > 0
          ? Math.round((editingDebt.initialPaid / editingDebt.totalAmount) * 100)
          : 0;
      setInitialPct(String(pct));
      setTotalInstallments(String(editingDebt.totalInstallments));
      setPaidInstallments(String(editingDebt.paidInstallments));
      setInterestRateApr(String(editingDebt.interestRateApr));
      setFrequency(editingDebt.frequency);
      setPurchaseDate(editingDebt.purchaseDate || todayStr);
      setNextDueDate(editingDebt.nextDueDate);
      setManualDueOverride(true);
      const acc = accounts.find((a) => a.id === editingDebt.linkedAccountId);
      setCutoffDay(String(editingDebt.cutoffDay || acc?.cutoffDay || 18));
      setDueDay(String(editingDebt.dueDay || acc?.dueDay || 28));
      setLinkedAccountId(editingDebt.linkedAccountId || accounts[0]?.id || '');
      setNotes(editingDebt.notes || '');
    } else {
      const preset = PROVIDER_PRESETS.cashea;
      const defaultAcc = accounts[0];
      const cardAcc = accounts.find((a) => a.kind === 'tarjeta_credito');
      setProvider('cashea');
      setIsPanaSelected(false);
      setSelectedCustomAppId(null);
      setTitle('');
      setCurrency('USD');
      setManualCurrencyChoice(false);
      setTotalAmount('200');
      setInitialPct(String(preset.defaultInitialPercent));
      setTotalInstallments(String(preset.defaultInstallments));
      setPaidInstallments('0');
      setInterestRateApr(String(preset.defaultApr));
      setFrequency(preset.defaultFrequency);
      setPurchaseDate(todayStr);
      setNextDueDate(todayStr);
      setManualDueOverride(false);
      setCutoffDay(String(cardAcc?.cutoffDay || 18));
      setDueDay(String(cardAcc?.dueDay || 28));
      setLinkedAccountId(defaultAcc?.id || '');
      setNotes('');
    }
  }, [open, editingDebt, accounts, todayStr]);

  const handleProviderChange = (nextProvider: DebtProvider) => {
    setIsPanaSelected(false);
    setSelectedCustomAppId(null);
    setCreatingApp(false);
    setProvider(nextProvider);
    const preset = PROVIDER_PRESETS[nextProvider];
    setInitialPct(String(preset.defaultInitialPercent));
    setTotalInstallments(String(preset.defaultInstallments));
    setInterestRateApr(String(preset.defaultApr));
    setFrequency(preset.defaultFrequency);
    setManualDueOverride(false);

    if (nextProvider === 'tarjeta_credito') {
      const cardAcc =
        accounts.find((a) => a.id === linkedAccountId && a.kind === 'tarjeta_credito') ||
        accounts.find((a) => a.kind === 'tarjeta_credito');
      if (cardAcc) {
        setLinkedAccountId(cardAcc.id);
        if (cardAcc.cutoffDay > 0) setCutoffDay(String(cardAcc.cutoffDay));
        if (cardAcc.dueDay > 0) setDueDay(String(cardAcc.dueDay));
      }
    }
  };

  const handleSelectPana = () => {
    setCreatingApp(false);
    setProvider('otro');
    setIsPanaSelected(true);
    setSelectedCustomAppId('pana');
    setInitialPct('0');
    setTotalInstallments('1');
    setInterestRateApr('0');
    setFrequency('mensual');
    setManualDueOverride(false);
  };

  const handleSelectCustomApp = (app: CustomFinancingApp) => {
    setCreatingApp(false);
    setIsPanaSelected(false);
    setProvider('otro');
    setSelectedCustomAppId(app.id);
    setInitialPct(String(app.defaultInitialPercent));
    setTotalInstallments(String(app.defaultInstallments));
    setInterestRateApr(String(app.defaultApr));
    setFrequency(app.defaultFrequency);
    setManualDueOverride(false);
  };

  // Two-way auto-sync: typing a Venezuelan financing app name selects its real Play Store logo & brand color
  const handleNewAppNameChange = (value: string) => {
    setNewAppName(value);
    setAppFormError(null);
    const matched = findFinancingAppByName(value);
    if (matched) {
      setNewAppCatalogId(matched.id);
      setNewAppColor(matched.color);
      setNewAppInitPct(String(matched.defaultInitialPercent));
      setNewAppInstallments(String(matched.defaultInstallments));
      setNewAppFreq(matched.defaultFrequency);
      setNewAppApr(String(matched.defaultApr));
    } else if (!value.trim()) {
      setNewAppCatalogId(null);
    }
  };

  // Two-way auto-sync: clicking a real Play Store logo automatically fills the official app name & defaults
  const handlePickCatalogLogo = (item: FinancingAppCatalogItem) => {
    setNewAppCatalogId(item.id);
    setNewAppName(item.name);
    setNewAppColor(item.color);
    setNewAppInitPct(String(item.defaultInitialPercent));
    setNewAppInstallments(String(item.defaultInstallments));
    setNewAppFreq(item.defaultFrequency);
    setNewAppApr(String(item.defaultApr));
    setAppFormError(null);
  };

  const handleCreateCustomApp = () => {
    const cleanName = newAppName.trim();
    if (!cleanName) {
      setAppFormError('Escribe el nombre o selecciona uno de los logos de Venezuela.');
      return;
    }
    const matchedByName = newAppCatalogId
      ? getFinancingAppByCatalogId(newAppCatalogId)
      : findFinancingAppByName(cleanName);
    const created: CustomFinancingApp = {
      id: encodeCustomAppId(matchedByName?.id ?? null),
      name: cleanName.slice(0, 50),
      color: newAppColor,
      icon: newAppIcon,
      defaultInitialPercent: Math.max(0, Math.min(95, Number(newAppInitPct) || 0)),
      defaultInstallments: Math.max(1, Math.min(360, Math.round(Number(newAppInstallments) || 4))),
      defaultFrequency: newAppFreq,
      defaultApr: Math.max(0, Math.min(500, Number(newAppApr) || 0)),
    };
    onSaveCustomApp?.(created);
    setIsPanaSelected(false);
    setProvider('otro');
    setSelectedCustomAppId(created.id);
    setInitialPct(String(created.defaultInitialPercent));
    setTotalInstallments(String(created.defaultInstallments));
    setInterestRateApr(String(created.defaultApr));
    setFrequency(created.defaultFrequency);
    setManualDueOverride(false);
    if (!title.trim()) {
      setTitle(`${created.name} · `);
    }
    setCreatingApp(false);
    setNewAppName('');
    setNewAppCatalogId(null);
    setAppFormError(null);
  };

  const handleAccountChange = (nextAccountId: string) => {
    setLinkedAccountId(nextAccountId);
    const acc = accounts.find((a) => a.id === nextAccountId);
    if (acc && !manualCurrencyChoice && !editingDebt) {
      setCurrency(acc.currency);
    }
    if (acc?.kind === 'tarjeta_credito') {
      if (acc.cutoffDay > 0) setCutoffDay(String(acc.cutoffDay));
      if (acc.dueDay > 0) setDueDay(String(acc.dueDay));
      setManualDueOverride(false);
    }
  };

  const preview = useMemo(() => {
    return calculateFinancingTerms({
      provider,
      totalAmount: Number(totalAmount) || 0,
      initialPercent: Number(initialPct) || 0,
      totalInstallments: Number(totalInstallments) || 1,
      paidInstallments: Number(paidInstallments) || 0,
      interestRateApr: Number(interestRateApr) || 0,
      frequency,
      purchaseDate: purchaseDate || todayStr,
      cutoffDay: usesBillingCycle ? Number(cutoffDay) || 18 : undefined,
      dueDay: usesBillingCycle ? Number(dueDay) || 28 : undefined,
    });
  }, [
    provider,
    totalAmount,
    initialPct,
    totalInstallments,
    paidInstallments,
    interestRateApr,
    frequency,
    purchaseDate,
    todayStr,
    usesBillingCycle,
    cutoffDay,
    dueDay,
  ]);

  const effectiveNextDueDate = manualDueOverride ? nextDueDate : preview.nextDueDate;

  const elapsedInstallments = useMemo(
    () => preview.schedule.filter((r) => r.dueDate < todayStr).length,
    [preview.schedule, todayStr]
  );

  const upcomingPreviewRows = useMemo(() => {
    const startIdx = Math.min(
      preview.schedule.length,
      Math.max(0, Math.round(Number(paidInstallments) || 0))
    );
    return preview.schedule.slice(startIdx, startIdx + 3);
  }, [preview.schedule, paidInstallments]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const numericTotal = Number(totalAmount);
    const numericInstallments = Math.round(Number(totalInstallments));
    const numericPaid = Math.round(Number(paidInstallments));
    const finalDueDate = effectiveNextDueDate;

    if (!cleanTitle) {
      setError('Ingresa un nombre o comercio para identificar esta deuda.');
      return;
    }
    if (!Number.isFinite(numericTotal) || numericTotal <= 0) {
      setError('El monto total debe ser mayor a cero.');
      return;
    }
    if (!Number.isFinite(numericInstallments) || numericInstallments < 1) {
      setError('El número de cuotas debe ser al menos 1.');
      return;
    }
    if (numericPaid < 0 || numericPaid > numericInstallments) {
      setError('Las cuotas pagadas no pueden superar el total de cuotas.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(finalDueDate)) {
      setError('Selecciona una fecha válida para la próxima cuota.');
      return;
    }

    const termsChanged =
      !editingDebt ||
      editingDebt.provider !== provider ||
      (editingDebt.currency ?? 'USD') !== currency ||
      editingDebt.totalAmount !== numericTotal ||
      editingDebt.totalInstallments !== numericInstallments ||
      editingDebt.paidInstallments !== numericPaid ||
      editingDebt.interestRateApr !== preview.interestRateApr ||
      editingDebt.frequency !== preview.frequency ||
      editingDebt.initialPaid !== preview.initialPaid ||
      editingDebt.purchaseDate !== purchaseDate;

    const activeCustomId = isPanaSelected ? 'pana' : selectedCustomAppId || undefined;
    const activeCustomName = isPanaSelected
      ? 'Pana'
      : selectedCustomApp?.name ||
        (provider === 'otro' && selectedCustomAppId === editingDebt?.customProviderId
          ? editingDebt?.customProviderName
          : undefined);
    const activeCustomColor = isPanaSelected
      ? '#F59E0B'
      : selectedCustomApp?.color ||
        (provider === 'otro' && selectedCustomAppId === editingDebt?.customProviderId
          ? editingDebt?.customProviderColor
          : undefined);
    const activeCustomIcon: CustomAppIcon | undefined = isPanaSelected
      ? 'sparkles'
      : selectedCustomApp?.icon ||
        (provider === 'otro' && selectedCustomAppId === editingDebt?.customProviderId
          ? editingDebt?.customProviderIcon
          : undefined);

    onSubmit(
      {
        title: cleanTitle,
        provider: isPanaSelected ? 'otro' : provider,
        currency,
        customProviderId: activeCustomId,
        customProviderName: activeCustomName,
        customProviderColor: activeCustomColor,
        customProviderIcon: activeCustomIcon,
        totalAmount: numericTotal,
        initialPaid: preview.initialPaid,
        remainingAmount: termsChanged ? preview.remainingAmount : editingDebt.remainingAmount,
        interestRateApr: preview.interestRateApr,
        frequency: preview.frequency,
        totalInstallments: preview.totalInstallments,
        paidInstallments: numericPaid,
        installmentAmount: preview.installmentAmount,
        purchaseDate: /^\d{4}-\d{2}-\d{2}$/.test(purchaseDate) ? purchaseDate : undefined,
        nextDueDate: finalDueDate,
        cutoffDay: usesBillingCycle ? Math.max(1, Math.min(31, Number(cutoffDay) || 18)) : undefined,
        dueDay: usesBillingCycle ? Math.max(1, Math.min(31, Number(dueDay) || 28)) : undefined,
        creditLimit:
          selectedAccount?.kind === 'tarjeta_credito'
            ? selectedAccount.creditLimit
            : editingDebt?.creditLimit,
        linkedAccountId: linkedAccountId || accounts[0]?.id || '',
        status:
          (termsChanged ? preview.remainingAmount : editingDebt.remainingAmount) <= 0
            ? 'saldada'
            : 'activa',
        notes: notes.trim(),
      },
      editingDebt?.id
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="debt-form-title"
    >
      <div className="w-full max-w-xl bg-salda-surface border border-white/[0.1] rounded-2xl p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="debt-form-title" className="text-lg font-semibold text-slate-100">
              {editingDebt ? 'Editar financiamiento o deuda' : 'Nueva deuda o financiamiento'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Elige entre tu aplicación de financiamiento, tarjeta de crédito, apps de préstamo o Pana.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario de deuda"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Visual Platform & Custom App Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="block text-xs font-medium text-slate-300">
                Aplicación o método de financiamiento
              </span>
              <button
                type="button"
                data-testid="toggle-create-app-btn"
                onClick={() => {
                  setCreatingApp((v) => !v);
                  setAppFormError(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-salda-accent hover:text-salda-accent-hover transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                {creatingApp ? 'Cerrar creador' : 'Crear app'}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.values(PROVIDER_PRESETS) as Array<(typeof PROVIDER_PRESETS)[DebtProvider]>)
                .filter((p) => p.provider !== 'otro')
                .map((p) => {
                  const isSelected = !selectedCustomAppId && !isPanaSelected && provider === p.provider;
                  const shortLabel =
                    p.provider === 'tarjeta_credito'
                      ? 'Tarjeta'
                      : p.provider === 'prestamo'
                        ? 'Préstamo'
                        : p.label.replace(' Crédito', '');
                  return (
                    <button
                      key={p.provider}
                      type="button"
                      onClick={() => handleProviderChange(p.provider)}
                      aria-pressed={isSelected}
                      className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                        isSelected
                          ? 'bg-salda-surface-selected border-salda-accent text-white'
                          : 'bg-salda-bg border-white/[0.08] hover:border-white/20 text-slate-300'
                      }`}
                    >
                      <ProviderBrandEmblem provider={p.provider} size="sm" />
                      <span className="text-xs font-medium truncate">{shortLabel}</span>
                    </button>
                  );
                })}

              {/* Pana (loan from a friend) */}
              <button
                type="button"
                data-testid="provider-tile-pana"
                onClick={handleSelectPana}
                aria-pressed={isPanaSelected}
                className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                  isPanaSelected
                    ? 'bg-salda-surface-selected border-amber-400 text-white'
                    : 'bg-salda-bg border-white/[0.08] hover:border-white/20 text-slate-300'
                }`}
              >
                <PanaBrandEmblem size="sm" />
                <span className="text-xs font-medium truncate">Pana</span>
              </button>

              {/* Other */}
              <button
                type="button"
                onClick={() => handleProviderChange('otro')}
                aria-pressed={!selectedCustomAppId && !isPanaSelected && provider === 'otro'}
                className={`p-2 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                  !selectedCustomAppId && !isPanaSelected && provider === 'otro'
                    ? 'bg-salda-surface-selected border-salda-accent text-white'
                    : 'bg-salda-bg border-white/[0.08] hover:border-white/20 text-slate-300'
                }`}
              >
                <ProviderBrandEmblem provider="otro" size="sm" />
                <span className="text-xs font-medium truncate">Otro</span>
              </button>

              {customApps.map((app) => {
                const isSelected = selectedCustomAppId === app.id;
                return (
                  <div key={app.id} className="relative group">
                    <button
                      type="button"
                      onClick={() => handleSelectCustomApp(app)}
                      aria-pressed={isSelected}
                      className={`w-full p-2 pr-6 rounded-xl border text-left flex items-center gap-2 transition-colors ${
                        isSelected
                          ? 'bg-salda-surface-selected border-salda-accent text-white'
                          : 'bg-salda-bg border-white/[0.08] hover:border-white/20 text-slate-300'
                      }`}
                    >
                      <ProviderBrandEmblem
                        provider="otro"
                        customId={app.id}
                        customName={app.name}
                        customColor={app.color}
                        customIcon={app.icon}
                        size="sm"
                      />
                      <span className="text-xs font-medium truncate">{app.name}</span>
                    </button>
                    {onDeleteCustomApp && (
                      <button
                        type="button"
                        onClick={() => {
                          if (selectedCustomAppId === app.id) {
                            setSelectedCustomAppId(null);
                            setProvider('otro');
                          }
                          onDeleteCustomApp(app.id);
                        }}
                        aria-label={`Eliminar aplicación ${app.name}`}
                        className="absolute right-1.5 top-1.5 p-1 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {isPanaSelected && (
              <p className="text-[11px] text-amber-300/90">
                Pana: dinero que le pediste prestado a un amigo o familiar y vas a devolver.
              </p>
            )}

            {creatingApp && (
              <div
                data-testid="custom-app-builder"
                className="p-3.5 rounded-xl bg-salda-bg border border-salda-accent/35 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-salda-accent">
                    Apps de financiamiento en Venezuela
                  </span>
                  {selectedCatalogPreview && (
                    <span className="text-[11px] text-slate-300 flex items-center gap-1.5">
                      <img
                        src={selectedCatalogPreview.logo}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-4 h-4 rounded object-cover"
                      />
                      <span>Sincronizado: {selectedCatalogPreview.shortName}</span>
                    </span>
                  )}
                </div>

                {/* Name input synced two-way with Play Store logos */}
                <div className="space-y-1.5">
                  <label htmlFor="new-app-name" className="block text-[11px] font-medium text-slate-300">
                    Nombre de la aplicación (sincroniza el logo automáticamente)
                  </label>
                  <div className="flex items-center gap-2">
                    {selectedCatalogPreview ? (
                      <span className="w-9 h-9 rounded-xl overflow-hidden shrink-0 border border-white/15 bg-white">
                        <img
                          src={selectedCatalogPreview.logo}
                          alt={selectedCatalogPreview.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </span>
                    ) : (
                      <span
                        className="w-9 h-9 rounded-xl shrink-0 border border-white/15 flex items-center justify-center"
                        style={{
                          backgroundColor: `${newAppColor}24`,
                          color: newAppColor,
                        }}
                      >
                        <CustomAppIconGlyph icon={newAppIcon} className="w-4 h-4" />
                      </span>
                    )}
                    <input
                      id="new-app-name"
                      type="text"
                      value={newAppName}
                      onChange={(e) => handleNewAppNameChange(e.target.value)}
                      placeholder="Ej: Weppa, Chollo, Krece, CrediTotal, Quo..."
                      className="flex-1 bg-salda-surface border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-xs text-white outline-none"
                    />
                  </div>
                </div>

                {/* Real Play Store Logo Picker Grid */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-slate-300">
                    Elige un logo real de Play Store (rellena el nombre solo)
                  </span>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                    {VENEZUELA_FINANCING_APPS.map((item) => {
                      const active = newAppCatalogId === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`catalog-logo-${item.id}`}
                          onClick={() => handlePickCatalogLogo(item)}
                          aria-pressed={active}
                          className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-colors ${
                            active
                              ? 'bg-salda-surface-selected border-salda-accent text-white'
                              : 'bg-salda-surface border-white/[0.08] text-slate-300 hover:border-white/20'
                          }`}
                        >
                          <span className="w-9 h-9 rounded-lg overflow-hidden bg-white border border-white/15 shrink-0">
                            <img
                              src={item.logo}
                              alt={item.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </span>
                          <span className="text-[10px] font-medium truncate w-full text-center">
                            {item.shortName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Fallback color & icon for apps not in Play Store catalog */}
                {!selectedCatalogPreview && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-medium text-slate-300">
                        Color personalizado
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {CUSTOM_APP_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setNewAppColor(c)}
                            aria-label={`Color ${c}`}
                            className={`w-6 h-6 rounded-full border-2 transition-transform ${
                              newAppColor === c
                                ? 'border-white scale-110'
                                : 'border-transparent opacity-80 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-medium text-slate-300">
                        Ícono alternativo
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {CUSTOM_APP_ICONS.map((ic) => (
                          <button
                            key={ic.id}
                            type="button"
                            onClick={() => setNewAppIcon(ic.id)}
                            aria-label={`Ícono ${ic.label}`}
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${
                              newAppIcon === ic.id
                                ? 'bg-salda-surface-selected border-salda-accent text-salda-accent'
                                : 'bg-salda-surface border-white/[0.08] text-slate-400 hover:text-white'
                            }`}
                          >
                            <CustomAppIconGlyph icon={ic.id} className="w-3.5 h-3.5" />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="new-app-init" className="block text-[10px] text-slate-400">
                      Inicial (%)
                    </label>
                    <input
                      id="new-app-init"
                      type="number"
                      min="0"
                      max="95"
                      value={newAppInitPct}
                      onChange={(e) => setNewAppInitPct(e.target.value)}
                      className="w-full bg-salda-surface border border-white/[0.1] rounded-lg px-2 py-1.5 text-xs font-mono text-white outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="new-app-inst" className="block text-[10px] text-slate-400">
                      Cuotas
                    </label>
                    <input
                      id="new-app-inst"
                      type="number"
                      min="1"
                      max="360"
                      value={newAppInstallments}
                      onChange={(e) => setNewAppInstallments(e.target.value)}
                      className="w-full bg-salda-surface border border-white/[0.1] rounded-lg px-2 py-1.5 text-xs font-mono text-white outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="new-app-freq" className="block text-[10px] text-slate-400">
                      Frecuencia
                    </label>
                    <select
                      id="new-app-freq"
                      value={newAppFreq}
                      onChange={(e) => setNewAppFreq(e.target.value as PaymentFrequency)}
                      className="w-full bg-salda-surface border border-white/[0.1] rounded-lg px-2 py-1.5 text-xs text-white outline-none"
                    >
                      <option value="quincenal">Quincenal</option>
                      <option value="mensual">Mensual</option>
                      <option value="semanal">Semanal</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="new-app-apr" className="block text-[10px] text-slate-400">
                      Interés %
                    </label>
                    <input
                      id="new-app-apr"
                      type="number"
                      min="0"
                      max="300"
                      step="0.5"
                      value={newAppApr}
                      onChange={(e) => setNewAppApr(e.target.value)}
                      className="w-full bg-salda-surface border border-white/[0.1] rounded-lg px-2 py-1.5 text-xs font-mono text-white outline-none"
                    />
                  </div>
                </div>

                {appFormError && (
                  <p role="alert" className="text-[11px] text-rose-400 font-medium">
                    {appFormError}
                  </p>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreatingApp(false)}
                    className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    data-testid="save-custom-app-btn"
                    onClick={handleCreateCustomApp}
                    className="px-3.5 py-1.5 rounded-lg bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold"
                  >
                    Guardar aplicación
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="debt-title" className="block text-xs font-medium text-slate-300">
                {isPanaSelected ? '¿A quién le debes?' : 'Descripción o comercio'}
              </label>
              <input
                id="debt-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isPanaSelected
                    ? 'Ej: Carlos · Préstamo para el mercado'
                    : 'Ej: Cashea · Electrodomésticos'
                }
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="debt-total" className="block text-xs font-medium text-slate-300">
                  Monto total ({currency === 'VES' ? 'Bs' : 'USD'})
                </label>
                <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-salda-bg border border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrency('USD');
                      setManualCurrencyChoice(true);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                      currency === 'USD'
                        ? 'bg-salda-accent text-salda-accent-ink'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    $ USD
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCurrency('VES');
                      setManualCurrencyChoice(true);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-colors ${
                      currency === 'VES'
                        ? 'bg-salda-accent text-salda-accent-ink'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Bs VES
                  </button>
                </div>
              </div>
              <input
                id="debt-total"
                type="number"
                step={currency === 'VES' ? '1' : '0.01'}
                min="0"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100 outline-none"
              />
              <div className="text-[11px] font-mono tabular-nums text-slate-400">
                Equivalente BCV: ≈{' '}
                {currency === 'VES'
                  ? formatMoney(toUsdBalance(Number(totalAmount) || 0, 'VES', exchangeRate), 'USD')
                  : formatMoney(fromUsdToCurrency(Number(totalAmount) || 0, 'VES', exchangeRate), 'VES')}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="debt-initial-pct" className="block text-xs font-medium text-slate-300">
                Inicial (%)
              </label>
              <input
                id="debt-initial-pct"
                type="number"
                min="0"
                max="95"
                value={initialPct}
                onChange={(e) => setInitialPct(e.target.value)}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="debt-installments" className="block text-xs font-medium text-slate-300">
                Total cuotas
              </label>
              <input
                id="debt-installments"
                type="number"
                min="1"
                max="360"
                value={totalInstallments}
                onChange={(e) => setTotalInstallments(e.target.value)}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="debt-paid-count" className="block text-xs font-medium text-slate-300">
                Ya pagadas
              </label>
              <input
                id="debt-paid-count"
                type="number"
                min="0"
                max={totalInstallments}
                value={paidInstallments}
                onChange={(e) => {
                  setPaidInstallments(e.target.value);
                  setManualDueOverride(false);
                }}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="debt-apr" className="block text-xs font-medium text-slate-300">
                Interés (% APR)
              </label>
              <input
                id="debt-apr"
                type="number"
                step="0.1"
                min="0"
                max="300"
                value={interestRateApr}
                onChange={(e) => setInterestRateApr(e.target.value)}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="debt-frequency" className="block text-xs font-medium text-slate-300">
                Frecuencia
              </label>
              <select
                id="debt-frequency"
                value={frequency}
                onChange={(e) => {
                  setFrequency(e.target.value as PaymentFrequency);
                  setManualDueOverride(false);
                }}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
              >
                <option value="quincenal">Quincenal (c/14 días)</option>
                <option value="mensual">Mensual</option>
                <option value="semanal">Semanal</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="debt-account" className="block text-xs font-medium text-slate-300">
                Cuenta o tarjeta vinculada
              </label>
              <select
                id="debt-account"
                value={linkedAccountId}
                onChange={(e) => handleAccountChange(e.target.value)}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm text-slate-100 outline-none"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
                {accounts.length === 0 && <option value="">Cuenta principal</option>}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="debt-purchase-date" className="block text-xs font-medium text-slate-300">
                  Fecha de compra / inicio
                </label>
                {elapsedInstallments > 0 && Number(paidInstallments) !== elapsedInstallments && (
                  <button
                    type="button"
                    onClick={() => {
                      setPaidInstallments(String(elapsedInstallments));
                      setManualDueOverride(false);
                    }}
                    className="text-[11px] text-salda-accent hover:text-salda-accent-hover font-medium"
                  >
                    Marcar {elapsedInstallments} vencidas
                  </button>
                )}
              </div>
              <input
                id="debt-purchase-date"
                type="date"
                value={purchaseDate}
                onChange={(e) => {
                  setPurchaseDate(e.target.value);
                  setManualDueOverride(false);
                }}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm font-mono text-slate-100 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="debt-due-date" className="block text-xs font-medium text-slate-300">
                  Próximo vencimiento
                </label>
                {manualDueOverride && (
                  <button
                    type="button"
                    onClick={() => setManualDueOverride(false)}
                    className="inline-flex items-center gap-1 text-[11px] text-salda-accent hover:text-salda-accent-hover font-medium"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Recalcular
                  </button>
                )}
              </div>
              <input
                id="debt-due-date"
                type="date"
                value={effectiveNextDueDate}
                onChange={(e) => {
                  setNextDueDate(e.target.value);
                  setManualDueOverride(true);
                }}
                className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm font-mono text-slate-100 outline-none"
              />
            </div>
          </div>

          {usesBillingCycle && (
            <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-salda-bg border border-white/[0.06]">
              <div className="space-y-1.5">
                <label htmlFor="debt-cutoff-day" className="block text-xs font-medium text-slate-300">
                  Día de corte tarjeta
                </label>
                <input
                  id="debt-cutoff-day"
                  type="number"
                  min="1"
                  max="31"
                  value={cutoffDay}
                  onChange={(e) => {
                    setCutoffDay(e.target.value);
                    setManualDueOverride(false);
                  }}
                  className="w-full bg-salda-surface border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-1.5 text-sm font-mono tabular-nums text-slate-100 outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="debt-cycle-due-day" className="block text-xs font-medium text-slate-300">
                  Día límite de pago
                </label>
                <input
                  id="debt-cycle-due-day"
                  type="number"
                  min="1"
                  max="31"
                  value={dueDay}
                  onChange={(e) => {
                    setDueDay(e.target.value);
                    setManualDueOverride(false);
                  }}
                  className="w-full bg-salda-surface border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-1.5 text-sm font-mono tabular-nums text-slate-100 outline-none"
                />
              </div>
            </div>
          )}

          {/* Live Calculated Preview */}
          <div className="p-3.5 rounded-lg bg-salda-bg border border-white/[0.06] space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <div className="text-slate-400">Inicial pagada</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-slate-100 mt-0.5">
                  {formatMoney(preview.initialPaid, currency)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Saldo pendiente</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-amber-400 mt-0.5">
                  {formatMoney(preview.remainingAmount, currency)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Cuota calculada</div>
                <div className="font-mono tabular-nums text-sm font-semibold text-salda-accent mt-0.5">
                  {formatMoney(preview.installmentAmount, currency)}
                </div>
              </div>
            </div>

            {preview.billingCycle && (
              <div className="pt-2 border-t border-white/[0.06] text-[11px] text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  Cierre de corte:{' '}
                  <strong className="font-medium text-slate-100">
                    {formatShortDate(preview.billingCycle.statementCloseDate)}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Primer pago del ciclo:{' '}
                  <strong className="font-medium text-salda-accent">
                    {formatShortDate(preview.billingCycle.firstDueDate)}
                  </strong>
                </span>
                {preview.billingCycle.rolledToNextCycle && (
                  <span className="text-amber-300">(pasa al siguiente corte)</span>
                )}
              </div>
            )}

            {upcomingPreviewRows.length > 0 && (
              <div className="pt-2 border-t border-white/[0.06] text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-slate-300 font-medium">Próximas cuotas:</span>
                {upcomingPreviewRows.map((row, idx) => (
                  <React.Fragment key={row.installmentNumber}>
                    {idx > 0 && <span aria-hidden="true">·</span>}
                    <span className="font-mono tabular-nums">
                      #{row.installmentNumber} {formatShortDate(row.dueDate)} (
                      {formatMoney(row.paymentAmount, currency)})
                    </span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="debt-notes" className="block text-xs font-medium text-slate-300">
              Nota opcional
            </label>
            <input
              id="debt-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Cuota sin interés si pago puntual"
              className="w-full bg-salda-bg border border-white/[0.1] focus:border-salda-accent rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-400 font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-slate-300 hover:bg-white/[0.06] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold transition-colors"
            >
              {editingDebt ? 'Guardar cambios' : 'Guardar deuda'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
