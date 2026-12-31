import React, { useState } from 'react';
import {
  ArrowDownLeft,
  CreditCard,
  Handshake,
  Landmark,
  Layers,
  ShoppingBag,
  Sparkles,
  Store,
  Wallet,
  Zap,
} from 'lucide-react';
import type { CustomAppIcon, DebtProvider, FinancialAccount } from '../types/finance';
import {
  BUILTIN_FINANCING_LOGOS,
  isPanaDebt,
  resolveFinancingAppLogo,
} from '../data/financingAppsCatalog';
import { BankBrandEmblem } from './BankBrandEmblem';

interface ProviderBrandEmblemProps {
  provider: DebtProvider;
  customId?: string;
  customName?: string;
  customColor?: string;
  customIcon?: CustomAppIcon;
  linkedAccount?: FinancialAccount;
  size?: 'sm' | 'md';
}

export const CustomAppIconGlyph: React.FC<{ icon?: CustomAppIcon; className?: string }> = ({
  icon = 'bag',
  className = 'w-4 h-4',
}) => {
  switch (icon) {
    case 'store':
      return <Store className={className} />;
    case 'bolt':
      return <Zap className={className} />;
    case 'wallet':
      return <Wallet className={className} />;
    case 'card':
      return <CreditCard className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'bag':
    default:
      return <ShoppingBag className={className} />;
  }
};

const PlayStoreIconFrame: React.FC<{
  src: string;
  alt: string;
  dim: string;
  fallback: React.ReactNode;
}> = ({ src, alt, dim, fallback }) => {
  const [failed, setFailed] = useState(false);

  if (failed) return <>{fallback}</>;

  return (
    <span
      className={`${dim} rounded-xl overflow-hidden shrink-0 border border-white/15 bg-white shadow-sm flex items-center justify-center`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </span>
  );
};

export const PanaBrandEmblem: React.FC<{ size?: 'sm' | 'md' }> = ({ size = 'md' }) => {
  const dim = size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';
  return (
    <span
      aria-hidden="true"
      className={`${dim} rounded-xl bg-gradient-to-br from-amber-400/25 via-orange-500/20 to-amber-600/25 border border-amber-400/45 flex items-center justify-center shrink-0 text-amber-300 shadow-sm`}
    >
      <Handshake className={size === 'sm' ? 'w-[18px] h-[18px]' : 'w-5 h-5'} />
    </span>
  );
};

export const ProviderBrandEmblem: React.FC<ProviderBrandEmblemProps> = ({
  provider,
  customId,
  customName,
  customColor,
  customIcon,
  linkedAccount,
  size = 'md',
}) => {
  const dim = size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';

  // 1. Friendly "Pana" debt (loan from a friend)
  if (isPanaDebt({ customProviderId: customId, customProviderName: customName })) {
    return <PanaBrandEmblem size={size} />;
  }

  // 2. Real Play Store icon for custom financing apps matched by ID or name
  const resolvedCustomLogo = resolveFinancingAppLogo({ customId, name: customName });
  if (resolvedCustomLogo && (customId || customName)) {
    const bgColor = customColor || '#38BDF8';
    return (
      <PlayStoreIconFrame
        src={resolvedCustomLogo}
        alt={customName || 'App de financiamiento'}
        dim={dim}
        fallback={
          <span
            aria-hidden="true"
            className={`${dim} rounded-xl flex items-center justify-center shrink-0 shadow-sm border border-white/15`}
            style={{ backgroundColor: `${bgColor}24`, borderColor: `${bgColor}66`, color: bgColor }}
          >
            <CustomAppIconGlyph icon={customIcon} className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
          </span>
        }
      />
    );
  }

  // 3. Generic custom app fallback (non-catalog user app)
  if (customName || customColor) {
    const bgColor = customColor || '#38BDF8';
    return (
      <span
        aria-hidden="true"
        className={`${dim} rounded-xl flex items-center justify-center shrink-0 shadow-sm border border-white/15`}
        style={{ backgroundColor: `${bgColor}24`, borderColor: `${bgColor}66`, color: bgColor }}
      >
        <CustomAppIconGlyph icon={customIcon} className={size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'} />
      </span>
    );
  }

  // 4. Built-in Venezuelan financing apps — official Google Play Store icons
  if (provider === 'cashea' || provider === 'krece' || provider === 'ubii') {
    const labels: Record<'cashea' | 'krece' | 'ubii', string> = {
      cashea: 'Cashea',
      krece: 'Krece',
      ubii: 'UBII',
    };
    const fallbackBg: Record<'cashea' | 'krece' | 'ubii', string> = {
      cashea: 'bg-[#FACC15] text-black',
      krece: 'bg-[#22D3EE] text-black',
      ubii: 'bg-[#009FE3] text-white',
    };
    return (
      <PlayStoreIconFrame
        src={BUILTIN_FINANCING_LOGOS[provider]}
        alt={labels[provider]}
        dim={dim}
        fallback={
          <span
            aria-hidden="true"
            className={`${dim} rounded-xl ${fallbackBg[provider]} flex items-center justify-center shrink-0 font-display font-bold text-sm shadow-sm`}
          >
            {labels[provider].charAt(0)}
          </span>
        }
      />
    );
  }

  // 5. Credit Card — linked bank logo when available, otherwise upgraded card emblem
  if (provider === 'tarjeta_credito') {
    if (linkedAccount && linkedAccount.kind === 'tarjeta_credito') {
      return <BankBrandEmblem account={linkedAccount} size={size === 'sm' ? 'xs' : 'sm'} />;
    }
    return (
      <span
        aria-hidden="true"
        className={`${dim} rounded-xl bg-gradient-to-br from-sky-500/30 via-blue-600/25 to-indigo-700/35 border border-sky-400/40 flex items-center justify-center shrink-0 text-sky-200 shadow-sm`}
      >
        <CreditCard className={size === 'sm' ? 'w-[18px] h-[18px]' : 'w-5 h-5'} />
      </span>
    );
  }

  // 6. Bank Loan — upgraded emerald metallic emblem
  if (provider === 'prestamo') {
    return (
      <span
        aria-hidden="true"
        className={`${dim} rounded-xl bg-gradient-to-br from-emerald-500/25 via-teal-600/20 to-emerald-700/30 border border-emerald-400/40 flex items-center justify-center shrink-0 text-emerald-300 shadow-sm`}
      >
        <Landmark className={size === 'sm' ? 'w-[18px] h-[18px]' : 'w-5 h-5'} />
      </span>
    );
  }

  // 7. Other — refined indigo-slate emblem
  return (
    <span
      aria-hidden="true"
      className={`${dim} rounded-xl bg-gradient-to-br from-violet-500/20 via-slate-600/20 to-slate-800/40 border border-violet-300/30 flex items-center justify-center shrink-0 text-violet-200 shadow-sm`}
    >
      <Layers className={size === 'sm' ? 'w-[18px] h-[18px]' : 'w-5 h-5'} />
    </span>
  );
};

export const IncomeBrandEmblem: React.FC<{
  targetAccount?: FinancialAccount;
  size?: 'sm' | 'md';
}> = ({ targetAccount, size = 'md' }) => {
  if (targetAccount) {
    return <BankBrandEmblem account={targetAccount} size={size === 'sm' ? 'xs' : 'sm'} />;
  }
  const dim = size === 'sm' ? 'w-9 h-9' : 'w-11 h-11';
  return (
    <span
      aria-hidden="true"
      className={`${dim} rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 text-emerald-400`}
    >
      <ArrowDownLeft className="w-4 h-4" />
    </span>
  );
};
