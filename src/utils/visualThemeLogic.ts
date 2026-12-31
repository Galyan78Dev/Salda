export type VisualThemeId =
  | 'ice-blue'
  | 'cobalt-trust'
  | 'emerald-salda'
  | 'turquoise-flow'
  | 'amber-gold'
  | 'classic-lime';

export const VISUAL_THEME_STORAGE_KEY = 'salda_visual_theme';

export const DEFAULT_VISUAL_THEME: VisualThemeId = 'ice-blue';

export const VISUAL_THEME_ORDER: VisualThemeId[] = [
  'ice-blue',
  'cobalt-trust',
  'emerald-salda',
  'turquoise-flow',
  'amber-gold',
  'classic-lime',
];

export interface VisualThemeMeta {
  id: VisualThemeId;
  label: string;
  shortLabel: string;
  tagline: string;
  themeColor: string;
  accentHex: string;
  accentHoverHex: string;
  surfaceHex: string;
}

export const VISUAL_THEMES: Record<VisualThemeId, VisualThemeMeta> = {
  'ice-blue': {
    id: 'ice-blue',
    label: 'Azul hielo',
    shortLabel: 'Azul hielo',
    tagline: 'Claridad y orden',
    themeColor: '#090E14',
    accentHex: '#38BDF8',
    accentHoverHex: '#7DD3FC',
    surfaceHex: '#121A24',
  },
  'cobalt-trust': {
    id: 'cobalt-trust',
    label: 'Azul cobalto',
    shortLabel: 'Cobalto',
    tagline: 'Confianza bancaria',
    themeColor: '#080C15',
    accentHex: '#60A5FA',
    accentHoverHex: '#93C5FD',
    surfaceHex: '#111828',
  },
  'emerald-salda': {
    id: 'emerald-salda',
    label: 'Esmeralda',
    shortLabel: 'Esmeralda',
    tagline: 'Alivio y progreso',
    themeColor: '#07100D',
    accentHex: '#34D399',
    accentHoverHex: '#6EE7B7',
    surfaceHex: '#0F1D18',
  },
  'turquoise-flow': {
    id: 'turquoise-flow',
    label: 'Turquesa',
    shortLabel: 'Turquesa',
    tagline: 'Flujo y equilibrio',
    themeColor: '#071011',
    accentHex: '#2DD4BF',
    accentHoverHex: '#5EEAD4',
    surfaceHex: '#0F1D20',
  },
  'amber-gold': {
    id: 'amber-gold',
    label: 'Ámbar dorado',
    shortLabel: 'Ámbar',
    tagline: 'Metas y ahorro',
    themeColor: '#0E0B07',
    accentHex: '#FBBF24',
    accentHoverHex: '#FDE68A',
    surfaceHex: '#1B1610',
  },
  'classic-lime': {
    id: 'classic-lime',
    label: 'Verde lima',
    shortLabel: 'Verde lima',
    tagline: 'Original de Salda',
    themeColor: '#0A0D09',
    accentHex: '#A3E635',
    accentHoverHex: '#BEF264',
    surfaceHex: '#141812',
  },
};

export function normalizeVisualTheme(value: unknown): VisualThemeId {
  if (typeof value !== 'string') return DEFAULT_VISUAL_THEME;
  if (value === 'ice-iso') return 'ice-blue';
  return (VISUAL_THEME_ORDER as string[]).includes(value)
    ? (value as VisualThemeId)
    : DEFAULT_VISUAL_THEME;
}

export function getVisualThemeMeta(theme: VisualThemeId): VisualThemeMeta {
  return VISUAL_THEMES[theme] ?? VISUAL_THEMES[DEFAULT_VISUAL_THEME];
}
