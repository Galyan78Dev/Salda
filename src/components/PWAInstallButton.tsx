import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        data-testid="pwa-install-btn"
        aria-label="Instalar aplicación Salda"
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink font-bold transition-colors whitespace-nowrap ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
        } ${fullWidth ? 'w-full' : ''}`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Instalar' : 'Instalar Salda'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          data-testid="pwa-ios-install-btn"
          className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#1E2219] hover:bg-[#2A3023] border border-salda-accent/35 text-salda-accent-hover font-semibold transition-colors whitespace-nowrap ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2.5 text-xs sm:text-sm'
          } ${fullWidth ? 'w-full' : ''}`}
        >
          <Share className="w-3.5 h-3.5 shrink-0" />
          <span>{compact ? 'Instalar' : 'Instalar en iPhone / iPad'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
          >
            <div className="w-full max-w-sm rounded-3xl bg-salda-surface border border-white/[0.1] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <h3 id="ios-install-title" className="text-base font-bold text-white">
                  Instalar Salda en iOS
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar guía de instalación"
                  className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.06]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-xs sm:text-sm text-slate-300 space-y-2.5 leading-relaxed list-decimal list-inside">
                <li>
                  Toca el botón <strong className="text-white">Compartir</strong> en la barra de Safari.
                </li>
                <li>
                  Desplázate hacia abajo y selecciona{' '}
                  <strong className="text-salda-accent-hover">Agregar a inicio</strong>.
                </li>
                <li>
                  Confirma con <strong className="text-white">Agregar</strong> para abrirla como app.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-salda-accent hover:bg-salda-accent-hover text-salda-accent-ink py-2.5 text-xs font-bold transition-colors"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
