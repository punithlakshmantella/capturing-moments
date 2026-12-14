/**
 * @fileoverview JSON Export & strictly validated JSON Import service.
 * Restores memories, embedded compressed media blobs, diary entries, and preferences.
 */

import { STORES, dbGet, dbGetAll, dbPut } from '../db/indexeddb.js';
import { getPreferences, updatePreferences } from '../db/localstorage.js';
import { getState, setState, emit } from '../core/store.js';
import { applyAppearance, THEMES, ACCENTS, GRID_SIZES } from '../core/theme.js';
import { setLanguage, LANGUAGES } from '../core/i18n.js';
import { sanitizeText, sanitizeRichHtml, sanitizeTag } from '../utils/sanitize.js';
import { validateImportPayload } from '../utils/validate.js';
import { getRecordCounts } from './system.service.js';
import { CATEGORIES, MOODS, WEATHERS, getActiveUserId } from './memory.service.js';
import { DIARY_EMOJIS } from './diary.service.js';
import { generateId } from './media.service.js';

const MAX_IMPORT_JSON_BYTES = 50 * 1024 * 1024;
const ALLOWED_DATA_URL_RE = /^data:image\/(webp|jpeg|jpg|png|gif|avif);base64,[A-Za-z0-9+/=]+$/i;
const ALLOWED_CATEGORIES = new Set(CATEGORIES);
const ALLOWED_MOODS = new Set(MOODS);
const ALLOWED_WEATHERS = new Set(WEATHERS);

/**
 * Converts a Blob into a base64 Data URL for portable JSON export.
 * @param {Blob} blob
 * @returns {Promise<string>}
 */
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to serialize media blob.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Converts a validated image Data URL back into a Blob.
 * @param {string} dataUrl
 * @returns {Blob | null}
 */
function dataUrlToBlob(dataUrl) {
  if (typeof dataUrl !== 'string' || !ALLOWED_DATA_URL_RE.test(dataUrl)) {
    return null;
  }
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = /^data:(image\/[a-z0-9.+-]+);base64$/i.exec(header);
  if (!mimeMatch || !b64) return null;

  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeMatch[1].toLowerCase() });
}

/**
 * Triggers a JSON file download in the browser.
 * @param {Record<string, any>} payload
 * @param {string} filename
 */
