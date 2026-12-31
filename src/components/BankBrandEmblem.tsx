import React from 'react';
import type { CardNetwork, FinancialAccount } from '../types/finance';
import {
  getInstitutionById,
  inferCardNetwork,
  inferInstitutionId,
} from '../data/venezuelaInstitutions';

interface BankBrandEmblemProps {
  institutionId?: string;
  cardNetwork?: CardNetwork;
  account?: Pick<FinancialAccount, 'name' | 'kind' | 'currency' | 'institutionId' | 'cardNetwork'>;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  xs: { box: 'w-7 h-7 rounded-lg', svg: 18, badge: 'w-3.5 h-3.5 text-[7px]' },
  sm: { box: 'w-9 h-9 rounded-xl', svg: 22, badge: 'w-4 h-4 text-[8px]' },
  md: { box: 'w-11 h-11 rounded-xl', svg: 26, badge: 'w-4 h-4 text-[8px]' },
  lg: { box: 'w-12 h-12 rounded-2xl', svg: 30, badge: 'w-5 h-5 text-[9px]' },
};

function renderNetworkMiniBadge(network: CardNetwork) {
  if (network === 'mastercard') {
    return (
      <span
        title="Mastercard"
        className="absolute -bottom-1 -right-1 w-5 h-3.5 rounded bg-salda-surface-alt border border-white/15 flex items-center justify-center shadow"
      >
        <svg viewBox="0 0 20 12" className="w-3.5 h-2.5" aria-hidden="true">
          <circle cx="7" cy="6" r="4.5" fill="#EB001B" />
          <circle cx="13" cy="6" r="4.5" fill="#F79E1B" fillOpacity="0.9" />
        </svg>
      </span>
    );
  }
  if (network === 'visa') {
    return (
      <span
        title="Visa"
        className="absolute -bottom-1 -right-1 px-1 h-3.5 rounded bg-[#1A1F71] border border-white/20 flex items-center justify-center shadow"
      >
        <span className="text-[7px] font-black italic tracking-tighter text-white leading-none">
          VISA
        </span>
      </span>
    );
  }
  if (network === 'amex') {
    return (
      <span
        title="American Express"
        className="absolute -bottom-1 -right-1 px-1 h-3.5 rounded bg-[#006FCF] border border-white/20 flex items-center justify-center shadow"
      >
        <span className="text-[6.5px] font-black tracking-tighter text-white leading-none">
          AMEX
        </span>
      </span>
    );
  }
  return null;
}

