/**
 * @fileoverview MomentCapture SPA bootstrapper.
 * Initializes theme, i18n, IndexedDB, local demo auth session, navigation shell, and routes.
 */

import { initTheme } from './core/theme.js';
import { initI18n } from './core/i18n.js';
import { registerRoute, setDefaultRoute, startRouter } from './core/router.js';
import { initializeDatabase } from './services/system.service.js';
import { restoreSession } from './services/auth.service.js';
import { initSidebar } from './components/sidebar.js';
import { initTopbar } from './components/topbar.js';
import { initBottomNav } from './components/bottom-nav.js';
import { showToast } from './components/toast.js';
import { renderDashboardView } from './views/dashboard.view.js';
import { renderGalleryView } from './views/gallery.view.js';
import { renderTimelineView } from './views/timeline.view.js';
import { renderFavoritesView } from './views/favorites.view.js';
import { renderSearchView } from './views/search.view.js';
import { renderDiaryView } from './views/diary.view.js';
import { renderStatisticsView } from './views/statistics.view.js';
import { renderAuthView } from './views/auth.view.js';
import { renderProfileView } from './views/profile.view.js';
import { renderSettingsView } from './views/settings.view.js';
import './future/index.js';

const ROUTE_DEFINITIONS = [
  { id: 'dashboard', titleKey: 'nav.dashboard', icon: 'dashboard', requiresAuth: true, render: renderDashboardView },
  { id: 'gallery', titleKey: 'nav.gallery', icon: 'gallery', requiresAuth: true, render: renderGalleryView },
  { id: 'timeline', titleKey: 'nav.timeline', icon: 'timeline', requiresAuth: true, render: renderTimelineView },
  { id: 'favorites', titleKey: 'nav.favorites', icon: 'favorites', requiresAuth: true, render: renderFavoritesView },
  { id: 'diary', titleKey: 'nav.diary', icon: 'diary', requiresAuth: true, render: renderDiaryView },
  { id: 'search', titleKey: 'nav.search', icon: 'search', requiresAuth: true, render: renderSearchView },
  { id: 'statistics', titleKey: 'nav.statistics', icon: 'statistics', requiresAuth: true, render: renderStatisticsView },
  { id: 'profile', titleKey: 'nav.profile', icon: 'profile', requiresAuth: true, render: renderProfileView },
  { id: 'settings', titleKey: 'nav.settings', icon: 'settings', requiresAuth: false, render: renderSettingsView },
  { id: 'auth', titleKey: 'nav.auth', icon: 'auth', requiresAuth: false, render: renderAuthView }
];

async function bootstrap() {
  initTheme();
  initI18n();

  try {
    await initializeDatabase();
    await restoreSession();
  } catch (err) {
    showToast({
      type: 'error',
      title: 'Database Error',
      message: err instanceof Error ? err.message : 'Unable to initialize local storage.'
    });
  }

  for (const def of ROUTE_DEFINITIONS) {
    registerRoute(def);
  }

  setDefaultRoute('dashboard');
  initSidebar();
  initTopbar();
  initBottomNav();
  startRouter();

  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Non-fatal if browser restricts Service Worker registration in current context
    });
  }
}

bootstrap();
