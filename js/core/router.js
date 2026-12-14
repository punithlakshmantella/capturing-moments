/**
 * @fileoverview Hash-based SPA router with route metadata and transition hooks.
 */

import { getState, setState } from './store.js';

/**
 * @typedef {Object} RouteConfig
 * @property {string} id
 * @property {string} titleKey
 * @property {string} icon
 * @property {boolean} requiresAuth
 * @property {(ctx: { route: string, params: URLSearchParams, container: HTMLElement }) => Promise<void> | void} render
 */

/** @type {Map<string, RouteConfig>} */
const routes = new Map();
let defaultRoute = 'dashboard';
let activeCleanup = null;

/**
 * Registers a route configuration.
 * @param {RouteConfig} config
 */
export function registerRoute(config) {
  routes.set(config.id, config);
}

/**
 * Sets the fallback route ID.
 * @param {string} routeId
 */
export function setDefaultRoute(routeId) {
  defaultRoute = routeId;
}

/**
 * Parses window.location.hash into { routeId, subPath, params }.
 * @returns {{ routeId: string, subPath: string, params: URLSearchParams }}
 */
export function parseHash() {
  const raw = window.location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean);
  const routeId = segments[0] || defaultRoute;
  const subPath = segments.slice(1).join('/');
  return {
    routeId,
    subPath,
    params: new URLSearchParams(queryPart)
  };
}

/**
 * Navigates programmatically to a hash route.
 * @param {string} routeId
 * @param {string} [subPath='']
 */
export function navigate(routeId, subPath = '') {
  const targetHash = subPath ? `#/${routeId}/${subPath}` : `#/${routeId}`;
  if (window.location.hash === targetHash) {
    renderCurrentRoute();
    return;
  }
  window.location.hash = targetHash;
}

/**
 * Returns the route metadata for a route ID.
 * @param {string} routeId
 * @returns {RouteConfig | undefined}
 */
export function getRouteConfig(routeId) {
  return routes.get(routeId);
}

/**
 * Resolves and renders the active hash route into #view-container.
 */
export async function renderCurrentRoute() {
  const container = document.getElementById('view-container');
  if (!container) return;

  const { routeId, subPath, params } = parseHash();
  let config = routes.get(routeId) || routes.get(defaultRoute);
  if (!config) return;

  if (config.requiresAuth && !getState().currentUser) {
    if (window.location.hash !== '#/auth') {
      window.location.hash = '#/auth';
      return;
    }
    config = routes.get('auth') || config;
  }

  if (typeof activeCleanup === 'function') {
    activeCleanup();
    activeCleanup = null;
  }

  setState({ route: config.id });

  container.classList.remove('anim-page-enter');
  // Force reflow so route switches animate cleanly
  void container.offsetWidth;
  container.classList.add('anim-page-enter');

  const cleanup = await config.render({
    route: config.id,
    subPath,
    params,
    container
  });

  if (typeof cleanup === 'function') {
    activeCleanup = cleanup;
  }
}

/**
 * Starts listening to hashchange events and renders the initial route.
 */
export function startRouter() {
  window.addEventListener('hashchange', () => {
    renderCurrentRoute();
  });

  if (!window.location.hash) {
    window.location.replace(`#/${defaultRoute}`);
  } else {
    renderCurrentRoute();
  }
}