function renderSymbolSvg(id: string, px: number) {
  switch (id) {
    case 'banesco':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="14" cy="9" r="3.4" fill="#00A859" />
          <circle cx="20.5" cy="14.5" r="3.4" fill="#007A99" />
          <circle cx="13" cy="21" r="3.8" fill="#E31837" />
        </svg>
      );
    case 'bdv':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5 10C10 6 19 6 27 10L23 15C17 12 11 12 7 15L5 10Z" fill="#D61F2C" />
          <path d="M6 17C12 14 20 14 26 17L24 22C18 19 12 19 8 22L6 17Z" fill="#3B82F6" />
          <text x="16" y="29" textAnchor="middle" fill="#F8FAFC" fontSize="6.5" fontWeight="800" fontFamily="sans-serif">
            BDV
          </text>
        </svg>
      );
    case 'mercantil':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M6 23V10L11.5 17.5L16 11L20.5 17.5L26 10V23" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M6 26H26" stroke="#F58220" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'provincial':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="4" y="9" width="24" height="14" rx="3" fill="#004481" />
          <path d="M7 19L10.5 13L14 19" stroke="#2DCCCD" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <text x="20" y="18.5" textAnchor="middle" fill="#FFFFFF" fontSize="6.5" fontWeight="800" fontFamily="sans-serif">
            BBVA
          </text>
        </svg>
      );
    case 'bnc':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M6 17C6 11.477 10.477 7 16 7C21.523 7 26 11.477 26 17H6Z" fill="#0284C7" />
          <path d="M9 17C9 13.134 12.134 10 16 10C19.866 10 23 13.134 23 17H9Z" fill="#0C1E33" />
          <text x="16" y="25" textAnchor="middle" fill="#F97316" fontSize="7.5" fontWeight="900" fontFamily="sans-serif">
            BNC
          </text>
        </svg>
      );
    case 'bancamiga':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="10" fill="#009A44" fillOpacity="0.22" stroke="#009A44" strokeWidth="2.2" />
          <path d="M11 20C11 14 15 10 22 11C21 17 17 21 11 20Z" fill="#8DC63F" />
          <circle cx="19" cy="13" r="1.8" fill="#FFFFFF" />
        </svg>
      );
    case 'bancaribe':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5 14C9 10 14 10 18 14C22 18 25 17 27 14" stroke="#009FE3" strokeWidth="3" strokeLinecap="round" />
          <path d="M5 20C9 16 14 16 18 20C22 24 25 23 27 20" stroke="#38BDF8" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      );
    case 'exterior':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="10" fill="#00529B" />
          <path d="M12 11H21M12 16H19M12 21H21" stroke="#F7941D" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M12 11V21" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );
    case 'banplus':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="6" y="6" width="20" height="20" rx="5" fill="#005596" />
          <path d="M16 10V22M10 16H22" stroke="#E30613" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="16" cy="16" r="2.2" fill="#FFFFFF" />
        </svg>
      );
    case 'tesoro':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <polygon points="16,5 19,12 27,12 21,17 23,25 16,20 9,25 11,17 5,12 13,12" fill="#D4AF37" />
          <circle cx="16" cy="16" r="3" fill="#0B1D33" />
        </svg>
      );
    case 'bfc':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M7 9H25L20 16L25 23H7L12 16L7 9Z" fill="#E4002B" />
          <text x="16" y="18.5" textAnchor="middle" fill="#FFFFFF" fontSize="6.8" fontWeight="900" fontFamily="sans-serif">
            BFC
          </text>
        </svg>
      );
    case 'bancrecer':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M7 22L15 10L20 16L25 9" stroke="#F26522" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 9H25V14" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'sofitasa':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="6" y="6" width="20" height="20" rx="10" fill="#059669" />
          <path d="M19 11.5C14.5 11.5 12.5 13.5 12.5 15C12.5 17 19.5 15.5 19.5 18.5C19.5 20.5 16.5 21.5 12.5 20.5" stroke="#ECFCCB" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'bicentenario':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <circle cx="16" cy="16" r="10" fill="#1E40AF" />
          <path d="M9 17C12 12 20 12 23 17" stroke="#FACC15" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="16" cy="20" r="2.2" fill="#EF4444" />
        </svg>
      );
    case 'mi_banco':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M6 15L16 7L26 15V24C26 24.55 25.55 25 25 25H7C6.45 25 6 24.55 6 24V15Z" fill="#0EA5E9" fillOpacity="0.25" stroke="#38BDF8" strokeWidth="2" />
          <circle cx="16" cy="17" r="3.2" fill="#F97316" />
        </svg>
      );
    case 'todoticket':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="3" y="7" width="26" height="18" rx="4" fill="#16A34A" />
          <path d="M8 12H24M16 12V21" stroke="#FEF08A" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 'ubii':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="4" y="4" width="24" height="24" rx="7" fill="#009FE3" />
          <path d="M11 13V17.5C11 20.2 13.2 22 16 22C18.8 22 21 20.2 21 17.5V13" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="13" cy="10.5" r="1.4" fill="#FFFFFF" />
          <circle cx="19" cy="10.5" r="1.4" fill="#FFFFFF" />
        </svg>
      );
    case 'binance':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <polygon points="16,5 21,10 16,15 11,10" fill="#F3BA2F" />
          <polygon points="16,17 21,22 16,27 11,22" fill="#F3BA2F" />
          <polygon points="8,13 11,16 8,19 5,16" fill="#F3BA2F" />
          <polygon points="24,13 27,16 24,19 21,16" fill="#F3BA2F" />
          <polygon points="16,13 19,16 16,19 13,16" fill="#FDE047" />
        </svg>
      );
    case 'zinli':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="5" y="5" width="22" height="22" rx="6" fill="#7C3AED" />
          <path d="M10 11H22L10 21H22" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'wally':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="5" y="5" width="22" height="22" rx="6" fill="#DB2777" />
          <path d="M9 12L12.5 21L16 14L19.5 21L23 12" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'efectivo_bs':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="4" y="8" width="24" height="16" rx="3.5" fill="#EA580C" />
          <text x="16" y="19" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800" fontFamily="sans-serif">
            Bs
          </text>
        </svg>
      );
    case 'efectivo_usd':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="4" y="8" width="24" height="16" rx="3.5" fill="#65A30D" />
          <circle cx="16" cy="16" r="4.5" fill="#1A2E05" fillOpacity="0.45" />
          <text x="16" y="19.5" textAnchor="middle" fill="#ECFCCB" fontSize="10" fontWeight="800" fontFamily="sans-serif">
            $
          </text>
        </svg>
      );
    case 'visa':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="3" y="7" width="26" height="18" rx="3.5" fill="#1A1F71" />
          <rect x="3" y="7" width="26" height="3" fill="#F7B600" />
          <text x="16" y="19.5" textAnchor="middle" fill="#FFFFFF" fontSize="8.5" fontWeight="900" fontStyle="italic" fontFamily="sans-serif">
            VISA
          </text>
        </svg>
      );
    case 'mastercard':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="3" y="7" width="26" height="18" rx="3.5" fill="#1F2421" stroke="#374151" strokeWidth="1" />
          <circle cx="13" cy="16" r="5.5" fill="#EB001B" />
          <circle cx="19" cy="16" r="5.5" fill="#F79E1B" fillOpacity="0.9" />
        </svg>
      );
    case 'amex':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="3" y="7" width="26" height="18" rx="3.5" fill="#006FCF" />
          <text x="16" y="18.8" textAnchor="middle" fill="#FFFFFF" fontSize="7.2" fontWeight="900" fontFamily="sans-serif">
            AMEX
          </text>
        </svg>
      );
    case 'otra_tarjeta':
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="4" y="8" width="24" height="16" rx="3.5" fill="#E11D48" />
          <rect x="4" y="12" width="24" height="3" fill="#111827" />
          <rect x="7" y="18" width="6" height="3" rx="1" fill="#FDE047" />
        </svg>
      );
    default:
      return (
        <svg width={px} height={px} viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M5 13L16 6L27 13H5Z" fill="#94A3B8" />
          <rect x="8" y="14" width="3" height="9" rx="1" fill="#CBD5E1" />
          <rect x="14.5" y="14" width="3" height="9" rx="1" fill="#CBD5E1" />
          <rect x="21" y="14" width="3" height="9" rx="1" fill="#CBD5E1" />
          <rect x="5" y="24" width="22" height="2.5" rx="1" fill="#94A3B8" />
        </svg>
      );
  }
}

