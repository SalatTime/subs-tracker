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
