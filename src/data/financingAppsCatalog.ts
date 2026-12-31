import type { PaymentFrequency } from '../types/finance';

export interface FinancingAppCatalogItem {
  id: string;
  name: string;
  shortName: string;
  logo: string;
  color: string;
  keywords: string[];
  defaultInitialPercent: number;
  defaultInstallments: number;
  defaultFrequency: PaymentFrequency;
  defaultApr: number;
  category: 'bnpl' | 'credito' | 'tienda' | 'billetera';
  description: string;
}

export const BUILTIN_FINANCING_LOGOS: Record<'cashea' | 'krece' | 'ubii', string> = {
  cashea: '/assets/financing/cashea.png',
  krece: '/assets/financing/krece.png',
  ubii: '/assets/financing/ubii.png',
};

export const VENEZUELA_FINANCING_APPS: FinancingAppCatalogItem[] = [
  {
    id: 'cashea',
    name: 'Cashea',
    shortName: 'Cashea',
    logo: '/assets/financing/cashea.png',
    color: '#FACC15',
    keywords: ['cashea', 'cachea'],
    defaultInitialPercent: 40,
    defaultInstallments: 3,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    category: 'bnpl',
    description: 'Cuotas cada 14 días sin interés',
  },
  {
    id: 'krece',
    name: 'Krece',
    shortName: 'Krece',
    logo: '/assets/financing/krece.png',
    color: '#22D3EE',
    keywords: ['krece', 'crece'],
    defaultInitialPercent: 35,
    defaultInstallments: 6,
    defaultFrequency: 'quincenal',
    defaultApr: 12,
    category: 'bnpl',
    description: 'Celulares, tecnología y microcréditos',
  },
  {
    id: 'ubii',
    name: 'UBII',
    shortName: 'UBII',
    logo: '/assets/financing/ubii.png',
    color: '#009FE3',
    keywords: ['ubii', 'ub app', 'ubapp', 'ubiipagos'],
    defaultInitialPercent: 0,
    defaultInstallments: 6,
    defaultFrequency: 'quincenal',
    defaultApr: 18,
    category: 'billetera',
    description: 'Línea de crédito y pagos digitales',
  },
  {
    id: 'weppa',
    name: 'Weppa',
    shortName: 'Weppa',
    logo: '/assets/financing/weppa.png',
    color: '#FBBF24',
    keywords: ['weppa', 'wepa'],
    defaultInitialPercent: 30,
    defaultInstallments: 6,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    category: 'bnpl',
    description: 'Smartphones y tecnología a cuotas',
  },
  {
    id: 'chollo',
    name: 'Chollo',
    shortName: 'Chollo',
    logo: '/assets/financing/chollo.png',
    color: '#2563EB',
    keywords: ['chollo', 'cholloapp', 'grupo chollo'],
    defaultInitialPercent: 30,
    defaultInstallments: 6,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    category: 'bnpl',
    description: 'Compra a cuotas quincenales',
  },
  {
    id: 'creditotal',
    name: 'CrediTotal',
    shortName: 'CrediTotal',
    logo: '/assets/financing/creditotal.png',
    color: '#F59E0B',
    keywords: ['creditotal', 'credi total'],
    defaultInitialPercent: 25,
    defaultInstallments: 6,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    category: 'credito',
    description: 'Crédito al consumo en cuotas',
  },
  {
    id: 'crediya',
    name: 'CrediYa',
    shortName: 'CrediYa',
    logo: '/assets/financing/crediya.png',
    color: '#3B82F6',
    keywords: ['crediya', 'credi ya'],
    defaultInitialPercent: 25,
    defaultInstallments: 4,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    category: 'credito',
    description: 'Financiamiento rápido en tiendas',
  },
  {
    id: 'quickoffer',
    name: 'QuickOffer',
    shortName: 'QuickOffer',
    logo: '/assets/financing/quickoffer.png',
    color: '#2B83F6',
    keywords: ['quickoffer', 'quick offer', 'paga despues'],
    defaultInitialPercent: 30,
    defaultInstallments: 4,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    category: 'bnpl',
    description: 'Paga después en tecnología y tiendas',
  },
  {
    id: 'bancaribe_cuotas',
    name: 'Compra a Cuotas Bancaribe',
    shortName: 'Bancaribe',
    logo: '/assets/financing/bancaribe_cuotas.png',
    color: '#1E3A8A',
    keywords: ['bancaribe', 'compra a cuotas', 'cuotas bancaribe'],
    defaultInitialPercent: 0,
    defaultInstallments: 6,
    defaultFrequency: 'mensual',
    defaultApr: 24,
    category: 'credito',
    description: 'Financiamiento bancario a cuotas',
  },
  {
    id: 'quo',
    name: 'Quo / Miquo',
    shortName: 'Quo',
    logo: '/assets/financing/quo.png',
    color: '#38BDF8',
    keywords: ['miquo', 'quo', 'quo vital'],
    defaultInitialPercent: 25,
    defaultInstallments: 4,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    category: 'bnpl',
    description: 'Tecnología, salud y servicios a cuotas',
  },
  {
    id: 'quoota',
    name: 'Quoota',
    shortName: 'Quoota',
    logo: '/assets/financing/quoota.png',
    color: '#4ADE80',
    keywords: ['quoota', 'cuota', 'quota'],
    defaultInitialPercent: 30,
    defaultInstallments: 4,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    category: 'bnpl',
    description: 'Pagos fraccionados en comercios',
  },
  {
    id: 'fiaito',
    name: 'Fiaito',
    shortName: 'Fiaito',
    logo: '/assets/financing/fiaito.png',
    color: '#FB923C',
    keywords: ['fiaito', 'fiado'],
    defaultInitialPercent: 20,
    defaultInstallments: 4,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    category: 'bnpl',
    description: 'Compras fiadas en cuotas cortas',
  },
  {
    id: 'confiao',
    name: 'Confiao',
    shortName: 'Confiao',
    logo: '/assets/financing/confiao.png',
    color: '#6366F1',
    keywords: ['confiao', 'ipasfinancia'],
    defaultInitialPercent: 0,
    defaultInstallments: 6,
    defaultFrequency: 'mensual',
    defaultApr: 12,
    category: 'credito',
    description: 'Microcréditos y financiamiento personal',
  },
  {
    id: 'avila_pay',
    name: 'Ávila Pay',
    shortName: 'Ávila Pay',
    logo: '/assets/financing/avila_pay.png',
    color: '#0EA5E9',
    keywords: ['avila pay', 'avilapay', 'ávila pay', 'credix'],
    defaultInitialPercent: 0,
    defaultInstallments: 6,
    defaultFrequency: 'mensual',
    defaultApr: 18,
    category: 'billetera',
    description: 'Billetera con línea de créditos personales',
  },
  {
    id: 'damasco',
    name: 'Damasco',
    shortName: 'Damasco',
    logo: '/assets/financing/damasco.png',
    color: '#E11D48',
    keywords: ['damasco'],
    defaultInitialPercent: 30,
    defaultInstallments: 6,
    defaultFrequency: 'quincenal',
    defaultApr: 0,
    category: 'tienda',
    description: 'Electrodomésticos y hogar en cuotas',
  },
];