export const BankBrandEmblem: React.FC<BankBrandEmblemProps> = ({
  institutionId,
  cardNetwork,
  account,
  size = 'md',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = React.useState(false);

  const resolvedId = account
    ? inferInstitutionId(account)
    : institutionId || 'otro_banco';
  const resolvedNetwork = account
    ? inferCardNetwork(account)
    : cardNetwork;

  React.useEffect(() => {
    setImgFailed(false);
  }, [resolvedId]);

  const meta = getInstitutionById(resolvedId);
  const dims = SIZE_MAP[size];
  const hasLogoImage = Boolean(meta?.logoUrl) && !imgFailed;
  const isAppIcon = hasLogoImage && meta?.logoFit === 'icon';
  const showOverlayNetwork =
    resolvedNetwork &&
    resolvedNetwork !== 'otra' &&
    resolvedId !== 'visa' &&
    resolvedId !== 'mastercard' &&
    resolvedId !== 'amex';

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 ${
        isAppIcon
          ? 'bg-transparent overflow-hidden'
          : hasLogoImage
            ? 'bg-white border border-white/25 shadow-sm'
            : 'border border-white/[0.08]'
      } ${dims.box} ${className}`}
      style={hasLogoImage ? undefined : { backgroundColor: meta?.surfaceTint || '#1B1E19' }}
      aria-hidden="true"
    >
      {hasLogoImage ? (
        <img
          src={meta!.logoUrl}
          alt={meta!.name}
          loading="lazy"
          draggable={false}
          onError={() => setImgFailed(true)}
          className={
            isAppIcon
              ? 'w-full h-full object-cover rounded-[inherit]'
              : 'w-full h-full object-contain rounded-[inherit] p-[2px]'
          }
        />
      ) : (
        renderSymbolSvg(resolvedId, dims.svg)
      )}
      {showOverlayNetwork && renderNetworkMiniBadge(resolvedNetwork)}
    </span>
  );
};
