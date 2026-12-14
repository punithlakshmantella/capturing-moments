/**
 * @fileoverview System service abstracting database initialization, record counts, and storage quota.
 * Views read system/DB state exclusively through this service.
 */

import {
  STORES,
  openDB,
  dbCount,
  dbGetAll,
  getStorageEstimate
} from '../db/indexeddb.js';
import { setState } from '../core/store.js';

/**
 * Initializes the local database and updates reactive store counts.
 * @returns {Promise<{ connected: boolean, counts: { memories: number, favorites: number, diary: number, users: number } }>}
 */
export async function initializeDatabase() {
  await openDB();
  const counts = await getRecordCounts();
  setState({ dbReady: true, dbCounts: counts });
  return { connected: true, counts };
}

/**
 * Fetches current record counts across IndexedDB stores.
 * @returns {Promise<{ memories: number, favorites: number, diary: number, users: number }>}
 */
export async function getRecordCounts() {
  const [memoriesList, diary, users] = await Promise.all([
    dbGetAll(STORES.MEMORIES),
    dbCount(STORES.DIARY),
    dbCount(STORES.USERS)
  ]);

  const favorites = memoriesList.filter((m) => Boolean(m.favorite)).length;
  return {
    memories: memoriesList.length,
    favorites,
    diary,
    users
  };
}

/**
 * Returns browser storage quota estimate.
 * @returns {Promise<{ usage: number, quota: number, percent: number, supported: boolean }>}
 */
export function getStorageDiagnostics() {
  return getStorageEstimate();
}
