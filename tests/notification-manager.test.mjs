import test from "node:test";
import assert from "node:assert/strict";
import {
  REMINDERS_ENABLED_KEY,
  REMINDER_NOTIFICATION_IDS_KEY,
  REMINDER_SETTINGS_KEY,
  checkExactAlarmPermission,
  enableReminders,
  requestExactAlarmPermission,
  requestReminderPermission,
  synchronizeRemindersWithAdapter
} from "../src/platform/notification-manager.mjs";

const subscription = {
  id: "sub-1",
  name: "Music",
  price: 10,
  currency: "USD",
  cycle: "month",
  date: "2027-01-10",
  category: "entertainment"
};

function memoryStorage(extra = {}) {
  const values = new Map(Object.entries({
    [REMINDERS_ENABLED_KEY]: "true",
    [REMINDER_SETTINGS_KEY]: JSON.stringify({ time: "09:00", frequency: 2 }),
    ...extra
  }));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    values
  };
}

function adapter(overrides = {}) {
  const calls = { cancel: [], schedule: [] };
  return {
    calls,
    async checkPermissions() { return { display: "granted" }; },
    async requestPermissions() { return { display: "granted" }; },
    async checkExactNotificationSetting() { return { exact_alarm: "denied" }; },
    async changeExactNotificationSetting() { return { exact_alarm: "denied" }; },
    async cancel(options) { calls.cancel.push(options); },
    async schedule(options) { calls.schedule.push(options); },
    ...overrides
  };
}

test("a denied notification permission schedules nothing", async () => {
  const fake = adapter({ async checkPermissions() { return { display: "denied" }; } });
  const result = await synchronizeRemindersWithAdapter(fake, [subscription], "en", memoryStorage());
  assert.equal(result.permissionDenied, true);
  assert.equal(result.scheduled, 0);
  assert.deepEqual(fake.calls.schedule, []);
});

test("denied exact-alarm access still schedules reminders through the inexact fallback", async () => {
  const fake = adapter();
  const result = await synchronizeRemindersWithAdapter(fake, [subscription], "en", memoryStorage(),
    { now: new Date(2027, 0, 1, 8) });
  assert.ok(result.scheduled > 0);
  assert.equal(result.exactAlarmGranted, false);
  assert.equal(result.exactAlarmStatus, "denied");
  assert.equal(fake.calls.schedule.length, 1);
});

test("granted exact-alarm access is reported without changing the schedule", async () => {
  const fake = adapter({ async checkExactNotificationSetting() { return { exact_alarm: "granted" }; } });
  const result = await synchronizeRemindersWithAdapter(fake, [subscription], "en", memoryStorage(),
    { now: new Date(2027, 0, 1, 8) });
  assert.equal(result.exactAlarmGranted, true);
  assert.equal(result.exactAlarmStatus, "granted");
  assert.ok(result.scheduled > 0);
});

test("previously scheduled notification ids are cancelled before rescheduling", async () => {
  const fake = adapter();
  const storage = memoryStorage({ [REMINDER_NOTIFICATION_IDS_KEY]: JSON.stringify([11, 12]) });
  await synchronizeRemindersWithAdapter(fake, [subscription], "en", storage, { now: new Date(2027, 0, 1, 8) });
  assert.deepEqual(fake.calls.cancel, [{ notifications: [{ id: 11 }, { id: 12 }] }]);
  assert.equal(fake.calls.schedule.length, 1);
});

test("a schedule failure keeps the previous ids so the next sync can retry", async () => {
  const fake = adapter({
    async schedule() {
      throw new Error("scheduler unavailable");
    }
  });
  const storage = memoryStorage({ [REMINDER_NOTIFICATION_IDS_KEY]: JSON.stringify([11]) });
  await assert.rejects(
    synchronizeRemindersWithAdapter(fake, [subscription], "en", storage, { now: new Date(2027, 0, 1, 8) }),
    /scheduler unavailable/
  );
  assert.equal(storage.getItem(REMINDER_NOTIFICATION_IDS_KEY), JSON.stringify([11]));
});

