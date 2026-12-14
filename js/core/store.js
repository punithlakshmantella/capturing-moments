/**
 * @fileoverview Lightweight reactive application store and event pub/sub bus.
 */

import { getPreferences, getSession } from '../db/localstorage.js';

const initialPrefs = getPreferences();
const initialSession = getSession();

const state = {
  route: 'dashboard',
  preferences: initialPrefs,
  session: initialSession,
  currentUser: null,
  dbReady: false,
  dbCounts: {
    memories: 0,
    favorites: 0,
    diary: 0,
    users: 0
  }
};

/** @type {Map<string, Set<(payload: any) => void>>} */
const listeners = new Map();

/**
 * Reads a shallow copy of the current application state.
 * @returns {typeof state}
 */
export function getState() {
  return { ...state };
}

/**
 * Updates state keys and notifies subscribers for changed keys and 'state'.
 * @param {Partial<typeof state>} patch
 */
export function setState(patch) {
  Object.assign(state, patch);
  for (const key of Object.keys(patch)) {
    emit(key, state[key]);
  }
  emit('state', getState());
}

/**
 * Subscribes to a state key or custom event name.
 * @param {string} eventName
 * @param {(payload: any) => void} handler
 * @returns {() => void} Unsubscribe callback
 */
export function subscribe(eventName, handler) {
  if (!listeners.has(eventName)) {
    listeners.set(eventName, new Set());
  }
  listeners.get(eventName).add(handler);
  return () => listeners.get(eventName)?.delete(handler);
}

/**
 * Emits an event to all registered listeners.
 * @param {string} eventName
 * @param {unknown} [payload]
 */
export function emit(eventName, payload) {
  const subs = listeners.get(eventName);
  if (!subs) return;
  for (const handler of subs) {
    handler(payload);
  }
}
