/**
 * @fileoverview Future Capability Interface Stub: Face Recognition & Person Clustering (No UI).
 */

/**
 * @typedef {Object} DetectedFaceRegion
 * @property {string} personId
 * @property {{ x: number, y: number, width: number, height: number }} box
 * @property {number} confidence
 */

/**
 * Interface stub for privacy-preserving on-device or cloud face indexing.
 */
export const FaceRecognitionPort = Object.freeze({
  capability: 'face-recognition',
  enabled: false,

  /**
   * Detects face bounding boxes and clusters people across stored memories.
   * @param {Blob} _imageBlob
   * @returns {Promise<{ available: boolean, reason: string, faces: DetectedFaceRegion[] }>}
   */
  async detectFaces(_imageBlob) {
    return {
      available: false,
      reason: 'Face recognition model is not loaded.',
      faces: []
    };
  }
});
