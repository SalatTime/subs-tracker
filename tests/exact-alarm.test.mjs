import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");

test("the manifest requests user-grantable SCHEDULE_EXACT_ALARM, never restricted USE_EXACT_ALARM", async () => {
  const patcher = await readFile(path.join(root, "scripts", "patch-android-manifest.py"), "utf8");
  assert.match(patcher, /SCHEDULE_EXACT_ALARM/);
  assert.doesNotMatch(patcher, /USE_EXACT_ALARM/);
});

test("the pinned local-notifications plugin degrades to an inexact alarm when access is denied", async (t) => {
  const manager = path.join(root, "node_modules", "@capacitor", "local-notifications", "android", "src",
    "main", "java", "com", "capacitorjs", "plugins", "localnotifications", "LocalNotificationManager.java");
  if (!existsSync(manager)) {
    t.skip("node_modules is not installed");
    return;
  }
  const source = await readFile(manager, "utf8");
  assert.match(source, /canScheduleExactAlarms\(\)/);
  assert.match(source, /setAndAllowWhileIdle\(/);
  assert.match(source, /setExactAndAllowWhileIdle\(/);
});

test("reminders ask for notification permission before exact-alarm access", async () => {
  const source = await readFile(path.join(root, "src", "platform", "notification-manager.mjs"), "utf8");
  const permissionIndex = source.indexOf("permission = await notifications.requestPermissions()");
  const exactIndex = source.indexOf("const exactAlarm = await requestExactAlarmPermission");
  assert.ok(permissionIndex > 0);
  assert.ok(exactIndex > permissionIndex);
});

test("scheduled reminders opt into allowWhileIdle for both exact and inexact delivery", async () => {
  const source = await readFile(path.join(root, "src", "domain", "reminders.mjs"), "utf8");
  assert.match(source, /allowWhileIdle:\s*true/);
});
