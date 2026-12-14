/**
 * @fileoverview Settings service: backup reminders, clear data, and full app reset.
 */

import { STORES, dbClearStore } from '../db/indexeddb.js';
import {
  getPreferences,
  updatePreferences,
  resetPreferences,
  clearSession
} from '../db/localstorage.js';
import { setState, emit } from '../core/store.js';
import { applyAppearance } from '../core/theme.js';
import { setLanguage } from '../core/i18n.js';
import { revokeAllMediaUrls } from './media.service.js';
import { getRecordCounts } from './system.service.js';

/**
 * Updates auto-backup reminder interval (days: 0 = off, 7, 14, 30).
 * @param {number} days
 */
export function setBackupReminderDays(days) {
  const safeDays = [0, 7, 14, 30].includes(Number(days)) ? Number(days) : 7;
  const next = updatePreferences({ autoBackupReminderDays: safeDays });
  setState({ preferences: next });
  return next;
}

/**
 * Checks whether an auto-backup reminder is due based on lastBackupAt.
 * @param {number} totalRecords
 */
export function getBackupReminderStatus(totalRecords = 0) {
  const prefs = getPreferences();
  const intervalDays = Number(prefs.autoBackupReminderDays || 0);
  if (intervalDays <= 0 || totalRecords === 0) {
    return { due: false, intervalDays, lastBackupAt: prefs.lastBackupAt };
  }
  if (!prefs.lastBackupAt) {
    return { due: true, intervalDays, lastBackupAt: null };
  }
  const elapsedDays = (Date.now() - new Date(prefs.lastBackupAt).getTime()) / (1000 * 60 * 60 * 24);
  return {
    due: elapsedDays >= intervalDays,
    intervalDays,
    lastBackupAt: prefs.lastBackupAt
  };
}

/**
 * Clears memories, media, and diary data while keeping the local user account & preferences.
 */
export async function clearJournalData() {
  revokeAllMediaUrls();
  await Promise.all([
    dbClearStore(STORES.MEMORIES),
    dbClearStore(STORES.MEDIA),
    dbClearStore(STORES.DIARY)
  ]);

  const counts = await getRecordCounts();
  setState({ dbCounts: counts });
  emit('memories:changed', counts);
  emit('diary:changed', counts);
}

/**
 * Resets the entire application (all IndexedDB stores, session, and preferences).
 */
export async function resetApplication() {
  revokeAllMediaUrls();
  await Promise.all([
    dbClearStore(STORES.USERS),
    dbClearStore(STORES.MEMORIES),
    dbClearStore(STORES.MEDIA),
    dbClearStore(STORES.DIARY)
  ]);

  clearSession();
  const defaults = resetPreferences();
  applyAppearance(defaults);
  setLanguage(defaults.language);

  const counts = await getRecordCounts();
  setState({
    session: null,
    currentUser: null,
    preferences: defaults,
    dbCounts: counts
  });
  emit('auth:changed', null);
  emit('memories:changed', counts);
  emit('diary:changed', counts);
}
