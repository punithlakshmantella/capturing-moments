/**
 * @fileoverview Future Capability Interface Stub: Push Notifications & Journaling Reminders (No UI).
 */

/**
 * Interface stub for Service Worker push subscriptions and scheduled reminders.
 */
export const PushNotificationsPort = Object.freeze({
  capability: 'push-notifications',
  enabled: false,

  /**
   * Registers a reminder schedule with the Service Worker notification API.
   * @param {{ hour: number, minute: number, enabled: boolean }} _schedule
   * @returns {Promise<{ available: boolean, reason: string }>}
   */
  async scheduleDailyReminder(_schedule) {
    return {
      available: false,
      reason: 'Push notifications require user permission and a configured notification bridge.'
    };
  }
});
