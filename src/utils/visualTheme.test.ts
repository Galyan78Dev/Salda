import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VISUAL_THEME,
  getVisualThemeMeta,
  normalizeVisualTheme,
  VISUAL_THEME_ORDER,
  VISUAL_THEMES,
} from './visualThemeLogic';

test('normalizeVisualTheme preserves all 6 palettes, migrates ice-iso, and defaults unknown values', () => {
  assert.equal(DEFAULT_VISUAL_THEME, 'ice-blue');
  assert.equal(VISUAL_THEME_ORDER.length, 6);
  for (const id of VISUAL_THEME_ORDER) {
    assert.equal(normalizeVisualTheme(id), id);
  }
  assert.equal(normalizeVisualTheme('ice-iso'), 'ice-blue');
  assert.equal(normalizeVisualTheme('unexpected'), 'ice-blue');
  assert.equal(normalizeVisualTheme(null), 'ice-blue');
});

test('every theme palette defines unique accent colors, dark themeColor, and tagline', () => {
  const accents = new Set<string>();
  for (const id of VISUAL_THEME_ORDER) {
    const meta = getVisualThemeMeta(id);
    assert.equal(meta, VISUAL_THEMES[id]);
    assert.match(meta.accentHex, /^#[0-9A-F]{6}$/i);
    assert.match(meta.accentHoverHex, /^#[0-9A-F]{6}$/i);
    assert.match(meta.themeColor, /^#[0-9A-F]{6}$/i);
    assert.ok(meta.tagline.length > 0);
    accents.add(meta.accentHex.toLowerCase());
  }
  assert.equal(accents.size, VISUAL_THEME_ORDER.length);
});