test("a reminder projection failure does not cancel existing notifications", async () => {
  const fake = adapter();
  const storage = memoryStorage({ [REMINDER_NOTIFICATION_IDS_KEY]: JSON.stringify([11]) });
  await assert.rejects(
    synchronizeRemindersWithAdapter(fake, [{ ...subscription, cycle: "fortnight" }], "en", storage,
      { now: new Date(2027, 0, 1, 8) }),
    /Unsupported billing cycle/
  );
  assert.deepEqual(fake.calls.cancel, []);
  assert.equal(storage.getItem(REMINDER_NOTIFICATION_IDS_KEY), JSON.stringify([11]));
});

test("enabling reminders rolls back the enabled flag when scheduling fails", async () => {
  const fake = adapter({
    async schedule() {
      throw new Error("scheduler unavailable");
    }
  });
  const storage = memoryStorage({ [REMINDERS_ENABLED_KEY]: "false" });
  await assert.rejects(
    enableReminders([subscription], "en", storage, fake, { nativeAvailable: true }),
    /scheduler unavailable/
  );
  assert.equal(storage.getItem(REMINDERS_ENABLED_KEY), "false");
});

test("a denied permission leaves reminders disabled", async () => {
  const fake = adapter({
    async checkPermissions() { return { display: "denied" }; },
    async requestPermissions() { return { display: "denied" }; }
  });
  const storage = memoryStorage({ [REMINDERS_ENABLED_KEY]: "false" });
  const result = await enableReminders([subscription], "en", storage, fake, { nativeAvailable: true });
  assert.equal(result.granted, false);
  assert.equal(storage.getItem(REMINDERS_ENABLED_KEY), "false");
});

test("reminders disabled in settings are not scheduled", async () => {
  const fake = adapter();
  const result = await synchronizeRemindersWithAdapter(fake, [subscription], "en",
    memoryStorage({ [REMINDERS_ENABLED_KEY]: "false" }));
  assert.equal(result.scheduled, 0);
  assert.deepEqual(fake.calls.schedule, []);
});

test("non-native environments report reminders as unavailable", async () => {
  const result = await synchronizeRemindersWithAdapter(adapter(), [subscription], "en", memoryStorage(),
    { nativeAvailable: false });
  assert.deepEqual(result, { available: false, scheduled: 0 });
});

test("permission request reports a denied notification display without asking for exact alarms", async () => {
  const fake = adapter({
    async checkPermissions() { return { display: "denied" }; },
    async requestPermissions() { return { display: "denied" }; },
    async changeExactNotificationSetting() { throw new Error("must not be called"); }
  });
  const result = await requestReminderPermission(fake, { nativeAvailable: true });
  assert.equal(result.granted, false);
  assert.equal(result.exactAlarmGranted, false);
});

test("permission request survives an exact-alarm settings failure", async () => {
  const fake = adapter({
    async checkExactNotificationSetting() { throw new Error("unsupported"); }
  });
  const result = await requestReminderPermission(fake, { nativeAvailable: true });
  assert.equal(result.granted, true);
  assert.equal(result.exactAlarmGranted, false);
  assert.equal(result.exactAlarmStatus, "denied");
});

test("exact-alarm request opens settings only when access is denied", async () => {
  let changes = 0;
  const fake = adapter({
    async checkExactNotificationSetting() { return { exact_alarm: "denied" }; },
    async changeExactNotificationSetting() { changes += 1; return { exact_alarm: "granted" }; }
  });
  const result = await requestExactAlarmPermission(fake, { nativeAvailable: true });
  assert.equal(changes, 1);
  assert.equal(result.exactAlarmGranted, true);
});

test("exact-alarm request is a no-op outside native platforms", async () => {
  const result = await requestExactAlarmPermission(adapter(), { nativeAvailable: false });
  assert.deepEqual(result, { available: false, exactAlarmGranted: false });
});

test("exact-alarm status defaults to denied when the plugin cannot answer", async () => {
  const result = await checkExactAlarmPermission(
    adapter({ async checkExactNotificationSetting() { throw new Error("missing"); } }),
    { nativeAvailable: true }
  );
  assert.deepEqual(result, { exact_alarm: "denied" });
});