function downloadJsonPayload(payload, filename) {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Exports all memories (with embedded image data URLs), diary entries, profile metadata, and preferences.
 */
export async function exportAllData() {
  const activeUser = getActiveUserId();
  const [allMemories, allDiary, userRecord] = await Promise.all([
    dbGetAll(STORES.MEMORIES),
    dbGetAll(STORES.DIARY),
    getState().currentUser ? dbGet(STORES.USERS, getState().currentUser.id) : Promise.resolve(null)
  ]);

  const memories = allMemories.filter((m) => m.userId === activeUser || m.userId === 'local-default');
  const diary = allDiary.filter((d) => d.userId === activeUser || d.userId === 'local-default');

  const serializedMemories = [];
  for (const mem of memories) {
    const [fullRec, thumbRec] = await Promise.all([
      mem.mediaId ? dbGet(STORES.MEDIA, mem.mediaId) : Promise.resolve(null),
      mem.thumbId ? dbGet(STORES.MEDIA, mem.thumbId) : Promise.resolve(null)
    ]);

    serializedMemories.push({
      id: mem.id,
      title: mem.title,
      description: mem.description,
      date: mem.date,
      time: mem.time,
      location: mem.location,
      mood: mem.mood,
      weather: mem.weather,
      category: mem.category,
      tags: mem.tags || [],
      favorite: Boolean(mem.favorite),
      width: mem.width || 0,
      height: mem.height || 0,
      mimeType: mem.mimeType || 'image/webp',
      fileSize: mem.fileSize || 0,
      createdAt: mem.createdAt,
      updatedAt: mem.updatedAt,
      fullDataUrl: fullRec?.blob instanceof Blob ? await blobToDataUrl(fullRec.blob) : null,
      thumbDataUrl: thumbRec?.blob instanceof Blob ? await blobToDataUrl(thumbRec.blob) : null
    });
  }

  let avatarDataUrl = null;
  if (userRecord?.avatarMediaId) {
    const avaRec = await dbGet(STORES.MEDIA, userRecord.avatarMediaId);
    if (avaRec?.blob instanceof Blob) {
      avatarDataUrl = await blobToDataUrl(avaRec.blob);
    }
  }

  const now = new Date().toISOString();
  const payload = {
    app: 'MomentCapture',
    schemaVersion: 1,
    scope: 'all',
    exportedAt: now,
    profile: userRecord
      ? {
          name: userRecord.name,
          bio: userRecord.bio || '',
          avatarDataUrl
        }
      : null,
    preferences: getPreferences(),
    memories: serializedMemories,
    diary: diary.map((d) => ({
      id: d.id,
      title: d.title,
      contentSanitized: d.contentSanitized,
      mood: d.mood,
      emoji: d.emoji,
      date: d.date,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt
    }))
  };

  downloadJsonPayload(payload, `momentcapture-backup-${now.slice(0, 10)}.json`);
  const nextPrefs = updatePreferences({ lastBackupAt: now });
  setState({ preferences: nextPrefs });
  return { memoriesCount: serializedMemories.length, diaryCount: diary.length };
}

/**
 * Exports only diary entries as a JSON backup.
 */
export async function exportDiaryOnly() {
  const activeUser = getActiveUserId();
  const allDiary = await dbGetAll(STORES.DIARY);
  const diary = allDiary.filter((d) => d.userId === activeUser || d.userId === 'local-default');
  const now = new Date().toISOString();

  const payload = {
    app: 'MomentCapture',
    schemaVersion: 1,
    scope: 'diary',
    exportedAt: now,
    diary: diary.map((d) => ({
      id: d.id,
      title: d.title,
      contentSanitized: d.contentSanitized,
      mood: d.mood,
      emoji: d.emoji,
      date: d.date,
      createdAt: d.createdAt,
      updatedAt: d.updatedAt
    }))
  };

  downloadJsonPayload(payload, `momentcapture-diary-${now.slice(0, 10)}.json`);
  const nextPrefs = updatePreferences({ lastBackupAt: now });
  setState({ preferences: nextPrefs });
  return { diaryCount: diary.length };
}

/**
 * Validates and imports a MomentCapture JSON backup file into IndexedDB.
 * @param {File} file
 * @returns {Promise<{ importedMemories: number, importedDiary: number }>}
 */
export async function importBackupFile(file) {
  if (!(file instanceof File)) {
    throw new Error('Please choose a JSON backup file.');
  }
  if (file.type && file.type !== 'application/json' && !file.name.toLowerCase().endsWith('.json')) {
    throw new Error('Only .json backup files are accepted.');
  }
  if (file.size <= 0 || file.size > MAX_IMPORT_JSON_BYTES) {
    throw new Error('Backup file is empty or exceeds the 50 MB limit.');
  }

  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('Invalid JSON syntax in backup file.');
  }

  const check = validateImportPayload(parsed);
  if (!check.valid) {
    throw new Error(check.reason || 'Invalid backup schema.');
  }

  const userId = getActiveUserId();
  const now = new Date().toISOString();
  let importedMemories = 0;
  let importedDiary = 0;

  // Restore Preferences (for scope === 'all')
  if (parsed.scope === 'all' && parsed.preferences && typeof parsed.preferences === 'object') {
    const p = parsed.preferences;
    const patch = {};
    if (THEMES.includes(p.theme)) patch.theme = p.theme;
    if (ACCENTS.includes(p.accent)) patch.accent = p.accent;
    if (GRID_SIZES.includes(p.gridSize)) patch.gridSize = p.gridSize;
    if (LANGUAGES.includes(p.language)) patch.language = p.language;
    if ([0, 7, 14, 30].includes(Number(p.autoBackupReminderDays))) {
      patch.autoBackupReminderDays = Number(p.autoBackupReminderDays);
    }
    const nextPrefs = updatePreferences(patch);
    applyAppearance(nextPrefs);
    if (patch.language) setLanguage(patch.language);
    setState({ preferences: nextPrefs });
  }

  // Restore Profile details if user is signed in
  const currentUser = getState().currentUser;
  if (parsed.scope === 'all' && currentUser && parsed.profile && typeof parsed.profile === 'object') {
    const userRec = await dbGet(STORES.USERS, currentUser.id);
    if (userRec) {
      let avatarMediaId = userRec.avatarMediaId || null;
      const avatarBlob = dataUrlToBlob(parsed.profile.avatarDataUrl);
      if (avatarBlob) {
        avatarMediaId = generateId('ava');
        await dbPut(STORES.MEDIA, {
          id: avatarMediaId,
          userId: userRec.id,
          memoryId: null,
          kind: 'avatar',
          blob: avatarBlob,
          mimeType: avatarBlob.type,
          size: avatarBlob.size,
          width: 320,
          height: 320,
          createdAt: now
        });
      }
      const updatedUser = {
        ...userRec,
        name: sanitizeText(parsed.profile.name, 80) || userRec.name,
        bio: sanitizeText(parsed.profile.bio, 400),
        avatarMediaId,
        updatedAt: now
      };
      await dbPut(STORES.USERS, updatedUser);
      const { passwordHash, salt, securityAnswerHash, securityAnswerSalt, ...pub } = updatedUser;
      setState({ currentUser: pub });
      emit('profile:changed', pub);
    }
  }

  // Restore Memories
  if (parsed.scope === 'all' && Array.isArray(parsed.memories)) {
    for (const rawMem of parsed.memories) {
      if (!rawMem || typeof rawMem !== 'object') continue;
      const fullBlob = dataUrlToBlob(rawMem.fullDataUrl);
      if (!fullBlob) continue;

      const thumbBlob = dataUrlToBlob(rawMem.thumbDataUrl) || fullBlob;
      const memId = sanitizeText(rawMem.id, 80) || generateId('mem');
      const mediaId = generateId('med');
      const thumbId = generateId('thm');

      await dbPut(STORES.MEDIA, {
        id: mediaId,
        userId,
        memoryId: memId,
        kind: 'full',
        blob: fullBlob,
        mimeType: fullBlob.type,
        size: fullBlob.size,
        width: Number(rawMem.width) || 0,
        height: Number(rawMem.height) || 0,
        createdAt: now
      });

      await dbPut(STORES.MEDIA, {
        id: thumbId,
        userId,
        memoryId: memId,
        kind: 'thumb',
        blob: thumbBlob,
        mimeType: thumbBlob.type,
        size: thumbBlob.size,
        width: Number(rawMem.width) || 0,
        height: Number(rawMem.height) || 0,
        createdAt: now
      });

      const title = sanitizeText(rawMem.title, 120) || 'Restored Memory';
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(rawMem.date || '')) ? rawMem.date : now.slice(0, 10);
      const time = /^\d{2}:\d{2}$/.test(String(rawMem.time || '')) ? rawMem.time : '12:00';
      const tags = Array.isArray(rawMem.tags)
        ? rawMem.tags.map((t) => sanitizeTag(String(t))).filter(Boolean).slice(0, 10)
        : [];

      await dbPut(STORES.MEMORIES, {
        id: memId,
        userId,
        title,
        description: sanitizeText(rawMem.description, 2000),
        date,
        time,
        location: sanitizeText(rawMem.location, 120),
        mood: ALLOWED_MOODS.has(rawMem.mood) ? rawMem.mood : MOODS[0],
        weather: ALLOWED_WEATHERS.has(rawMem.weather) ? rawMem.weather : WEATHERS[0],
        category: ALLOWED_CATEGORIES.has(rawMem.category) ? rawMem.category : CATEGORIES[0],
        tags,
        favorite: Boolean(rawMem.favorite),
        mediaId,
        thumbId,
        width: Number(rawMem.width) || 0,
        height: Number(rawMem.height) || 0,
        mimeType: fullBlob.type,
        fileSize: fullBlob.size,
        createdAt: sanitizeText(rawMem.createdAt, 40) || now,
        updatedAt: now
      });

      importedMemories += 1;
    }
  }

  // Restore Diary Entries
  if (Array.isArray(parsed.diary)) {
    for (const rawEntry of parsed.diary) {
      if (!rawEntry || typeof rawEntry !== 'object') continue;
      const title = sanitizeText(rawEntry.title, 140);
      const { html, plainText } = sanitizeRichHtml(String(rawEntry.contentSanitized || ''));
      if (!title || !plainText) continue;

      const entryId = sanitizeText(rawEntry.id, 80) || generateId('dry');
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(rawEntry.date || '')) ? rawEntry.date : now.slice(0, 10);

      await dbPut(STORES.DIARY, {
        id: entryId,
        userId,
        title,
        contentSanitized: html,
        plainText,
        charCount: plainText.length,
        mood: ALLOWED_MOODS.has(rawEntry.mood) ? rawEntry.mood : MOODS[0],
        emoji: DIARY_EMOJIS.includes(rawEntry.emoji) ? rawEntry.emoji : DIARY_EMOJIS[0],
        date,
        createdAt: sanitizeText(rawEntry.createdAt, 40) || now,
        updatedAt: now
      });

      importedDiary += 1;
    }
  }

  const counts = await getRecordCounts();
  setState({ dbCounts: counts });
  emit('memories:changed', counts);
  emit('diary:changed', counts);

  return { importedMemories, importedDiary };
}
