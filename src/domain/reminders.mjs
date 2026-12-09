import { addDays, getBillingOccurrence, getFirstOccurrenceOnOrAfter } from "./calendar.mjs";
import { translate } from "../i18n/messages.mjs";

export const REMINDER_OFFSETS = Object.freeze([7, 3, 1, 0]);
export const DEFAULT_REMINDER_SETTINGS = Object.freeze({ time: "09:00", frequency: 2 });

const FREQUENCY_OFFSETS = Object.freeze({
  1: Object.freeze([0]),
  2: Object.freeze([1, 0]),
  3: Object.freeze([3, 1, 0]),
  4: Object.freeze([7, 3, 1, 0])
});

export function normalizeReminderSettings(input = {}) {
  const time = typeof input.time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(input.time)
    ? input.time
    : DEFAULT_REMINDER_SETTINGS.time;
  const requestedFrequency = Number(input.frequency);
  const frequency = Object.hasOwn(FREQUENCY_OFFSETS, requestedFrequency)
    ? requestedFrequency
    : DEFAULT_REMINDER_SETTINGS.frequency;
  return { time, frequency };
}

function dateAtTime(dateValue, time) {
  const [year, month, day] = dateValue.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  return new Date(year, month - 1, day, hour, minute, 0, 0);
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

export function buildReminderNotifications(
  subscriptions,
  locale = "en",
  now = new Date(),
  settings = DEFAULT_REMINDER_SETTINGS
) {
  const preferences = normalizeReminderSettings(settings);
  const offsets = FREQUENCY_OFFSETS[preferences.frequency];
  const usedIds = new Set();
  const notifications = [];
  const today = now.getFullYear() + "-" +
    String(now.getMonth() + 1).padStart(2, "0") + "-" +
    String(now.getDate()).padStart(2, "0");

  const addTargetReminders = (item, target) => {
    const before = notifications.length;
    for (const days of offsets) {
      const reminderDate = addDays(target.date, -days);
      const at = dateAtTime(reminderDate, preferences.time);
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

    let occurrence = getFirstOccurrenceOnOrAfter(item.date, item.cycle, today);
    let scheduledOccurrences = 0;
    let inspectedOccurrences = 0;
    while (scheduledOccurrences < 3 && inspectedOccurrences < 1200) {
      const date = getBillingOccurrence(item.date, item.cycle, occurrence);
      if (date >= today && addTargetReminders(item, { date, kind: "renewal" })) {
        scheduledOccurrences += 1;
      }
      occurrence += 1;
      inspectedOccurrences += 1;
    }
  }

  return notifications.sort((a, b) => a.schedule.at.getTime() - b.schedule.at.getTime());
}
