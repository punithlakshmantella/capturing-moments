/**
 * @fileoverview Phase 1 view renderer for the application shell, database diagnostics,
 * and route empty states until feature views are introduced in Phases 2-5.
 */

import { el, createIcon } from '../utils/dom.js';
import { formatBytes } from '../utils/date.js';
import { t, toggleLanguage } from '../core/i18n.js';
import { cycleTheme } from '../core/theme.js';
import { getState, subscribe } from '../core/store.js';
import { getPreferences } from '../db/localstorage.js';
import { getRecordCounts, getStorageDiagnostics } from '../services/system.service.js';
import { showToast } from '../components/toast.js';

const EMPTY_VIEW_COPY = {
  gallery: { icon: 'gallery', titleKey: 'view.emptyMemoriesTitle', descKey: 'view.emptyMemoriesDesc' },
  timeline: { icon: 'timeline', titleKey: 'view.emptyTimelineTitle', descKey: 'view.emptyTimelineDesc' },
  favorites: { icon: 'favorites', titleKey: 'view.emptyFavoritesTitle', descKey: 'view.emptyFavoritesDesc' },
  diary: { icon: 'diary', titleKey: 'view.emptyDiaryTitle', descKey: 'view.emptyDiaryDesc' },
  search: { icon: 'search', titleKey: 'view.emptySearchTitle', descKey: 'view.emptySearchDesc' },
  statistics: { icon: 'statistics', titleKey: 'view.emptyStatsTitle', descKey: 'view.emptyStatsDesc' },
  profile: { icon: 'profile', titleKey: 'view.emptyProfileTitle', descKey: 'view.emptyProfileDesc' },
  settings: { icon: 'settings', titleKey: 'view.emptySettingsTitle', descKey: 'view.emptySettingsDesc' },
  auth: { icon: 'auth', titleKey: 'view.emptyAuthTitle', descKey: 'view.emptyAuthDesc' }
};

/**
 * Renders the Phase 1 Dashboard diagnostics and live shell controls.
 * @param {HTMLElement} container
 */
async function renderShellDashboard(container) {
  const [counts, storage] = await Promise.all([
    getRecordCounts(),
    getStorageDiagnostics()
  ]);

  const prefs = getPreferences();
  const { route } = getState();

  const hero = el(
    'section',
    { className: 'hero-banner' },
    el(
      'div',
      { className: 'hero-banner-content' },
      el(
        'div',
        null,
        el('span', { className: 'badge badge-success', text: t('shell.dbConnected') }),
        el('h2', { className: 'hero-title', text: t('shell.welcomeTitle') }),
        el('p', { className: 'hero-subtitle', text: t('shell.welcomeSubtitle') })
      )
    )
  );

  const countCards = [
    { label: t('shell.memoriesCount'), value: counts.memories },
    { label: t('shell.favoritesCount'), value: counts.favorites },
    { label: t('shell.diaryCount'), value: counts.diary },
    { label: t('shell.usersCount'), value: counts.users }
  ].map((stat) =>
    el(
      'article',
      { className: 'glass-card stat-card' },
      el('span', { className: 'stat-label', text: stat.label }),
      el('span', { className: 'stat-value', text: String(stat.value) })
    )
  );

  const statsGrid = el('section', { className: 'stats-grid', 'aria-label': t('shell.dbStatus') }, ...countCards);

  const storagePercent = storage.supported ? storage.percent : 0;
  const storageDetail = storage.supported
    ? `${formatBytes(storage.usage)} / ${formatBytes(storage.quota)} (${storage.percent}%)`
    : t('shell.storageUnknown');

  const dbCard = el(
    'section',
    { className: 'glass-card view-stack' },
    el(
      'div',
      { className: 'kv-row' },
      el('strong', { text: t('shell.dbStatus') }),
      el('span', { className: 'badge badge-neutral', text: t('common.ready') })
    ),
    el(
      'div',
      { className: 'field-group' },
      el('span', { className: 'field-label', text: t('shell.storageQuota') }),
      el(
        'div',
        { className: 'meter-track', role: 'progressbar', 'aria-valuenow': String(storagePercent), 'aria-valuemin': '0', 'aria-valuemax': '100' },
        el('div', { className: 'meter-fill', style: { width: `${Math.max(storagePercent, 2)}%` } })
      ),
      el('span', { className: 'stat-note', text: storageDetail })
    )
  );

  const appearanceCard = el(
    'section',
    { className: 'glass-card view-stack' },
    el('strong', { text: t('shell.appearanceTitle') }),
    el(
      'div',
      { className: 'kv-list' },
      el('div', { className: 'kv-row' }, el('span', { className: 'kv-key', text: t('shell.currentTheme') }), el('span', { className: 'kv-val', text: t(`theme.${prefs.theme}`) })),
      el('div', { className: 'kv-row' }, el('span', { className: 'kv-key', text: t('shell.currentLanguage') }), el('span', { className: 'kv-val', text: t('lang.currentName') })),
      el('div', { className: 'kv-row' }, el('span', { className: 'kv-key', text: t('shell.currentGrid') }), el('span', { className: 'kv-val', text: prefs.gridSize })),
      el('div', { className: 'kv-row' }, el('span', { className: 'kv-key', text: t('shell.activeRoute') }), el('span', { className: 'kv-val', text: `#/${route}` }))
    ),
    el(
      'div',
      { className: 'topbar-actions' },
      el('button', {
        type: 'button',
        className: 'btn btn-primary',
        text: t('shell.switchThemeBtn'),
        onClick: () => {
          const next = cycleTheme();
          showToast({ type: 'info', title: t('toast.themeChanged', { theme: t(`theme.${next}`) }), duration: 2400 });
        }
      }),
      el('button', {
        type: 'button',
        className: 'btn btn-secondary',
        text: t('shell.switchLangBtn'),
        onClick: () => {
          toggleLanguage();
          showToast({ type: 'info', title: t('toast.langChanged', { language: t('lang.currentName') }), duration: 2400 });
        }
      })
    )
  );

  const twoCol = el('div', { className: 'two-col-grid' }, dbCard, appearanceCard);

  container.replaceChildren(el('div', { className: 'view-stack' }, hero, statsGrid, twoCol));
}

/**
 * Renders a Phase 1 shell route and subscribes to preference changes for live updates.
 * @param {{ route: string, container: HTMLElement }} ctx
 * @returns {() => void} Cleanup callback
 */
export async function renderShellRoute({ route, container }) {
  const render = async () => {
    if (route === 'dashboard') {
      await renderShellDashboard(container);
      return;
    }

    const meta = EMPTY_VIEW_COPY[route] || EMPTY_VIEW_COPY.gallery;
    const card = el(
      'section',
      { className: 'glass-card empty-state' },
      el('div', { className: 'empty-state-icon' }, createIcon(meta.icon, 26)),
      el('h2', { className: 'empty-state-title', text: t(meta.titleKey) }),
      el('p', { className: 'empty-state-desc', text: t(meta.descKey) })
    );
    container.replaceChildren(card);
  };

  await render();
  const unsubPrefs = subscribe('preferences', () => render());
  const unsubMem = subscribe('memories:changed', () => render());
  return () => {
    unsubPrefs();
    unsubMem();
  };
}
