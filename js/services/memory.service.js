/**
 * @fileoverview Memory CRUD, querying, filtering, sorting, and download service.
 * Abstracts IndexedDB storage so views remain backend-agnostic.
 */

import { STORES, dbGet, dbGetAll, dbPut, dbDelete } from '../db/indexeddb.js';
import { getSession } from '../db/localstorage.js';
import { emit, setState } from '../core/store.js';
import { sanitizeText, sanitizeTag } from '../utils/sanitize.js';
import { validateMemoryInput } from '../utils/validate.js';
import { getRecordCounts } from './system.service.js';
import {
  generateId,
  processAndStoreMemoryImage,
  getMediaRecord,
  deleteMediaRecord
} from './media.service.js';

export const MOODS = ['joyful', 'calm', 'nostalgic', 'grateful', 'adventurous', 'reflective', 'excited'];
export const WEATHERS = ['sunny', 'cloudy', 'rainy', 'snowy', 'windy', 'night', 'indoor'];
export const CATEGORIES = ['travel', 'family', 'friends', 'milestone', 'nature', 'daily', 'creative', 'food'];

const ALLOWED_SETS = {
  moods: new Set(MOODS),
  weathers: new Set(WEATHERS),
  categories: new Set(CATEGORIES)
};

/**
 * Returns the active user ID (local demo session or local-default before auth).
 * @returns {string}
 */
export function getActiveUserId() {
  return getSession()?.userId || 'local-default';
}

/**
 * Parses and sanitizes a comma-separated tag input string.
 * @param {string | string[]} rawTags
 * @returns {string[]}
 */
export function normalizeTags(rawTags) {
  const list = Array.isArray(rawTags) ? rawTags : String(rawTags || '').split(',');
  const unique = new Set();
  for (const item of list) {
    const clean = sanitizeTag(item);
    if (clean) unique.add(clean);
  }
  return Array.from(unique);
}

/**
 * Refreshes global counts and broadcasts memory mutation events.
 */
async function syncCountsAndNotify() {
  const counts = await getRecordCounts();
  setState({ dbCounts: counts });
  emit('memories:changed', counts);
}

/**
 * Sanitizes and prepares memory payload fields.
 * @param {Record<string, any>} input
 */
function prepareMemoryFields(input) {
  return {
    title: sanitizeText(input.title, 120),
    description: sanitizeText(input.description, 2000),
    date: sanitizeText(input.date, 10),
    time: sanitizeText(input.time, 5),
    location: sanitizeText(input.location, 120),
    mood: sanitizeText(input.mood, 32),
    weather: sanitizeText(input.weather, 32),
    category: sanitizeText(input.category, 32),
    tags: normalizeTags(input.tags),
    favorite: Boolean(input.favorite)
  };
}

/**
 * Creates and persists a new memory with compressed photo and thumbnail.
 * @param {Record<string, any>} input
 * @param {File} imageFile
 */
export async function createMemory(input, imageFile) {
  const fields = prepareMemoryFields(input);
  const validation = validateMemoryInput(
    { ...fields, hasImage: imageFile instanceof File },
    ALLOWED_SETS
  );

  if (!validation.valid) {
    const error = new Error('Validation failed');
    error.validationErrors = validation.errors;
    throw error;
  }

  const userId = getActiveUserId();
  const id = generateId('mem');
  const now = new Date().toISOString();

  const mediaMeta = await processAndStoreMemoryImage(imageFile, { userId, memoryId: id });

  const record = {
    id,
    userId,
    ...fields,
    ...mediaMeta,
    createdAt: now,
    updatedAt: now
  };

  try {
    await dbPut(STORES.MEMORIES, record);
  } catch (err) {
    await Promise.all([
      deleteMediaRecord(mediaMeta.mediaId).catch(() => {}),
      deleteMediaRecord(mediaMeta.thumbId).catch(() => {})
    ]);
    throw err;
  }

  await syncCountsAndNotify();
  return record;
}

/**
 * Updates an existing memory's metadata and optionally replaces its image.
 * @param {string} id
 * @param {Record<string, any>} input
 * @param {File | null} [newImageFile=null]
 */
export async function updateMemory(id, input, newImageFile = null) {
  const existing = await dbGet(STORES.MEMORIES, id);
  if (!existing) {
    throw new Error('Memory not found.');
  }

  const fields = prepareMemoryFields(input);
  const validation = validateMemoryInput(
    { ...fields, hasImage: true },
    ALLOWED_SETS
  );

  if (!validation.valid) {
    const error = new Error('Validation failed');
    error.validationErrors = validation.errors;
    throw error;
  }

  let mediaMeta = {
    mediaId: existing.mediaId,
    thumbId: existing.thumbId,
    width: existing.width,
    height: existing.height,
    mimeType: existing.mimeType,
    fileSize: existing.fileSize
  };

  if (newImageFile instanceof File) {
    const oldMediaId = existing.mediaId;
    const oldThumbId = existing.thumbId;
    mediaMeta = await processAndStoreMemoryImage(newImageFile, {
      userId: existing.userId,
      memoryId: existing.id
    });
    await Promise.all([
      deleteMediaRecord(oldMediaId).catch(() => {}),
      deleteMediaRecord(oldThumbId).catch(() => {})
    ]);
  }

  const updated = {
    ...existing,
    ...fields,
    ...mediaMeta,
    updatedAt: new Date().toISOString()
  };

  await dbPut(STORES.MEMORIES, updated);
  await syncCountsAndNotify();
  return updated;
}

