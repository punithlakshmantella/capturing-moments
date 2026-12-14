/**
 * @fileoverview Date, time, and byte-formatting helpers.
 */

/**
 * Returns today's date in YYYY-MM-DD local format.
 * @returns {string}
 */
export function todayISODate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns current local time in HH:mm format.
 * @returns {string}
 */
export function currentTimeHHmm() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/**
 * Formats an ISO date string into a localized human-readable date.
 * @param {string} isoDate
 * @param {string} [lang='en']
 * @returns {string}
 */
export function formatDate(isoDate, lang = 'en') {
  if (!isoDate) return '';
  const parsed = new Date(`${isoDate.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  const locale = lang === 'hi' ? 'hi-IN' : 'en-US';
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  }).format(parsed);
}

/**
 * Formats a YYYY-MM string into a localized Month + Year label.
 * @param {string} yearMonth
 * @param {string} [lang='en']
 * @returns {string}
 */
export function formatMonthYear(yearMonth, lang = 'en') {
  if (!yearMonth) return '';
  const parsed = new Date(`${yearMonth}-15T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return yearMonth;
  const locale = lang === 'hi' ? 'hi-IN' : 'en-US';
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'long'
  }).format(parsed);
}

/**
 * Formats bytes into KB, MB, or GB.
 * @param {number} bytes
 * @returns {string}
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / (1024 ** idx);
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}
