/**
 * @fileoverview Future Capability Interface Stub: Video Memories & Poster Extraction (No UI).
 */

/**
 * @typedef {Object} VideoMemoryAsset
 * @property {string} id
 * @property {Blob} videoBlob
 * @property {Blob} posterThumbBlob
 * @property {number} durationSeconds
 */

/**
 * Interface stub for video clip validation, poster extraction, and playback.
 */
export const VideoPort = Object.freeze({
  capability: 'video',
  enabled: false,

  /**
   * Validates and prepares a video clip for IndexedDB or cloud storage.
   * @param {File} _file
   * @returns {Promise<{ available: boolean, reason: string, asset?: VideoMemoryAsset }>}
   */
  async processVideoFile(_file) {
    return {
      available: false,
      reason: 'Video memory ingestion is not enabled yet.'
    };
  }
});