function normalizeSearchText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function findFinancingAppByName(rawName: string): FinancingAppCatalogItem | null {
  const normalized = normalizeSearchText(rawName);
  if (!normalized || normalized.length < 2) return null;

  // 1. Exact id / name match
  for (const app of VENEZUELA_FINANCING_APPS) {
    if (
      normalizeSearchText(app.id) === normalized ||
      normalizeSearchText(app.name) === normalized ||
      normalizeSearchText(app.shortName) === normalized
    ) {
      return app;
    }
  }

  // 2. Exact keyword match
  for (const app of VENEZUELA_FINANCING_APPS) {
    if (app.keywords.some((kw) => normalizeSearchText(kw) === normalized)) {
      return app;
    }
  }

  // 3. Substring / prefix match (longest keyword wins to avoid 'quo' shadowing 'quoota')
  let best: { app: FinancingAppCatalogItem; len: number } | null = null;
  for (const app of VENEZUELA_FINANCING_APPS) {
    const candidates = [app.name, app.shortName, ...app.keywords];
    for (const c of candidates) {
      const nc = normalizeSearchText(c);
      if (nc.length < 3) continue;
      if (normalized.includes(nc) || (normalized.length >= 3 && nc.startsWith(normalized))) {
        const score = normalized.includes(nc) ? nc.length + 10 : normalized.length;
        if (!best || score > best.len) {
          best = { app, len: score };
        }
      }
    }
  }

  return best?.app ?? null;
}

export function getFinancingAppByCatalogId(catalogId: string): FinancingAppCatalogItem | null {
  if (!catalogId) return null;
  return VENEZUELA_FINANCING_APPS.find((app) => app.id === catalogId) ?? null;
}

export function encodeCustomAppId(catalogId?: string | null): string {
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  if (catalogId && /^[a-z0-9_]+$/.test(catalogId)) {
    return `ve-${catalogId}-${suffix}`.slice(0, 64);
  }
  return `app-${suffix}`.slice(0, 64);
}

export function extractCatalogIdFromAppId(customId?: string | null): string | null {
  if (!customId || !customId.startsWith('ve-')) return null;
  const parts = customId.split('-');
  if (parts.length < 3) return null;
  const candidate = parts[1];
  return VENEZUELA_FINANCING_APPS.some((a) => a.id === candidate) ? candidate : null;
}

export function resolveFinancingAppLogo(input: {
  customId?: string | null;
  name?: string | null;
}): string | null {
  const fromId = extractCatalogIdFromAppId(input.customId);
  if (fromId) {
    const found = getFinancingAppByCatalogId(fromId);
    if (found) return found.logo;
  }
  if (input.name) {
    const matched = findFinancingAppByName(input.name);
    if (matched) return matched.logo;
  }
  return null;
}

export function isPanaDebt(input: {
  customProviderId?: string | null;
  customProviderName?: string | null;
}): boolean {
  if (input.customProviderId === 'pana') return true;
  if (input.customProviderName && normalizeSearchText(input.customProviderName) === 'pana') {
    return true;
  }
  return false;
}
