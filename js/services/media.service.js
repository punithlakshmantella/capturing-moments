/**
 * @fileoverview Media validation, canvas compression, thumbnail generation,
 * and IndexedDB blob storage service.
 */

import { STORES, dbPut, dbGet, dbDelete } from '../db/indexeddb.js';
import { validateImageFile } from '../utils/validate.js';

const MAX_FULL_DIM = 1920;
const MAX_THUMB_DIM = 480;
const FULL_QUALITY = 0.86;
const THUMB_QUALITY = 0.78;

/** @type {Map<string, string>} */
const objectUrlCache = new Map();

/**
 * Generates a unique media ID.
 * @param {string} prefix
 * @returns {string}
 */
export function generateId(prefix = 'id') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Loads an image File/Blob into an HTMLImageElement for canvas processing.
 * @param {Blob} file
 * @returns {Promise<HTMLImageElement>}
 */
function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const tempUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(tempUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(tempUrl);
      reject(new Error('Unable to decode image file.'));
    };
    img.src = tempUrl;
  });
}

/**
 * Renders an image scaled to fit within maxDimension onto a canvas and exports a compressed Blob.
 * @param {HTMLImageElement} img
 * @param {number} maxDimension
 * @param {number} quality
 * @returns {Promise<{ blob: Blob, width: number, height: number, mimeType: string }>}
 */
function resizeToBlob(img, maxDimension, quality) {
  return new Promise((resolve, reject) => {
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDimension / Math.max(srcW, srcH, 1));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas 2D context unavailable.'));
      return;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, width, height);

    const preferredMime = 'image/webp';
    canvas.toBlob(
      (webpBlob) => {
        if (webpBlob && webpBlob.type === preferredMime) {
          resolve({ blob: webpBlob, width, height, mimeType: preferredMime });
          return;
        }
        canvas.toBlob(
          (jpegBlob) => {
            if (!jpegBlob) {
              reject(new Error('Image compression failed.'));
              return;
            }
            resolve({ blob: jpegBlob, width, height, mimeType: jpegBlob.type || 'image/jpeg' });
          },
          'image/jpeg',
          quality
        );
      },
      preferredMime,
      quality
    );
  });
}

/**
 * Validates, compresses, generates a thumbnail, and stores both in IndexedDB media store.
 * @param {File} file
 * @param {{ userId: string, memoryId: string }} owner
 * @returns {Promise<{ mediaId: string, thumbId: string, width: number, height: number, mimeType: string, fileSize: number }>}
 */
export async function processAndStoreMemoryImage(file, { userId, memoryId }) {
  const check = validateImageFile(file);
  if (!check.valid) {
    throw new Error(check.errorKey || 'validation.invalidImageType');
  }

  const img = await loadImageElement(file);
  const full = await resizeToBlob(img, MAX_FULL_DIM, FULL_QUALITY);
  const thumb = await resizeToBlob(img, MAX_THUMB_DIM, THUMB_QUALITY);

  const now = new Date().toISOString();
  const mediaId = generateId('med');
  const thumbId = generateId('thm');

  await dbPut(STORES.MEDIA, {
    id: mediaId,
    userId,
    memoryId,
    kind: 'full',
    blob: full.blob,
    mimeType: full.mimeType,
    size: full.blob.size,
    width: full.width,
    height: full.height,
    createdAt: now
  });

  try {
    await dbPut(STORES.MEDIA, {
      id: thumbId,
      userId,
      memoryId,
      kind: 'thumb',
      blob: thumb.blob,
      mimeType: thumb.mimeType,
      size: thumb.blob.size,
      width: thumb.width,
      height: thumb.height,
      createdAt: now
    });
  } catch (err) {
    await dbDelete(STORES.MEDIA, mediaId).catch(() => {});
    throw err;
  }

  return {
    mediaId,
    thumbId,
    width: full.width,
    height: full.height,
    mimeType: full.mimeType,
    fileSize: full.blob.size
  };
}

/**
 * Retrieves a media record from IndexedDB.
 * @param {string} mediaId
 * @returns {Promise<{ id: string, blob: Blob, mimeType: string, size: number, width: number, height: number } | undefined>}
 */
export function getMediaRecord(mediaId) {
  return dbGet(STORES.MEDIA, mediaId);
}

/**
 * Returns a cached Object URL for a stored media blob.
 * @param {string} mediaId
 * @returns {Promise<string | null>}
 */
export async function getMediaObjectUrl(mediaId) {
  if (!mediaId) return null;
  if (objectUrlCache.has(mediaId)) {
    return objectUrlCache.get(mediaId);
  }
  const record = await getMediaRecord(mediaId);
  if (!record || !(record.blob instanceof Blob)) return null;

  const url = URL.createObjectURL(record.blob);
  objectUrlCache.set(mediaId, url);
  return url;
}

/**
 * Revokes and removes a cached Object URL.
 * @param {string} mediaId
 */
export function revokeMediaObjectUrl(mediaId) {
  if (!mediaId) return;
  const cached = objectUrlCache.get(mediaId);
  if (cached) {
    URL.revokeObjectURL(cached);
    objectUrlCache.delete(mediaId);
  }
}

/**
 * Revokes all cached Object URLs (used on clear/reset).
 */
export function revokeAllMediaUrls() {
  for (const url of objectUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  objectUrlCache.clear();
}

/**
 * Deletes a media record and revokes its cached URL.
 * @param {string} mediaId
 */
export async function deleteMediaRecord(mediaId) {
  if (!mediaId) return;
  revokeMediaObjectUrl(mediaId);
  await dbDelete(STORES.MEDIA, mediaId);
}

/**
 * Stores a generic image blob (e.g., user avatar or imported media) and returns its ID.
 * @param {Blob} blob
 * @param {{ userId: string, memoryId?: string | null, kind: 'full'|'thumb'|'avatar', width?: number, height?: number }} meta
 * @returns {Promise<string>}
 */
export async function storeMediaBlob(blob, meta) {
  const id = generateId(meta.kind === 'thumb' ? 'thm' : meta.kind === 'avatar' ? 'ava' : 'med');
  await dbPut(STORES.MEDIA, {
    id,
    userId: meta.userId,
    memoryId: meta.memoryId || null,
    kind: meta.kind,
    blob,
    mimeType: blob.type || 'image/webp',
    size: blob.size,
    width: meta.width || 0,
    height: meta.height || 0,
    createdAt: new Date().toISOString()
  });
  return id;
}
