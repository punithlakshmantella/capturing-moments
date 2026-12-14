/**
 * @fileoverview Future Capability Interface Stub: Interactive Maps & Geo-Clustering (No UI).
 */

/**
 * @typedef {Object} MemoryGeoPoint
 * @property {string} memoryId
 * @property {number} lat
 * @property {number} lng
 * @property {string} label
 */

/**
 * Interface stub for geocoding location strings and rendering memory map clusters.
 */
export const MapsPort = Object.freeze({
  capability: 'maps',
  enabled: false,

  /**
   * Resolves a human-entered location string into coordinates when online map services exist.
   * @param {string} _locationText
   * @returns {Promise<{ available: boolean, reason: string, point?: MemoryGeoPoint }>}
   */
  async geocodeLocation(_locationText) {
    return {
      available: false,
      reason: 'Map provider is disabled in strict offline mode.'
    };
  }
});
