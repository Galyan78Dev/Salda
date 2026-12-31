import React from 'react';
import { Check } from 'lucide-react';
import { useVisualTheme } from '../utils/visualTheme';
import { VISUAL_THEME_ORDER, VISUAL_THEMES } from '../utils/visualThemeLogic';

interface VisualThemeSwitcherProps {
  columns?: 2 | 3;
}

export const VisualThemeSwitcher: React.FC<VisualThemeSwitcherProps> = ({ columns = 2 }) => {
  const { theme, setTheme } = useVisualTheme();

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-200">Color de la app</span>
        <span className="text-[11px] text-slate-400">{VISUAL_THEMES[theme].label}</span>
      </div>
      <div
        className={`grid gap-2 ${columns === 3 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}
        role="radiogroup"
        aria-label="Color de la app"
      >
        {VISUAL_THEME_ORDER.map((id) => {
          const item = VISUAL_THEMES[id];
          const active = theme === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`theme-option-${id}`}
              onClick={() => setTheme(id)}
              className={`min-h-[56px] p-2.5 rounded-xl border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-salda-accent ${
                active
                  ? 'bg-salda-surface-selected border-salda-accent text-white'
                  : 'bg-salda-bg border-white/[0.08] text-slate-200 hover:border-white/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-full shrink-0 border border-white/25"
                    style={{
                      background: `linear-gradient(135deg, ${item.accentHoverHex}, ${item.accentHex})`,
                    }}
                  />
                  <span className="text-xs font-semibold truncate">{item.shortLabel}</span>
                </span>
                {active && (
                  <Check
                    className="w-3.5 h-3.5 shrink-0"
                    style={{ color: item.accentHex }}
                    aria-hidden="true"
                  />
                )}
              </div>
              <p className="mt-1 text-[10px] leading-tight text-slate-400 truncate">
                {item.tagline}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
};
