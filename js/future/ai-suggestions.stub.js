/**
 * @fileoverview Future Capability Interface Stub: AI Suggestions (No UI).
 * Defines the contract for caption generation, auto-tagging, and journal reflection prompts.
 */

/**
 * @typedef {Object} AISuggestionResult
 * @property {string[]} suggestedTags
 * @property {string} suggestedCaption
 * @property {string[]} reflectionPrompts
 */

/**
 * Interface stub for AI memory enrichment.
 */
export const AISuggestionsPort = Object.freeze({
  capability: 'ai-suggestions',
  enabled: false,

  /**
   * Analyzes a memory image blob and optional metadata to suggest tags and captions.
   * @param {{ imageBlob: Blob, title?: string, date?: string }} _input
   * @returns {Promise<{ available: boolean, reason: string, result?: AISuggestionResult }>}
   */
  async suggestMemoryEnrichment(_input) {
    return {
      available: false,
      reason: 'AI suggestion provider is not configured in offline-only mode.'
    };
  },

  /**
   * Generates personalized diary reflection prompts from recent moods and themes.
   * @param {{ recentMoods: string[], language: 'en'|'hi' }} _context
   * @returns {Promise<{ available: boolean, reason: string, prompts?: string[] }>}
   */
  async getReflectionPrompts(_context) {
    return {
      available: false,
      reason: 'AI reflection prompt provider is not configured.'
    };
  }
});
