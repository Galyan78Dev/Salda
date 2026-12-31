import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  DEFAULT_VISUAL_THEME,
  getVisualThemeMeta,
  normalizeVisualTheme,
  VISUAL_THEME_STORAGE_KEY,
  type VisualThemeId,
  type VisualThemeMeta,
} from './visualThemeLogic';

interface VisualThemeContextValue {
  theme: VisualThemeId;
  meta: VisualThemeMeta;
  setTheme: (next: VisualThemeId) => void;
}

const VisualThemeContext = createContext<VisualThemeContextValue>({
  theme: DEFAULT_VISUAL_THEME,
  meta: getVisualThemeMeta(DEFAULT_VISUAL_THEME),
  setTheme: () => {},
});

function readStoredTheme(): VisualThemeId {
  if (typeof window === 'undefined') return DEFAULT_VISUAL_THEME;
  try {
    return normalizeVisualTheme(window.localStorage.getItem(VISUAL_THEME_STORAGE_KEY));
  } catch {
    return DEFAULT_VISUAL_THEME;
  }
}

export function applyVisualThemeToDocument(theme: VisualThemeId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.theme = theme;
  const metaTag = document.querySelector('meta[name="theme-color"]');
  if (metaTag) {
    metaTag.setAttribute('content', getVisualThemeMeta(theme).themeColor);
  }
}

export const VisualThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<VisualThemeId>(readStoredTheme);

  useEffect(() => {
    applyVisualThemeToDocument(theme);
    try {
      window.localStorage.setItem(VISUAL_THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors in restricted environments
    }
  }, [theme]);

  const setTheme = useCallback((next: VisualThemeId) => {
    setThemeState(normalizeVisualTheme(next));
  }, []);

  const value: VisualThemeContextValue = {
    theme,
    meta: getVisualThemeMeta(theme),
    setTheme,
  };

  return <VisualThemeContext.Provider value={value}>{children}</VisualThemeContext.Provider>;
};

export function useVisualTheme(): VisualThemeContextValue {
  return useContext(VisualThemeContext);
}
