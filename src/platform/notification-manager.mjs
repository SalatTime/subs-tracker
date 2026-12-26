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

export async function checkExactAlarmPermission() {
  if (!isNativeReminderAvailable()) return { exact_alarm: "denied" };
  try {
    return await LocalNotifications.checkExactNotificationSetting();
  } catch {
    return { exact_alarm: "denied" };
  }
}

export async function requestExactAlarmPermission() {
  if (!isNativeReminderAvailable()) return { available: false, exactAlarmGranted: false };
  let status = await checkExactAlarmPermission();
  if (status.exact_alarm !== "granted") {
    status = await LocalNotifications.changeExactNotificationSetting();
  }
  return {
    available: true,
    exactAlarmGranted: status.exact_alarm === "granted",
    exactAlarmStatus: status.exact_alarm
  };
}

export async function requestReminderPermission() {
  if (!isNativeReminderAvailable()) return { available: false, granted: false };
  let permission = await LocalNotifications.checkPermissions();
  if (permission.display !== "granted") {
    permission = await LocalNotifications.requestPermissions();
  }
  if (permission.display !== "granted") {
    return { available: true, granted: false, status: permission.display, exactAlarmGranted: false };
  }

  let exactAlarmGranted = false;
  let exactAlarmStatus = "denied";
  try {
    // Do not open Android's separate exact-alarm settings during first-run setup.
    // The user can opt in later from the existing precise-reminder control.
    const exactAlarm = await checkExactAlarmPermission();
    exactAlarmGranted = exactAlarm.exact_alarm === "granted";
    exactAlarmStatus = exactAlarm.exact_alarm || "denied";
  } catch {
    // Notifications remain available with Android's best-effort delivery timing.
  }
  return {
    available: true,
    granted: true,
    status: permission.display,
    exactAlarmGranted,
    exactAlarmStatus
  };
}

export async function synchronizeReminders(subscriptions, locale, storage = localStorage) {
  if (!isNativeReminderAvailable()) return { available: false, scheduled: 0 };
  if (!areRemindersEnabled(storage)) return { available: true, scheduled: 0 };

  const permission = await LocalNotifications.checkPermissions();
  if (permission.display !== "granted") return { available: true, scheduled: 0, permissionDenied: true };

  const previousIds = readNotificationIds(storage);
  if (previousIds.length) {
    await LocalNotifications.cancel({ notifications: previousIds.map((id) => ({ id })) });
  }

  const notifications = buildReminderNotifications(
    subscriptions, locale, new Date(), getReminderSettings(storage)
  );
  if (notifications.length) {
    await LocalNotifications.schedule({ notifications });
  }
  writeNotificationIds(storage, notifications.map((notification) => notification.id));
  const exactAlarm = await checkExactAlarmPermission();
  return {
    available: true,
    scheduled: notifications.length,
    exactAlarmGranted: exactAlarm.exact_alarm === "granted"
  };
}

export async function enableReminders(subscriptions, locale, storage = localStorage) {
  const permission = await requestReminderPermission();
  if (!permission.granted) return permission;
  storage.setItem(REMINDERS_ENABLED_KEY, "true");
  const result = await synchronizeReminders(subscriptions, locale, storage);
  return { ...result, granted: true, exactAlarmGranted: permission.exactAlarmGranted };
}

export async function sendTestNotification(locale = "en") {
  const permission = await requestReminderPermission();
  if (!permission.granted) return permission;
  await LocalNotifications.schedule({
    notifications: [{
      id: TEST_NOTIFICATION_ID,
      title: translate("reminderTestTitle", locale),
      body: translate("reminderTestBody", locale),
      schedule: { at: new Date(Date.now() + 10000), allowWhileIdle: true }
    }]
  });
  return { ...permission, scheduled: true, exactAlarmGranted: permission.exactAlarmGranted };
}

export async function disableReminders(storage = localStorage) {
  const previousIds = readNotificationIds(storage);
  if (isNativeReminderAvailable() && previousIds.length) {
    await LocalNotifications.cancel({ notifications: previousIds.map((id) => ({ id })) });
  }
  writeNotificationIds(storage, []);
  storage.setItem(REMINDERS_ENABLED_KEY, "false");
  return true;
}
