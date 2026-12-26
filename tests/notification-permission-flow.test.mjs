import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("first notification opt-in does not open exact-alarm settings automatically", async () => {
  const source = await readFile(new URL("../src/platform/notification-manager.mjs", import.meta.url), "utf8");
  const start = source.indexOf("export async function requestReminderPermission()");
  assert.notEqual(start, -1);
  const end = source.indexOf("\n}", start);
  assert.notEqual(end, -1);
  const body = source.slice(start, end);
  assert.match(body, /LocalNotifications\.requestPermissions\(\)/);
  assert.match(body, /checkExactAlarmPermission\(\)/);
  assert.doesNotMatch(body, /requestExactAlarmPermission\(/);
});

test("notification first-run prompt is independent from the general welcome completion flag", async () => {
  const app = await readFile(new URL("../src/app.mjs", import.meta.url), "utf8");
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.match(app, /REMINDER_ONBOARDING_KEY = "lopyra\.reminder\.onboarding\.completed\.v1"/);
  assert.match(app, /showFirstRunReminderPrompt\(\);/);
  assert.match(app, /reminderOnboardingLater.*addEventListener/s);
  assert.match(app, /reminderOnboardingEnable.*addEventListener/s);
  assert.match(html, /id="reminderOnboardingDialog"/);
  assert.match(html, /id="reminderOnboardingLater"/);
});
