/**
 * @fileoverview Collapsible desktop/tablet navigation sidebar.
 */

import { el, createIcon } from '../utils/dom.js';
import { t } from '../core/i18n.js';
import { getState, subscribe } from '../core/store.js';
import { navigate } from '../core/router.js';
import { getPreferences, updatePreferences } from '../db/localstorage.js';
import { PRIMARY_NAV_ITEMS, ACCOUNT_NAV_ITEMS } from './nav-config.js';

/**
 * Applies the sidebar collapsed state to #app-shell.
 * @param {boolean} collapsed
 */
export function applySidebarState(collapsed) {
  const shell = document.getElementById('app-shell');
  if (!shell) return;
  shell.classList.toggle('is-collapsed', Boolean(collapsed));
}

/**
 * Renders a single navigation button item.
 * @param {{ id: string, labelKey: string, icon: string }} item
 * @param {string} activeRoute
 * @returns {HTMLAnchorElement}
 */
function buildNavLink(item, activeRoute) {
  const isActive = item.id === activeRoute;
  const label = t(item.labelKey);

  return el(
    'a',
    {
      href: `#/${item.id}`,
      className: `nav-item ${isActive ? 'is-active' : ''}`.trim(),
      title: label,
      'aria-current': isActive ? 'page' : null,
      onClick: (e) => {
        e.preventDefault();
        navigate(item.id);
      }
    },
    el('span', { className: 'nav-icon' }, createIcon(item.icon, 20)),
    el('span', { className: 'nav-label', text: label })
  );
}

/**
 * Renders the sidebar component inside #sidebar.
 */
export function renderSidebar() {
  const container = document.getElementById('sidebar');
  if (!container) return;

  const { route } = getState();
  const collapsed = Boolean(getPreferences().sidebarCollapsed);
  applySidebarState(collapsed);

  const brand = el(
    'a',
    {
      href: '#/dashboard',
      className: 'sidebar-brand',
      onClick: (e) => {
        e.preventDefault();
        navigate('dashboard');
      }
    },
    el('img', {
      src: './assets/brand/logo.svg',
      alt: t('app.name'),
      className: 'sidebar-logo',
      width: 38,
      height: 38
    }),
    el(
      'div',
      { className: 'sidebar-brand-text' },
      el('span', { className: 'sidebar-brand-name', text: t('app.name') }),
      el('span', { className: 'sidebar-brand-tag', text: t('app.tagline') })
    )
  );

  const navList = el(
    'nav',
    { className: 'sidebar-nav', 'aria-label': 'Main sections' },
    ...PRIMARY_NAV_ITEMS.map((item) => buildNavLink(item, route)),
    el('div', { className: 'nav-divider', role: 'separator' }),
    ...ACCOUNT_NAV_ITEMS.map((item) => buildNavLink(item, route))
  );

  const collapseLabel = collapsed ? t('a11y.expandSidebar') : t('a11y.collapseSidebar');
  const collapseBtn = el(
    'button',
    {
      type: 'button',
      className: 'nav-item',
      title: collapseLabel,
      'aria-label': collapseLabel,
      'aria-expanded': String(!collapsed),
      onClick: () => {
        const nextCollapsed = !Boolean(getPreferences().sidebarCollapsed);
        updatePreferences({ sidebarCollapsed: nextCollapsed });
        applySidebarState(nextCollapsed);
        renderSidebar();
      }
    },
    el('span', { className: 'nav-icon' }, createIcon(collapsed ? 'expand' : 'collapse', 20)),
    el('span', { className: 'nav-label', text: collapseLabel })
  );

  const footer = el('div', { className: 'sidebar-footer' }, collapseBtn);

  container.replaceChildren(brand, navList, footer);
}

/**
 * Initializes reactive sidebar subscriptions.
 */
export function initSidebar() {
  renderSidebar();
  subscribe('route', renderSidebar);
  subscribe('preferences', renderSidebar);
}
