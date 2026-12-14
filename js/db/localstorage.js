/**
 * @fileoverview LocalStorage wrapper for lightweight preferences and session pointer.
 */

const PREFS_KEY = 'mc_preferences';
const SESSION_KEY = 'mc_session';

export const DEFAULT_PREFERENCES = Object.freeze({
  theme: 'dark',
  accent: '#6C63FF',
  gridSize: 'comfortable',
  language: 'en',
  sidebarCollapsed: false,
  autoBackupReminderDays: 7,
  lastBackupAt: null
});

/**
 * Safely reads and parses a JSON key from LocalStorage.
 * @template T
 * @param {string} key
 * @param {T} fallback
 * @returns {T}
 */
function safeRead(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Safely writes a JSON value to LocalStorage.
 * @param {string} key
 * @param {unknown} value
 * @returns {boolean}
 */
function safeWrite(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns user preferences merged with defaults.
 * @returns {typeof DEFAULT_PREFERENCES}
 */
export function getPreferences() {
  const stored = safeRead(PREFS_KEY, {});
  return { ...DEFAULT_PREFERENCES, ...stored };
}

/**
 * Updates one or more preference fields.
 * @param {Partial<typeof DEFAULT_PREFERENCES>} patch
 * @returns {typeof DEFAULT_PREFERENCES}
 */
export function updatePreferences(patch) {
  const next = { ...getPreferences(), ...patch };
  safeWrite(PREFS_KEY, next);
  return next;
}

/**
 * Resets preferences back to defaults.
 * @returns {typeof DEFAULT_PREFERENCES}
 */
export function resetPreferences() {
  safeWrite(PREFS_KEY, { ...DEFAULT_PREFERENCES });
  return { ...DEFAULT_PREFERENCES };
}

/**
 * Reads the current local demo session.
 * @returns {{ userId: string, loggedInAt: string } | null}
 */
export function getSession() {
  const session = safeRead(SESSION_KEY, null);
  if (!session || typeof session.userId !== 'string') return null;
  return session;
}

/**
 * Persists the active local demo session.
 * @param {string} userId
 */
export function setSession(userId) {
  safeWrite(SESSION_KEY, {
    userId,
    loggedInAt: new Date().toISOString()
  });
}

/**
 * Clears the active local demo session.
 */
export function clearSession() {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage removal failure
  }
}
