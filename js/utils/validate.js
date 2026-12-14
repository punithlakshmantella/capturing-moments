/**
 * @fileoverview Validation helpers for uploads, forms, and JSON imports.
 */

export const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif'
]);

export const MAX_IMAGE_FILE_BYTES = 15 * 1024 * 1024; // 15 MB raw upload limit
export const MAX_AVATAR_FILE_BYTES = 5 * 1024 * 1024; // 5 MB avatar limit

/**
 * Validates an uploaded image file for MIME type and file size.
 * @param {File} file
 * @param {number} [maxBytes=MAX_IMAGE_FILE_BYTES]
 * @returns {{ valid: boolean, errorKey?: string }}
 */
export function validateImageFile(file, maxBytes = MAX_IMAGE_FILE_BYTES) {
  if (!(file instanceof File)) {
    return { valid: false, errorKey: 'validation.fileRequired' };
  }
  if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
    return { valid: false, errorKey: 'validation.invalidImageType' };
  }
  if (file.size <= 0) {
    return { valid: false, errorKey: 'validation.emptyFile' };
  }
  if (file.size > maxBytes) {
    return { valid: false, errorKey: 'validation.fileTooLarge' };
  }
  return { valid: true };
}

/**
 * Validates an email address format.
 * @param {string} email
 * @returns {boolean}
 */
export function isValidEmail(email) {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

/**
 * Validates an imported MomentCapture JSON backup envelope.
 * @param {unknown} payload
 * @returns {{ valid: boolean, reason?: string }}
 */
export function validateImportPayload(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { valid: false, reason: 'Invalid JSON root object.' };
  }
  if (payload.app !== 'MomentCapture' || payload.schemaVersion !== 1) {
    return { valid: false, reason: 'Unsupported backup format or schema version.' };
  }
  if (payload.scope !== 'all' && payload.scope !== 'diary') {
    return { valid: false, reason: 'Invalid backup scope.' };
  }
  if (payload.memories !== undefined && !Array.isArray(payload.memories)) {
    return { valid: false, reason: 'Corrupted memories list.' };
  }
  if (payload.diary !== undefined && !Array.isArray(payload.diary)) {
    return { valid: false, reason: 'Corrupted diary list.' };
  }
  return { valid: true };
}

/**
 * Validates every field of a memory add/edit submission.
 * @param {Object} data
 * @param {boolean} data.hasImage
 * @param {string} data.title
 * @param {string} data.description
 * @param {string} data.date
 * @param {string} data.time
 * @param {string} data.location
 * @param {string} data.mood
 * @param {string} data.weather
 * @param {string} data.category
 * @param {string[]} data.tags
 * @param {{ moods: Set<string>, weathers: Set<string>, categories: Set<string> }} allowed
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateMemoryInput(data, allowed) {
  /** @type {Record<string, string>} */
  const errors = {};

  if (!data.hasImage) {
    errors.image = 'validation.fileRequired';
  }
  if (!data.title || data.title.length < 1 || data.title.length > 120) {
    errors.title = 'validation.titleLength';
  }
  if (data.description && data.description.length > 2000) {
    errors.description = 'validation.descriptionLength';
  }
  if (!data.date || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
    errors.date = 'validation.dateRequired';
  }
  if (!data.time || !/^\d{2}:\d{2}$/.test(data.time)) {
    errors.time = 'validation.timeRequired';
  }
  if (data.location && data.location.length > 120) {
    errors.location = 'validation.locationLength';
  }
  if (!allowed.moods.has(data.mood)) {
    errors.mood = 'validation.moodRequired';
  }
  if (!allowed.weathers.has(data.weather)) {
    errors.weather = 'validation.weatherRequired';
  }
  if (!allowed.categories.has(data.category)) {
    errors.category = 'validation.categoryRequired';
  }
  if (Array.isArray(data.tags) && data.tags.length > 10) {
    errors.tags = 'validation.tooManyTags';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}

/**
 * Validates a diary entry submission.
 * @param {{ title: string, plainText: string, charCount: number, mood: string, emoji: string, date: string }} data
 * @param {Set<string>} allowedMoods
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateDiaryInput(data, allowedMoods) {
  /** @type {Record<string, string>} */
  const errors = {};

  if (!data.title || data.title.length < 1 || data.title.length > 140) {
    errors.title = 'validation.diaryTitleLength';
  }
  if (!data.plainText || data.charCount < 1) {
    errors.content = 'validation.diaryContentRequired';
  } else if (data.charCount > 10000) {
    errors.content = 'validation.diaryContentTooLong';
  }
  if (!data.date || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
    errors.date = 'validation.dateRequired';
  }
  if (!allowedMoods.has(data.mood)) {
    errors.mood = 'validation.moodRequired';
  }
  if (!data.emoji) {
    errors.emoji = 'validation.emojiRequired';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors
  };
}
