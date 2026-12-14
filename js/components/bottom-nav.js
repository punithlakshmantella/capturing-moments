/**
 * @fileoverview Mobile bottom navigation bar with a "More" sheet for secondary routes.
 */

import { el, createIcon } from '../utils/dom.js';
import { t } from '../core/i18n.js';
import { getState, subscribe } from '../core/store.js';
import { navigate } from '../core/router.js';
import { ALL_NAV_ITEMS, MOBILE_BAR_IDS } from './nav-config.js';
import { openModal, closeModal } from './modal.js';

/**
 * Opens an accessible modal sheet listing secondary routes on mobile.
 * @param {string} activeRoute
 */
function openMoreMenu(activeRoute) {
  const secondaryItems = ALL_NAV_ITEMS.filter((item) => !MOBILE_BAR_IDS.includes(item.id));

  const grid = el(
    'div',
    { className: 'mobile-menu-grid' },
    ...secondaryItems.map((item) =>
      el(
        'button',
        {
          type: 'button',
          className: `mobile-menu-tile ${item.id === activeRoute ? 'is-active' : ''}`.trim(),
          onClick: () => {
            closeModal();
            navigate(item.id);
          }
        },
        createIcon(item.icon, 20),
        el('span', { text: t(item.labelKey) })
      )
    )
  );

  openModal({
    title: t('a11y.moreNav'),
    content: grid
  });
}

/**
 * Renders the mobile bottom navigation inside #bottom-nav.
 */
export function renderBottomNav() {
  const container = document.getElementById('bottom-nav');
  if (!container) return;

  const { route } = getState();
  const primaryItems = ALL_NAV_ITEMS.filter((item) => MOBILE_BAR_IDS.includes(item.id));
  const isMoreActive = !MOBILE_BAR_IDS.includes(route);

  const buttons = primaryItems.map((item) => {
    const isActive = item.id === route;
    return el(
      'button',
      {
        type: 'button',
        className: `bottom-nav-btn ${isActive ? 'is-active' : ''}`.trim(),
        'aria-current': isActive ? 'page' : null,
        onClick: () => navigate(item.id)
      },
      createIcon(item.icon, 20),
      el('span', { text: t(item.labelKey) })
    );
  });

  const moreBtn = el(
    'button',
    {
      type: 'button',
      className: `bottom-nav-btn ${isMoreActive ? 'is-active' : ''}`.trim(),
      'aria-label': t('a11y.moreNav'),
      onClick: () => openMoreMenu(route)
    },
    createIcon('more', 20),
    el('span', { text: t('nav.more') })
  );

  container.replaceChildren(...buttons, moreBtn);
}

/**
 * Initializes reactive mobile bottom navigation subscriptions.
 */
export function initBottomNav() {
  renderBottomNav();
  subscribe('route', renderBottomNav);
  subscribe('preferences', renderBottomNav);
}
