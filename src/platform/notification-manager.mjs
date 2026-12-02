import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";
import { buildReminderNotifications } from "../domain/reminders.mjs";

export const REMINDERS_ENABLED_KEY = "lopyra.reminders.enabled.v1";
export const REMINDER_NOTIFICATION_IDS_KEY = "lopyra.reminders.notificationIds.v1";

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

export async function requestReminderPermission() {
  if (!isNativeReminderAvailable()) return { available: false, granted: false };
  let permission = await LocalNotifications.checkPermissions();
  if (permission.display !== "granted") {
    permission = await LocalNotifications.requestPermissions();
  }
  return { available: true, granted: permission.display === "granted", status: permission.display };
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

  const notifications = buildReminderNotifications(subscriptions, locale);
  if (notifications.length) {
    await LocalNotifications.schedule({ notifications });
  }
  writeNotificationIds(storage, notifications.map((notification) => notification.id));
  return { available: true, scheduled: notifications.length };
}

export async function enableReminders(subscriptions, locale, storage = localStorage) {
  const permission = await requestReminderPermission();
  if (!permission.granted) return permission;
  storage.setItem(REMINDERS_ENABLED_KEY, "true");
  const result = await synchronizeReminders(subscriptions, locale, storage);
  return { ...result, granted: true };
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
