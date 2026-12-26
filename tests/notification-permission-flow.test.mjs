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