/**
 * Toggles the favorite flag on a memory.
 * @param {string} id
 */
export async function toggleFavorite(id) {
  const existing = await dbGet(STORES.MEMORIES, id);
  if (!existing) {
    throw new Error('Memory not found.');
  }

  const updated = {
    ...existing,
    favorite: !existing.favorite,
    updatedAt: new Date().toISOString()
  };
  await dbPut(STORES.MEMORIES, updated);
  await syncCountsAndNotify();
  return updated;
}

/**
 * Deletes a memory and its full/thumbnail media blobs.
 * @param {string} id
 */
export async function deleteMemory(id) {
  const existing = await dbGet(STORES.MEMORIES, id);
  if (!existing) return;

  await dbDelete(STORES.MEMORIES, id);
  await Promise.all([
    deleteMediaRecord(existing.mediaId).catch(() => {}),
    deleteMediaRecord(existing.thumbId).catch(() => {})
  ]);

  await syncCountsAndNotify();
}

/**
 * Fetches a single memory by ID.
 * @param {string} id
 */
export function getMemoryById(id) {
  return dbGet(STORES.MEMORIES, id);
}

/**
 * Queries, filters, and sorts memories for the active user.
 * @param {Object} [options]
 * @param {string} [options.search='']
 * @param {string} [options.category='']
 * @param {string} [options.mood='']
 * @param {string} [options.dateFrom='']
 * @param {string} [options.dateTo='']
 * @param {boolean} [options.favoriteOnly=false]
 * @param {'newest'|'oldest'|'title-asc'|'title-desc'} [options.sort='newest']
 */
export async function queryMemories(options = {}) {
  const {
    search = '',
    category = '',
    mood = '',
    dateFrom = '',
    dateTo = '',
    favoriteOnly = false,
    sort = 'newest'
  } = options;

  const activeUser = getActiveUserId();
  const all = await dbGetAll(STORES.MEMORIES);

  // Include active user's memories (plus legacy local-default when logged in before migration)
  const owned = all.filter((m) => m.userId === activeUser || m.userId === 'local-default');

  const query = search.trim().toLowerCase();

  const filtered = owned.filter((m) => {
    if (favoriteOnly && !m.favorite) return false;
    if (category && m.category !== category) return false;
    if (mood && m.mood !== mood) return false;
    if (dateFrom && m.date < dateFrom) return false;
    if (dateTo && m.date > dateTo) return false;

    if (query) {
      const haystack = [
        m.title,
        m.description,
        m.category,
        m.location,
        m.mood,
        m.date,
        ...(Array.isArray(m.tags) ? m.tags : [])
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  filtered.sort((a, b) => {
    if (sort === 'title-asc') return a.title.localeCompare(b.title);
    if (sort === 'title-desc') return b.title.localeCompare(a.title);

    const keyA = `${a.date || ''}T${a.time || '00:00'}`;
    const keyB = `${b.date || ''}T${b.time || '00:00'}`;
    if (sort === 'oldest') {
      return keyA.localeCompare(keyB) || a.createdAt.localeCompare(b.createdAt);
    }
    return keyB.localeCompare(keyA) || b.createdAt.localeCompare(a.createdAt);
  });

  return filtered;
}

/**
 * Triggers a safe browser download for a memory's full-resolution stored image.
 * @param {Record<string, any>} memory
 * @returns {Promise<boolean>}
 */
export async function downloadMemoryFile(memory) {
  const media = await getMediaRecord(memory.mediaId);
  if (!media || !(media.blob instanceof Blob)) {
    throw new Error('Stored photo could not be found.');
  }

  const ext = media.mimeType === 'image/webp' ? 'webp' : media.mimeType === 'image/png' ? 'png' : 'jpg';
  const safeBase = (memory.title || 'memory').toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-|-$/g, '') || 'memory';
  const filename = `${safeBase}-${memory.date || 'moment'}.${ext}`;

  const url = URL.createObjectURL(media.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

/**
 * Downloads multiple selected memories sequentially.
 * @param {Array<Record<string, any>>} memories
 * @returns {Promise<number>} Count of downloaded files
 */
export async function downloadMultipleMemories(memories) {
  let count = 0;
  for (const mem of memories) {
    await downloadMemoryFile(mem);
    count += 1;
    await new Promise((r) => setTimeout(r, 180));
  }
  return count;
}
