/**
 * @fileoverview Profile service managing user profile updates, avatar media,
 * live statistics counts, and dynamic journaling achievements.
 */

import { STORES, dbGet, dbGetByIndex, dbPut } from '../db/indexeddb.js';
import { getState, setState, emit } from '../core/store.js';
import { sanitizeText } from '../utils/sanitize.js';
import { isValidEmail, validateImageFile, MAX_AVATAR_FILE_BYTES } from '../utils/validate.js';
import { toPublicUser } from './auth.service.js';
import { getJournalAnalytics } from './stats.service.js';
import {
  generateId,
  getMediaObjectUrl,
  deleteMediaRecord
} from './media.service.js';

/**
 * Compresses an uploaded avatar image into a compact 320x320 square-friendly blob.
 * @param {File} file
 * @returns {Promise<Blob>}
 */
function compressAvatar(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 320;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Avatar compression failed'))),
        'image/webp',
        0.84
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Invalid avatar image'));
    };
    img.src = url;
  });
}

/**
 * Computes real journaling achievements from live analytics totals.
 * @param {{ memories: number, favorites: number, diary: number, categories: number }} totals
 */
export function computeAchievements(totals) {
  const combined = totals.memories + totals.diary;
  return [
    {
      id: 'firstCapture',
      emoji: '📸',
      current: Math.min(totals.memories, 1),
      target: 1,
      unlocked: totals.memories >= 1
    },
    {
      id: 'heartfeltCurator',
      emoji: '💖',
      current: Math.min(totals.favorites, 1),
      target: 1,
      unlocked: totals.favorites >= 1
    },
    {
      id: 'reflectiveWriter',
      emoji: '✍️',
      current: Math.min(totals.diary, 1),
      target: 1,
      unlocked: totals.diary >= 1
    },
    {
      id: 'storyteller',
      emoji: '✨',
      current: Math.min(combined, 5),
      target: 5,
      unlocked: combined >= 5
    },
    {
      id: 'explorer',
      emoji: '🧭',
      current: Math.min(totals.categories, 3),
      target: 3,
      unlocked: totals.categories >= 3
    },
    {
      id: 'memoryKeeper',
      emoji: '🏆',
      current: Math.min(totals.memories, 10),
      target: 10,
      unlocked: totals.memories >= 10
    }
  ];
}

/**
 * Loads full profile data, avatar URL, live counts, and achievements.
 * @param {'en'|'hi'} [lang='en']
 */
export async function getProfileOverview(lang = 'en') {
  const user = getState().currentUser;
  const [{ totals }, avatarUrl] = await Promise.all([
    getJournalAnalytics(lang),
    user?.avatarMediaId ? getMediaObjectUrl(user.avatarMediaId) : Promise.resolve(null)
  ]);

  return {
    user,
    avatarUrl,
    totals,
    achievements: computeAchievements(totals)
  };
}

/**
 * Updates the active user's name, email, bio, and optional avatar image.
 * @param {{ name: string, email: string, bio: string }} input
 * @param {File | null} [avatarFile=null]
 */
export async function updateUserProfile(input, avatarFile = null) {
  const current = getState().currentUser;
  if (!current?.id) throw new Error('Not signed in.');

  const name = sanitizeText(input.name, 80);
  const email = sanitizeText(input.email, 120).toLowerCase();
  const bio = sanitizeText(input.bio, 400);

  /** @type {Record<string, string>} */
  const errors = {};
  if (name.length < 2) errors.name = 'validation.nameRequired';
  if (!isValidEmail(email)) errors.email = 'validation.emailInvalid';
  if (bio.length > 400) errors.bio = 'validation.bioLength';

  if (avatarFile instanceof File) {
    const imgCheck = validateImageFile(avatarFile, MAX_AVATAR_FILE_BYTES);
    if (!imgCheck.valid) errors.avatar = imgCheck.errorKey || 'validation.invalidImageType';
  }

  if (Object.keys(errors).length > 0) {
    const err = new Error('Validation failed');
    err.validationErrors = errors;
    throw err;
  }

  const userRecord = await dbGet(STORES.USERS, current.id);
  if (!userRecord) throw new Error('Profile record missing.');

  if (email !== userRecord.email) {
    const existing = await dbGetByIndex(STORES.USERS, 'email', email);
    if (existing.some((u) => u.id !== userRecord.id)) {
      const err = new Error('Email in use');
      err.validationErrors = { email: 'validation.emailTaken' };
      throw err;
    }
  }

  let avatarMediaId = userRecord.avatarMediaId || null;
  if (avatarFile instanceof File) {
    const compressed = await compressAvatar(avatarFile);
    const nextAvatarId = generateId('ava');
    await dbPut(STORES.MEDIA, {
      id: nextAvatarId,
      userId: userRecord.id,
      memoryId: null,
      kind: 'avatar',
      blob: compressed,
      mimeType: compressed.type || 'image/webp',
      size: compressed.size,
      width: 320,
      height: 320,
      createdAt: new Date().toISOString()
    });
    if (avatarMediaId) {
      await deleteMediaRecord(avatarMediaId).catch(() => {});
    }
    avatarMediaId = nextAvatarId;
  }

  const updated = {
    ...userRecord,
    name,
    email,
    bio,
    avatarMediaId,
    updatedAt: new Date().toISOString()
  };

  await dbPut(STORES.USERS, updated);
  const publicUser = toPublicUser(updated);
  setState({ currentUser: publicUser });
  emit('profile:changed', publicUser);
  return publicUser;
}
