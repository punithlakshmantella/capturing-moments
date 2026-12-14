/**
 * @fileoverview Theme, accent color, and grid density manager.
 * Supports Dark (default), Light, and High-Contrast accessible themes.
 */

import { getPreferences, updatePreferences } from '../db/localstorage.js';
import { setState } from './store.js';

export const THEMES = ['dark', 'light', 'high-contrast'];
export const ACCENTS = ['#6C63FF', '#8B5CF6', '#3B82F6', '#EC4899', '#10B981'];
export const GRID_SIZES = ['compact', 'comfortable', 'large'];

const THEME_META_COLORS = {
  dark: '#090B12',
  light: '#F5F6FB',
  'high-contrast': '#000000'
};

/**
 * Applies theme, accent, and grid size attributes to the document root.
 * @param {{ theme?: string, accent?: string, gridSize?: string }} prefs
 */
export function applyAppearance(prefs) {
  const root = document.documentElement;
  const theme = THEMES.includes(prefs.theme) ? prefs.theme : 'dark';
  const accent = ACCENTS.includes(prefs.accent) ? prefs.accent : '#6C63FF';
  const gridSize = GRID_SIZES.includes(prefs.gridSize) ? prefs.gridSize : 'comfortable';

  root.setAttribute('data-theme', theme);
  root.setAttribute('data-accent', accent);
  root.setAttribute('data-grid', gridSize);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_META_COLORS[theme] || '#090B12');
  }
}

/**
 * Initializes appearance from persisted preferences.
 */
export function initTheme() {
  const prefs = getPreferences();
  applyAppearance(prefs);
}

/**
 * Sets and persists a specific theme.
 * @param {'dark'|'light'|'high-contrast'} theme
 */
export function setTheme(theme) {
  const safeTheme = THEMES.includes(theme) ? theme : 'dark';
  const next = updatePreferences({ theme: safeTheme });
  applyAppearance(next);
  setState({ preferences: next });
}

/**
 * Cycles through Dark -> Light -> High-Contrast themes.
 * @returns {string} Newly selected theme
 */
export function cycleTheme() {
  const current = getPreferences().theme;
  const idx = THEMES.indexOf(current);
  const nextTheme = THEMES[(idx + 1) % THEMES.length];
  setTheme(nextTheme);
  return nextTheme;
}

/**
 * Sets and persists an accent color.
 * @param {string} accent
 */
export function setAccent(accent) {
  const safeAccent = ACCENTS.includes(accent) ? accent : '#6C63FF';
  const next = updatePreferences({ accent: safeAccent });
  applyAppearance(next);
  setState({ preferences: next });
}

/**
 * Sets and persists the gallery grid density.
 * @param {'compact'|'comfortable'|'large'} gridSize
 */
export function setGridSize(gridSize) {
  const safeGrid = GRID_SIZES.includes(gridSize) ? gridSize : 'comfortable';
  const next = updatePreferences({ gridSize: safeGrid });
  applyAppearance(next);
  setState({ preferences: next });
}
