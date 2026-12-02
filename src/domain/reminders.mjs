import { addDays, getBillingOccurrence } from "./calendar.mjs";
import { translate } from "../i18n/messages.mjs";

export const REMINDER_OFFSETS = Object.freeze([7, 3, 1, 0]);

function dateAtNine(dateValue) {
  const [year, month, day] = dateValue.split("-").map(Number);
  return new Date(year, month - 1, day, 9, 0, 0, 0);
}

function notificationId(value, used) {
  let hash = 2166136261;
  for (const character of value) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  let id = (hash >>> 0) & 0x7fffffff;
  if (id === 0) id = 1;
  while (used.has(id)) id = id === 0x7fffffff ? 1 : id + 1;
  used.add(id);
  return id;
}

function interpolate(template, values) {
  return Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll("{" + key + "}", String(value)),
    template
  );
}

export function buildReminderNotifications(subscriptions, locale = "en", now = new Date()) {
  const usedIds = new Set();
  const notifications = [];
  const today = now.getFullYear() + "-" +
    String(now.getMonth() + 1).padStart(2, "0") + "-" +
    String(now.getDate()).padStart(2, "0");

  const addTargetReminders = (item, target) => {
    const before = notifications.length;
    for (const days of REMINDER_OFFSETS) {
      const reminderDate = addDays(target.date, -days);
      const at = dateAtNine(reminderDate);
      if (at.getTime() <= now.getTime()) continue;

      const kindKey = target.kind === "trial" ? "reminderTrial" : "reminderRenewal";
      const timeKey = days === 0 ? "reminderToday" : "reminderInDays";
      const body = interpolate(translate(timeKey, locale), {
        name: item.name,
        days,
        event: translate(kindKey, locale)
      });
      const key = [item.id, target.kind, target.date, days].join(":");
      notifications.push({
        id: notificationId(key, usedIds),
        title: translate("reminderTitle", locale),
        body,
        schedule: { at, allowWhileIdle: true },
        extra: { subscriptionId: item.id, kind: target.kind, date: target.date, daysBefore: days }
      });
    }
    return notifications.length > before;
  };

  for (const item of subscriptions) {
    if (item.trialEndDate && item.trialEndDate >= today) {
      addTargetReminders(item, { date: item.trialEndDate, kind: "trial" });
    }

    let occurrence = 0;
    let scheduledOccurrences = 0;
    while (scheduledOccurrences < 3 && occurrence < 1200) {
      const date = getBillingOccurrence(item.date, item.cycle, occurrence);
      if (date >= today && addTargetReminders(item, { date, kind: "renewal" })) {
        scheduledOccurrences += 1;
      }
      occurrence += 1;
    }
  }

  return notifications.sort((a, b) => a.schedule.at.getTime() - b.schedule.at.getTime());
}
