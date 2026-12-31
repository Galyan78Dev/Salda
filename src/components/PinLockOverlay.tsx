import React, { useEffect, useState } from 'react';
import { Delete, Lock, ShieldCheck, Unlock, X } from 'lucide-react';
import {
  clearPinConfig,
  createPinConfig,
  isValidPinFormat,
  savePinConfig,
  verifyPinAgainstConfig,
  type AutoLockTimer,
  type PinSecurityConfig,
} from '../utils/pinSecurity';

interface PinLockOverlayProps {
  config: PinSecurityConfig;
  onUnlock: () => void;
}

export const PinLockOverlay: React.FC<PinLockOverlayProps> = ({ config, onUnlock }) => {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  const tryVerify = async (value: string) => {
    setChecking(true);
    setError(null);
    const ok = await verifyPinAgainstConfig(value, config);
    setChecking(false);
    if (ok) {
      setDigits('');
      onUnlock();
    } else {
      setError('PIN incorrecto. Intenta de nuevo.');
      setDigits('');
    }
  };

  const handleDigit = (d: string) => {
    if (checking || digits.length >= 6) return;
    const next = digits + d;
    setDigits(next);
    setError(null);
    if (next.length === config.length) {
      void tryVerify(next);
    }
  };

  const handleBackspace = () => {
    setDigits((prev) => prev.slice(0, -1));
    setError(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pantalla de bloqueo de Salda"
      className="fixed inset-0 z-[100] bg-salda-bg flex items-center justify-center p-6"
    >
      <div className="w-full max-w-xs space-y-6 text-center">
        <div className="space-y-2">
          <span className="w-12 h-12 rounded-2xl bg-salda-surface-selected border border-salda-accent/40 text-salda-accent mx-auto flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </span>
          <h1 className="font-display text-xl font-bold text-white">Salda bloqueada</h1>
          <p className="text-xs text-slate-400">
            Ingresa tu PIN de {config.length} dígitos para continuar.
          </p>
        </div>

        <div className="flex items-center justify-center gap-3" aria-hidden="true">
          {Array.from({ length: config.length }).map((_, idx) => (
            <span
              key={idx}
              className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                idx < digits.length
                  ? 'bg-salda-accent border-salda-accent'
                  : 'border-white/25 bg-transparent'
              }`}
            />
          ))}
        </div>

        {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}

        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-14 rounded-2xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] font-display text-xl font-semibold text-white active:scale-95 transition-transform"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void tryVerify(digits)}
            disabled={digits.length < 4 || checking}
            className="h-14 rounded-2xl bg-salda-surface-selected border border-salda-accent/40 text-xs font-bold text-salda-accent disabled:opacity-40"
          >
            OK
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-14 rounded-2xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] font-display text-xl font-semibold text-white active:scale-95 transition-transform"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Borrar dígito"
            className="h-14 rounded-2xl bg-salda-surface hover:bg-salda-surface-hover border border-white/[0.08] text-slate-300 flex items-center justify-center active:scale-95 transition-transform"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};

interface PinSettingsModalProps {
  open: boolean;
  config: PinSecurityConfig;
  onChangeConfig: (next: PinSecurityConfig) => void;
  onLockNow: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const PinSettingsModal: React.FC<PinSettingsModalProps> = ({
  open,
  config,
  onChangeConfig,
  onLockNow,
  onClose,
  onToast,
}) => {
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [autoLock, setAutoLock] = useState<AutoLockTimer>(config.autoLock);
  const [maskOnUnlock, setMaskOnUnlock] = useState(config.maskAmountsOnUnlock);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!config.enabled || newPin) {
      if (!isValidPinFormat(newPin)) {
        setError('El PIN debe tener entre 4 y 6 dígitos numéricos.');
        return;
      }
      if (newPin !== confirmPin) {
        setError('Los PIN no coinciden.');
        return;
      }
      const next = await createPinConfig(newPin, {
        autoLock,
        maskAmountsOnUnlock: maskOnUnlock,
      });
      savePinConfig(next);
      onChangeConfig(next);
      setNewPin('');
      setConfirmPin('');
      onToast('PIN de seguridad guardado en este dispositivo');
      onClose();
      return;
    }

    const updated: PinSecurityConfig = {
      ...config,
      autoLock,
      maskAmountsOnUnlock: maskOnUnlock,
    };
    savePinConfig(updated);
    onChangeConfig(updated);
    onToast('Preferencias de bloqueo actualizadas');
    onClose();
  };

  const handleDisable = () => {
    clearPinConfig();
    onChangeConfig({
      enabled: false,
      pinHash: '',
      salt: '',
      length: 4,
      autoLock: '5m',
      maskAmountsOnUnlock: false,
    });
    onToast('Bloqueo con PIN desactivado');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Configurar seguridad con PIN"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void handleSave(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-salda-surface border border-white/[0.1] p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-salda-accent" />
              Seguridad con PIN
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Se guarda cifrado con SHA-256 solo en este dispositivo (nunca en texto plano).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar seguridad"
            className="p-2 rounded-full text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1 text-xs text-slate-300">
              <span>{config.enabled ? 'Nuevo PIN (opcional)' : 'Crear PIN (4–6 dígitos)'}</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full rounded-xl bg-salda-bg border border-white/[0.1] focus:border-salda-accent px-3 py-2 font-mono text-sm text-white outline-none tracking-widest"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span>Confirmar PIN</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full rounded-xl bg-salda-bg border border-white/[0.1] focus:border-salda-accent px-3 py-2 font-mono text-sm text-white outline-none tracking-widest"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs text-slate-300">
            <span>Auto-bloqueo</span>
            <select
              value={autoLock}
              onChange={(e) => setAutoLock(e.target.value as AutoLockTimer)}
              className="w-full rounded-xl bg-salda-bg border border-white/[0.1] px-3 py-2 text-xs text-white outline-none"
            >
              <option value="on_hide">Al salir o minimizar la app</option>
              <option value="1m">Después de 1 minuto inactivo</option>
              <option value="5m">Después de 5 minutos inactivo</option>
              <option value="never">Solo manualmente</option>
            </select>
          </label>

          <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={maskOnUnlock}
              onChange={(e) => setMaskOnUnlock(e.target.checked)}
              className="rounded border-white/20 bg-salda-bg text-salda-accent focus:ring-salda-accent"
            />
            <span>Iniciar con montos ocultos al desbloquear</span>
          </label>
        </div>

        {error && <p className="text-xs text-rose-400 font-medium">{error}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center gap-2">
            {config.enabled && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onLockNow();
                  }}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-salda-bg border border-white/[0.1] text-xs font-medium text-slate-200 hover:border-salda-accent/40"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Bloquear
                </button>
                <button
                  type="button"
                  onClick={handleDisable}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-rose-400 hover:bg-rose-500/10"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Quitar
                </button>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl text-xs text-slate-300 hover:bg-white/[0.06]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink text-xs font-bold"
            >
              Guardar PIN
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
