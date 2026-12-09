import test from "node:test";
import assert from "node:assert/strict";
import { buildReminderNotifications } from "../src/domain/reminders.mjs";

const base = {
  id: "subscription-1", name: "Video", price: 12, currency: "DZD",
  cycle: "month", date: "2027-01-10", category: "entertainment", trialEndDate: null
};

function renewalReminders(settings, now = new Date(2027, 0, 1, 8)) {
  return buildReminderNotifications([base], "en", now, settings)
    .filter((item) => item.extra.date === "2027-01-10");
}

test("default reminder preference sends two alerts: one day before and on the due day", () => {
  const firstRenewal = renewalReminders(undefined);
  assert.deepEqual(firstRenewal.map((item) => item.extra.daysBefore), [1, 0]);
  assert.equal(firstRenewal[0].schedule.at.getHours(), 9);
});

test("four-alert preference preserves the full 7, 3, 1 and 0 day schedule", () => {
  const firstRenewal = renewalReminders({ time: "09:00", frequency: 4 });
  assert.deepEqual(firstRenewal.map((item) => item.extra.daysBefore), [7, 3, 1, 0]);
});

test("custom time and three-alert preference are applied to every alert", () => {
  const firstRenewal = renewalReminders({ time: "18:25", frequency: 3 });
  assert.deepEqual(firstRenewal.map((item) => item.extra.daysBefore), [3, 1, 0]);
  assert.ok(firstRenewal.every((item) =>
    item.schedule.at.getHours() === 18 && item.schedule.at.getMinutes() === 25
  ));
});

test("single-alert preference schedules only the due-day notification", () => {
  const firstRenewal = renewalReminders({ time: "07:30", frequency: 1 });
  assert.deepEqual(firstRenewal.map((item) => item.extra.daysBefore), [0]);
  assert.equal(firstRenewal[0].schedule.at.getHours(), 7);
  assert.equal(firstRenewal[0].schedule.at.getMinutes(), 30);
});

test("free-trial reminders are distinct and notification ids are unique", () => {
  const item = { ...base, trialEndDate: "2027-01-08" };
  const reminders = buildReminderNotifications([item], "ar", new Date(2027, 0, 1, 8));
  assert.ok(reminders.some((notification) => notification.extra.kind === "trial"));
  assert.equal(new Set(reminders.map((notification) => notification.id)).size, reminders.length);
  assert.ok(reminders.every((notification) => notification.title.length > 0 && notification.body.length > 0));
});

test("past reminders are not scheduled", () => {
  const reminders = buildReminderNotifications([base], "en", new Date(2027, 0, 10, 10));
  assert.ok(reminders.every((notification) => notification.schedule.at > new Date(2027, 0, 10, 10)));
});

test("overdue renewal dates advance to the next future billing reminders", () => {
  const item = { ...base, date: "2027-01-10" };
  const reminders = buildReminderNotifications([item], "en", new Date(2027, 1, 12, 10));
  assert.ok(reminders.length > 0);
  assert.ok(reminders.every((notification) => notification.extra.date > "2027-02-12"));
  assert.equal(reminders[0].extra.date, "2027-03-10");
});

test("reminders cross a year boundary without losing the first January alert", () => {
  const item = { ...base, date: "2027-01-02" };
  const reminders = buildReminderNotifications([item], "en", new Date(2026, 11, 30, 8), { time: "09:00", frequency: 2 });
  const january = reminders.filter((notification) => notification.extra.date === "2027-01-02");
  assert.deepEqual(january.map((notification) => notification.extra.daysBefore), [1, 0]);
  assert.equal(january[0].schedule.at.getFullYear(), 2027);
  assert.equal(january[0].schedule.at.getMonth(), 0);
});

test("a monthly renewal on the 31st clamps to leap-day February", () => {
  const item = { ...base, date: "2028-01-31" };
  const reminders = buildReminderNotifications([item], "en", new Date(2028, 0, 31, 10), { time: "09:00", frequency: 1 });
  assert.ok(reminders.some((notification) => notification.extra.date === "2028-02-29"));
  assert.ok(reminders.every((notification) => notification.schedule.at > new Date(2028, 0, 31, 10)));
});

test("a reminder exactly at the current minute is not scheduled in the past", () => {
  const now = new Date(2027, 0, 10, 9, 0, 0, 0);
  const reminders = buildReminderNotifications([base], "en", now, { time: "09:00", frequency: 1 });
  assert.ok(reminders.every((notification) => notification.schedule.at.getTime() > now.getTime()));
  assert.ok(!reminders.some((notification) => notification.extra.date === "2027-01-10"));
});

test("a trial ending earlier today no longer emits trial alerts but renewals continue", () => {
  const item = { ...base, trialEndDate: "2027-01-10" };
  const reminders = buildReminderNotifications([item], "en", new Date(2027, 0, 10, 10), { time: "09:00", frequency: 2 });
  assert.ok(!reminders.some((notification) => notification.extra.kind === "trial"));
  assert.ok(reminders.some((notification) => notification.extra.kind === "renewal"));
});

test("weekly renewals schedule across a year boundary and remain unique", () => {
  const item = { ...base, cycle: "week", date: "2026-12-28" };
  const reminders = buildReminderNotifications([item], "en", new Date(2026, 11, 29, 8), { time: "09:00", frequency: 2 });
  assert.ok(reminders.length > 0);
  assert.ok(reminders.some((notification) => notification.extra.date.startsWith("2027-01")));
  assert.equal(new Set(reminders.map((notification) => notification.id)).size, reminders.length);
});

test("an empty subscription list produces no notifications", () => {
  assert.deepEqual(buildReminderNotifications([], "ar", new Date(2027, 0, 1, 8)), []);
});

test("old weekly start dates still schedule the next future renewals", () => {
  const item = { ...base, id: "legacy-weekly", cycle: "week", date: "1990-01-01" };
  const reminders = buildReminderNotifications([item], "en", new Date(2026, 11, 1, 8));
  assert.ok(reminders.length > 0);
  assert.ok(reminders.every((notification) => notification.extra.date > "2026-12-01"));
  assert.equal(reminders[0].extra.date, "2026-12-07");
  assert.equal(new Set(reminders.map((notification) => notification.id)).size, reminders.length);
});
