/**
 * @fileoverview Sticky glassmorphic topbar with route title, theme switcher, and language toggle.
 */

import { el, createIcon } from '../utils/dom.js';
import { t, toggleLanguage } from '../core/i18n.js';
import { cycleTheme } from '../core/theme.js';
import { getState, subscribe } from '../core/store.js';
import { getPreferences } from '../db/localstorage.js';
import { ALL_NAV_ITEMS } from './nav-config.js';
import { showToast } from './toast.js';
import { openMemoryModal } from './memory-modal.js';

function getThemeIconName(theme) {
  if (theme === 'light') return 'sun';
  if (theme === 'high-contrast') return 'contrast';
  return 'moon';
}

/**
 * Renders the topbar inside #topbar.
 */
export function renderTopbar() {
  const container = document.getElementById('topbar');
  if (!container) return;

  const { route, currentUser } = getState();
  const prefs = getPreferences();
  const navMeta = ALL_NAV_ITEMS.find((item) => item.id === route) || ALL_NAV_ITEMS[0];

  const left = el(
    'div',
    { className: 'topbar-left' },
    el(
      'div',
      { className: 'topbar-brand-mobile' },
      el('img', {
        src: './assets/brand/logo.svg',
        alt: t('app.name'),
        width: 30,
        height: 30
      })
    ),
    el(
      'div',
      { className: 'topbar-title-group' },
      el('h1', { className: 'topbar-title', text: t(navMeta.labelKey) }),
      el('p', { className: 'topbar-subtitle', text: `${t('app.name')} · ${t('common.offlineFirst')}` })
    )
  );

  const themeLabel = t(`theme.${prefs.theme}`);
  const themeBtn = el(
    'button',
    {
      type: 'button',
      id: 'topbar-theme-btn',
      className: 'btn btn-secondary',
      title: t('theme.cycleTitle'),
      'aria-label': `${t('theme.cycleTitle')}: ${themeLabel}`,
      onClick: () => {
        const nextTheme = cycleTheme();
        showToast({
          type: 'info',
          title: t('toast.themeChanged', { theme: t(`theme.${nextTheme}`) }),
          duration: 2400
        });
      }
    },
    createIcon(getThemeIconName(prefs.theme), 18),
    el('span', { className: 'btn-text-hide-xs', text: themeLabel })
  );

  const langBtn = el(
    'button',
    {
      type: 'button',
      id: 'topbar-lang-btn',
      className: 'btn btn-secondary',
      'aria-label': t('shell.switchLangBtn'),
      onClick: () => {
        toggleLanguage();
        showToast({
          type: 'info',
          title: t('toast.langChanged', { language: t('lang.currentName') }),
          duration: 2400
        });
      }
    },
    createIcon('globe', 18),
    el('span', { text: t('lang.toggleLabel') })
  );

  const addBtn = currentUser
    ? el(
        'button',
        {
          type: 'button',
          id: 'topbar-add-memory-btn',
          className: 'btn btn-primary',
          onClick: () => openMemoryModal()
        },
        createIcon('plus', 18),
        el('span', { className: 'btn-text-hide-xs', text: t('memory.addBtn') })
      )
    : null;

  const actions = el('div', { className: 'topbar-actions' }, addBtn, langBtn, themeBtn);

  container.replaceChildren(left, actions);
}

/**
 * Initializes reactive topbar subscriptions.
 */
export function initTopbar() {
  renderTopbar();
  subscribe('route', renderTopbar);
  subscribe('preferences', renderTopbar);
  subscribe('auth:changed', renderTopbar);
}
