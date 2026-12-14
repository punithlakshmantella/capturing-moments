/**
 * @fileoverview Future Capability Interface Stub: Calendar Grid & "On This Day" Resurfacing (No UI).
 */

/**
 * Interface stub for calendar-grid aggregation and annual "On This Day" lookups.
 */
export const CalendarPort = Object.freeze({
  capability: 'calendar',
  enabled: false,

  /**
   * Returns memories captured on the same month/day across prior years.
   * @param {string} _monthDay MM-DD
   * @returns {Promise<{ available: boolean, reason: string, items: unknown[] }>}
   */
  async getOnThisDay(_monthDay) {
    return {
      available: false,
      reason: 'Calendar resurfacing module is reserved for a future release.',
      items: []
    };
  }
});
