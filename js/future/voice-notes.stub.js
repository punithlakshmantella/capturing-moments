/**
 * @fileoverview Future Capability Interface Stub: Voice Notes & Audio Attachments (No UI).
 */

/**
 * @typedef {Object} VoiceNoteAttachment
 * @property {string} id
 * @property {Blob} audioBlob
 * @property {number} durationSeconds
 * @property {string} [transcript]
 */

/**
 * Interface stub for attaching spoken reflections to memories or diary entries.
 */
export const VoiceNotesPort = Object.freeze({
  capability: 'voice-notes',
  enabled: false,

  /**
   * Checks whether MediaRecorder audio capture is ready and configured.
   * @returns {Promise<{ available: boolean, reason: string }>}
   */
  async isRecorderConfigured() {
    return {
      available: false,
      reason: 'Voice note storage and waveform player are scheduled for a future release.'
    };
  }
});
