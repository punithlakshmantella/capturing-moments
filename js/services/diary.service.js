/**
 * @fileoverview Diary CRUD and search service backed by IndexedDB.
 * Sanitizes rich-text HTML strictly before storage and updates reactive counts.
 */

import { STORES, dbGet, dbGetAll, dbPut, dbDelete } from '../db/indexeddb.js';
import { emit, setState } from '../core/store.js';
import { sanitizeText, sanitizeRichHtml } from '../utils/sanitize.js';
import { validateDiaryInput } from '../utils/validate.js';
import { getRecordCounts } from './system.service.js';
import { MOODS, getActiveUserId } from './memory.service.js';
import { generateId } from './media.service.js';

export const DIARY_EMOJIS = ['✨', '😊', '😌', '🥹', '🙏', '🧭', '🌙', '🔥', '💖', '🌿'];
const ALLOWED_MOODS = new Set(MOODS);

async function syncDiaryCounts() {
  const counts = await getRecordCounts();
  setState({ dbCounts: counts });
  emit('diary:changed', counts);
}

/**
 * Prepares and sanitizes diary entry input fields.
 * @param {Record<string, any>} input
 */
function prepareDiaryFields(input) {
  const title = sanitizeText(input.title, 140);
  const { html, plainText } = sanitizeRichHtml(input.contentHtml || '');
  const charCount = plainText.length;
  const mood = sanitizeText(input.mood, 32);
  const emoji = DIARY_EMOJIS.includes(input.emoji) ? input.emoji : DIARY_EMOJIS[0];
  const date = sanitizeText(input.date, 10);

  return {
    title,
    contentSanitized: html,
    plainText,
    charCount,
    mood,
    emoji,
    date
  };
}

/**
 * Creates a new diary entry in IndexedDB.
 * @param {Record<string, any>} input
 */
export async function createDiaryEntry(input) {
  const fields = prepareDiaryFields(input);
  const check = validateDiaryInput(fields, ALLOWED_MOODS);
  if (!check.valid) {
    const err = new Error('Diary validation failed');
    err.validationErrors = check.errors;
    throw err;
  }

  const now = new Date().toISOString();
  const record = {
    id: generateId('dry'),
    userId: getActiveUserId(),
    ...fields,
    createdAt: now,
    updatedAt: now
  };

  await dbPut(STORES.DIARY, record);
  await syncDiaryCounts();
  return record;
}

/**
 * Updates an existing diary entry.
 * @param {string} id
 * @param {Record<string, any>} input
 */
export async function updateDiaryEntry(id, input) {
  const existing = await dbGet(STORES.DIARY, id);
  if (!existing) {
    throw new Error('Diary entry not found.');
  }

  const fields = prepareDiaryFields(input);
  const check = validateDiaryInput(fields, ALLOWED_MOODS);
  if (!check.valid) {
    const err = new Error('Diary validation failed');
    err.validationErrors = check.errors;
    throw err;
  }

  const updated = {
    ...existing,
    ...fields,
    updatedAt: new Date().toISOString()
  };

  await dbPut(STORES.DIARY, updated);
  await syncDiaryCounts();
  return updated;
}

/**
 * Deletes a diary entry by ID.
 * @param {string} id
 */
export async function deleteDiaryEntry(id) {
  await dbDelete(STORES.DIARY, id);
  await syncDiaryCounts();
}

/**
 * Fetches a single diary entry by ID.
 * @param {string} id
 */
export function getDiaryEntryById(id) {
  return dbGet(STORES.DIARY, id);
}

/**
 * Queries diary entries for the active user with optional search and mood filters.
 * @param {Object} [options]
 * @param {string} [options.search='']
 * @param {string} [options.mood='']
 */
export async function queryDiaryEntries({ search = '', mood = '' } = {}) {
  const activeUser = getActiveUserId();
  const all = await dbGetAll(STORES.DIARY);
  const owned = all.filter((d) => d.userId === activeUser || d.userId === 'local-default');

  const q = search.trim().toLowerCase();

  const filtered = owned.filter((entry) => {
    if (mood && entry.mood !== mood) return false;
    if (q) {
      const hay = `${entry.title} ${entry.plainText} ${entry.mood} ${entry.date} ${entry.emoji}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt.localeCompare(a.createdAt));
  return filtered;
}
