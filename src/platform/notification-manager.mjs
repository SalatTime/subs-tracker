import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { buildReminderNotifications, DEFAULT_REMINDER_SETTINGS, normalizeReminderSettings } from "../domain/reminders.mjs";
import { translate } from "../i18n/messages.mjs";

export const REMINDERS_ENABLED_KEY = "lopyra.reminders.enabled.v1";
export const REMINDER_NOTIFICATION_IDS_KEY = "lopyra.reminders.notificationIds.v1";
export const REMINDER_SETTINGS_KEY = "lopyra.reminders.settings.v1";
const TEST_NOTIFICATION_ID = 2147483647;

function readNotificationIds(storage) {
  try {
    const value = JSON.parse(storage.getItem(REMINDER_NOTIFICATION_IDS_KEY) || "[]");
    return Array.isArray(value) ? value.filter(Number.isInteger) : [];
  } catch {
    return [];
  }
}

function writeNotificationIds(storage, ids) {
  storage.setItem(REMINDER_NOTIFICATION_IDS_KEY, JSON.stringify(ids));
}

export function getReminderSettings(storage = localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(REMINDER_SETTINGS_KEY) || "null");
    return normalizeReminderSettings(raw || DEFAULT_REMINDER_SETTINGS);
  } catch {
    return { ...DEFAULT_REMINDER_SETTINGS };
  }
}

export function saveReminderSettings(settings, storage = localStorage) {
  if (!settings || typeof settings.time !== "string" ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(settings.time) ||
      ![1, 2, 3, 4].includes(Number(settings.frequency))) {
    throw new TypeError("Invalid reminder preferences.");
  }
  const normalized = normalizeReminderSettings(settings);
  storage.setItem(REMINDER_SETTINGS_KEY, JSON.stringify(normalized));
  return normalized;
}

export function isNativeReminderAvailable() {
  return Capacitor.isNativePlatform();
}

export function areRemindersEnabled(storage = localStorage) {
  try {
    return storage.getItem(REMINDERS_ENABLED_KEY) === "true";
  } catch {
    return false;
  }
}

export async function checkExactAlarmPermission(
  notifications = LocalNotifications,
  { nativeAvailable = isNativeReminderAvailable() } = {}
) {
  if (!nativeAvailable) return { exact_alarm: "denied" };
  try {
    return await notifications.checkExactNotificationSetting();
  } catch {
    return { exact_alarm: "denied" };
  }
}

export async function requestExactAlarmPermission(
  notifications = LocalNotifications,
  { nativeAvailable = isNativeReminderAvailable() } = {}
) {
  if (!nativeAvailable) return { available: false, exactAlarmGranted: false };
  let status = await checkExactAlarmPermission(notifications, { nativeAvailable });
  if (status.exact_alarm !== "granted") {
    status = await notifications.changeExactNotificationSetting();
  }
  return {
    available: true,
    exactAlarmGranted: status.exact_alarm === "granted",
    exactAlarmStatus: status.exact_alarm
  };
}

export async function requestReminderPermission(
  notifications = LocalNotifications,
  { nativeAvailable = isNativeReminderAvailable() } = {}
) {
  if (!nativeAvailable) return { available: false, granted: false };
  let permission = await notifications.checkPermissions();
  if (permission.display !== "granted") {
    permission = await notifications.requestPermissions();
  }
  if (permission.display !== "granted") {
    return { available: true, granted: false, status: permission.display, exactAlarmGranted: false };
  }

  let exactAlarmGranted = false;
  let exactAlarmStatus = "denied";
  try {
    const exactAlarm = await requestExactAlarmPermission(notifications, { nativeAvailable });
    exactAlarmGranted = exactAlarm.exactAlarmGranted;
    exactAlarmStatus = exactAlarm.exactAlarmStatus || "denied";
  } catch {
    // Keep best-effort notifications available if exact timing is declined or unavailable.
  }
  return {
    available: true,
    granted: true,
    status: permission.display,
    exactAlarmGranted,
    exactAlarmStatus
  };
}

/**
 * Schedules reminders with an injectable notifications adapter.
 * Exact-alarm permission is never a prerequisite: when Android denies it the pinned
 * plugin falls back to an inexact alarm, so reminders still schedule but may drift.
 */
export async function synchronizeRemindersWithAdapter(
  notifications,
  subscriptions,
  locale,
  storage = localStorage,
  { nativeAvailable = true, now = new Date() } = {}
) {
  if (!nativeAvailable) return { available: false, scheduled: 0 };
  if (!areRemindersEnabled(storage)) return { available: true, scheduled: 0 };

  const permission = await notifications.checkPermissions();
  if (permission.display !== "granted") return { available: true, scheduled: 0, permissionDenied: true };

  const notificationsToSchedule = buildReminderNotifications(
    subscriptions, locale, now, getReminderSettings(storage)
  );
  const previousIds = readNotificationIds(storage);
  if (previousIds.length) {
    await notifications.cancel({ notifications: previousIds.map((id) => ({ id })) });
  }

  if (notificationsToSchedule.length) {
    await notifications.schedule({ notifications: notificationsToSchedule });
  }
  writeNotificationIds(storage, notificationsToSchedule.map((notification) => notification.id));
  const exactAlarm = await checkExactAlarmPermission(notifications, { nativeAvailable });
  return {
    available: true,
    scheduled: notificationsToSchedule.length,
    exactAlarmGranted: exactAlarm.exact_alarm === "granted",
    exactAlarmStatus: exactAlarm.exact_alarm || "denied"
  };
}

export async function synchronizeReminders(subscriptions, locale, storage = localStorage) {
  return synchronizeRemindersWithAdapter(LocalNotifications, subscriptions, locale, storage, {
    nativeAvailable: isNativeReminderAvailable()
  });
}

export async function enableReminders(
  subscriptions, locale, storage = localStorage, notifications = LocalNotifications,
  { nativeAvailable = isNativeReminderAvailable() } = {}
) {
  const permission = await requestReminderPermission(notifications, { nativeAvailable });
  if (!permission.granted) return permission;
  storage.setItem(REMINDERS_ENABLED_KEY, "true");
  try {
    const result = await synchronizeRemindersWithAdapter(notifications, subscriptions, locale, storage, { nativeAvailable });
    return { ...result, granted: true, exactAlarmGranted: permission.exactAlarmGranted };
  } catch (error) {
    try { storage.setItem(REMINDERS_ENABLED_KEY, "false"); } catch {}
    throw error;
  }
}

export async function sendTestNotification(locale = "en", notifications = LocalNotifications) {
  const permission = await requestReminderPermission(notifications);
  if (!permission.granted) return permission;
  await notifications.schedule({
    notifications: [{
      id: TEST_NOTIFICATION_ID,
      title: translate("reminderTestTitle", locale),
      body: translate("reminderTestBody", locale),
      schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true }
    }]
  });
  return { ...permission, scheduled: true, exactAlarmGranted: permission.exactAlarmGranted };
}

export async function disableReminders(storage = localStorage, notifications = LocalNotifications) {
  const previousIds = readNotificationIds(storage);
  if (isNativeReminderAvailable() && previousIds.length) {
    await notifications.cancel({ notifications: previousIds.map((id) => ({ id })) });
  }
  writeNotificationIds(storage, []);
  storage.setItem(REMINDERS_ENABLED_KEY, "false");
  return true;
}
