/**
 * @fileoverview Shared navigation items for Sidebar, Topbar, and Mobile Bottom Navigation.
 */

export const PRIMARY_NAV_ITEMS = [
  { id: 'dashboard', labelKey: 'nav.dashboard', icon: 'dashboard' },
  { id: 'gallery', labelKey: 'nav.gallery', icon: 'gallery' },
  { id: 'timeline', labelKey: 'nav.timeline', icon: 'timeline' },
  { id: 'favorites', labelKey: 'nav.favorites', icon: 'favorites' },
  { id: 'diary', labelKey: 'nav.diary', icon: 'diary' },
  { id: 'search', labelKey: 'nav.search', icon: 'search' },
  { id: 'statistics', labelKey: 'nav.statistics', icon: 'statistics' }
];

export const ACCOUNT_NAV_ITEMS = [
  { id: 'profile', labelKey: 'nav.profile', icon: 'profile' },
  { id: 'settings', labelKey: 'nav.settings', icon: 'settings' },
  { id: 'auth', labelKey: 'nav.auth', icon: 'auth' }
];

export const ALL_NAV_ITEMS = [...PRIMARY_NAV_ITEMS, ...ACCOUNT_NAV_ITEMS];

export const MOBILE_BAR_IDS = ['dashboard', 'gallery', 'timeline', 'diary'];
