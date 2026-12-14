/**
 * @fileoverview IndexedDB database wrapper for MomentCapture (MomentCaptureDB v1).
 * Handles schema upgrades, CRUD transactions, index queries, and quota errors.
 */

export const DB_NAME = 'MomentCaptureDB';
export const DB_VERSION = 1;

export const STORES = Object.freeze({
  USERS: 'users',
  MEMORIES: 'memories',
  MEDIA: 'media',
  DIARY: 'diary'
});

/**
 * Explicit error raised when browser storage quota is exceeded.
 */
export class StorageQuotaError extends Error {
  constructor(message = 'Browser storage quota exceeded. Export and free space before saving more media.') {
    super(message);
    this.name = 'StorageQuotaError';
  }
}

let dbPromise = null;

/**
 * Opens or upgrades the IndexedDB database instance.
 * @returns {Promise<IDBDatabase>}
 */
export function openDB() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = /** @type {IDBOpenDBRequest} */ (event.target).result;

      if (!db.objectStoreNames.contains(STORES.USERS)) {
        const users = db.createObjectStore(STORES.USERS, { keyPath: 'id' });
        users.createIndex('email', 'email', { unique: true });
      }

      if (!db.objectStoreNames.contains(STORES.MEMORIES)) {
        const memories = db.createObjectStore(STORES.MEMORIES, { keyPath: 'id' });
        memories.createIndex('userId', 'userId', { unique: false });
        memories.createIndex('date', 'date', { unique: false });
        memories.createIndex('category', 'category', { unique: false });
        memories.createIndex('mood', 'mood', { unique: false });
        memories.createIndex('favorite', 'favorite', { unique: false });
        memories.createIndex('createdAt', 'createdAt', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.MEDIA)) {
        const media = db.createObjectStore(STORES.MEDIA, { keyPath: 'id' });
        media.createIndex('userId', 'userId', { unique: false });
        media.createIndex('memoryId', 'memoryId', { unique: false });
      }

      if (!db.objectStoreNames.contains(STORES.DIARY)) {
        const diary = db.createObjectStore(STORES.DIARY, { keyPath: 'id' });
        diary.createIndex('userId', 'userId', { unique: false });
        diary.createIndex('date', 'date', { unique: false });
        diary.createIndex('mood', 'mood', { unique: false });
        diary.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Failed to open MomentCaptureDB.'));
    };
  });

  return dbPromise;
}

/**
 * Wraps a DOMException into StorageQuotaError when storage is full.
 * @param {unknown} error
 * @returns {Error}
 */
function normalizeDbError(error) {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') {
    return new StorageQuotaError();
  }
  return error instanceof Error ? error : new Error('Database operation failed.');
}

/**
 * Executes a single IndexedDB store operation inside a transaction.
 * @template T
 * @param {string} storeName
 * @param {'readonly'|'readwrite'} mode
 * @param {(store: IDBObjectStore) => IDBRequest<T>} executor
 * @returns {Promise<T>}
 */
async function withStore(storeName, mode, executor) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let request;

    try {
      request = executor(store);
    } catch (err) {
      reject(normalizeDbError(err));
      return;
    }

    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(normalizeDbError(tx.error || request.error));
    tx.onabort = () => reject(normalizeDbError(tx.error || request.error));
  });
}

/**
 * Retrieves a single record by primary key.
 * @template T
 * @param {string} storeName
 * @param {IDBValidKey} key
 * @returns {Promise<T | undefined>}
 */
export function dbGet(storeName, key) {
  return withStore(storeName, 'readonly', (store) => store.get(key));
}

/**
 * Retrieves all records from a store.
 * @template T
 * @param {string} storeName
 * @returns {Promise<T[]>}
 */
export function dbGetAll(storeName) {
  return withStore(storeName, 'readonly', (store) => store.getAll());
}

/**
 * Retrieves all records matching an index key.
 * @template T
 * @param {string} storeName
 * @param {string} indexName
 * @param {IDBValidKey} value
 * @returns {Promise<T[]>}
 */
export function dbGetByIndex(storeName, indexName, value) {
  return withStore(storeName, 'readonly', (store) => store.index(indexName).getAll(value));
}

/**
 * Inserts or updates a record in a store.
 * @template T
 * @param {string} storeName
 * @param {T} record
 * @returns {Promise<IDBValidKey>}
 */
export function dbPut(storeName, record) {
  return withStore(storeName, 'readwrite', (store) => store.put(record));
}

/**
 * Deletes a record by primary key.
 * @param {string} storeName
 * @param {IDBValidKey} key
 * @returns {Promise<undefined>}
 */
export function dbDelete(storeName, key) {
  return withStore(storeName, 'readwrite', (store) => store.delete(key));
}

/**
 * Clears all records from an object store.
 * @param {string} storeName
 * @returns {Promise<undefined>}
 */
export function dbClearStore(storeName) {
  return withStore(storeName, 'readwrite', (store) => store.clear());
}

/**
 * Returns the record count in a store (optionally filtered by an index value).
 * @param {string} storeName
 * @param {string} [indexName]
 * @param {IDBValidKey} [value]
 * @returns {Promise<number>}
 */
export function dbCount(storeName, indexName, value) {
  return withStore(storeName, 'readonly', (store) =>
    indexName && value !== undefined ? store.index(indexName).count(value) : store.count()
  );
}

/**
 * Returns estimated browser storage usage and quota when supported.
 * @returns {Promise<{ usage: number, quota: number, percent: number, supported: boolean }>}
 */
export async function getStorageEstimate() {
  if (!navigator.storage || typeof navigator.storage.estimate !== 'function') {
    return { usage: 0, quota: 0, percent: 0, supported: false };
  }
  try {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    const percent = quota > 0 ? Math.min(100, Math.round((usage / quota) * 1000) / 10) : 0;
    return { usage, quota, percent, supported: true };
  } catch {
    return { usage: 0, quota: 0, percent: 0, supported: false };
  }
}
