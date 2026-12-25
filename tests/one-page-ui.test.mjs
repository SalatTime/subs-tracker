import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SUPPORTED_LOCALES, hasTranslation, translate, getDirection } from "../src/i18n/messages.mjs";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../src/app.mjs", import.meta.url), "utf8");

test("one-page shell keeps an 84px side rail and hides bottom tabs", () => {
  assert.match(html, /class="app-shell"/);
  assert.match(html, /class="subscription-sidebar"/);
  assert.match(html, /id="subscriptionsView" class="app-view side-list-view"/);
  assert.match(html, /#bottomNav\{display:none!important\}/);
  assert.match(html, /grid-template-columns:84px minmax\(0,1fr\)/);
});

test("all previous feature areas stay reachable in the one-page scroll", () => {
  for (const id of ["overviewView","subscriptionsView","calendarView","insightsView","calendarGrid","budgetAmount","remindersPanel","exportBackup","googleAccountPanel","editor","form"]) {
    assert.match(html, new RegExp('id="' + id + '"'), id);
  }
});

test("subscription rows select real data and selected detail supports editing and deletion", () => {
  assert.match(app, /function renderSelectedSubscription\(\)/);
  assert.match(app, /function selectSubscription\(id\)/);
  assert.match(app, /function deleteSelectedSubscription\(\)/);
  assert.match(app, /money\(item\.price, item\.currency\)/);
  assert.match(app, /openEditor\(item\)/);
  assert.match(app, /saveSubscriptions\(localStorage, items\.filter/);
});

test("five-day strip is backed by real calendar events and full month remains reachable", () => {
  assert.match(app, /function renderFiveDayCalendar\(\)/);
  assert.match(app, /getEventsForMonth\(items/);
  assert.match(html, /id="calendarFiveDays"/);
  assert.match(html, /id="calendarGrid"/);
  assert.match(html, /id="fullMonthCalendar"/);
});

test("profile photo is cropped to 256px and saved locally, not exported to backup", () => {
  assert.match(app, /const PROFILE_PHOTO_KEY = "lopyra\.profile\.photo\.v1"/);
  assert.match(app, /canvas\.width = side/);
  assert.match(app, /canvas\.height = side/);
  assert.match(app, /localStorage\.setItem\(PROFILE_PHOTO_KEY, photoData\)/);
  assert.match(app, /localStorage\.removeItem\(PROFILE_PHOTO_KEY\)/);
  const exportCode = app.slice(app.indexOf("function downloadBackup()"), app.indexOf('$("exportBackup").addEventListener'));
  assert.match(exportCode, /subscriptions: items/);
  assert.doesNotMatch(exportCode, /PROFILE_PHOTO_KEY|profilePhoto/);
});

test("new interface copy is present in all seven locales", () => {
  const keys = ["greetingHello","greetingGuest","profilePhotoHint","removePhoto","photoSaved","photoRemoved","photoError","selectedSubscription","selectedEmpty","editAction","deleteAction","deleteConfirm","nextFiveDays","fullMonthCalendar","settingsTools"];
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of keys) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
      assert.ok(translate(key, locale).length > 0, locale + " empty " + key);
    }
  }
});


test("Arabic uses RTL while the other supported locales remain LTR", () => {
  assert.equal(getDirection("ar"), "rtl");
  for (const locale of SUPPORTED_LOCALES.filter((value) => value !== "ar")) {
    assert.equal(getDirection(locale), "ltr", locale);
  }
});

test("Android and PWA generated theme colors match the approved navy hero", async () => {
  const workflow = await readFile(new URL("../.github/workflows/android.yml", import.meta.url), "utf8");
  const manifest = await readFile(new URL("../manifest.webmanifest", import.meta.url), "utf8");
  const iconBuilder = await readFile(new URL("../scripts/make-icons.mjs", import.meta.url), "utf8");
  const androidTheme = await readFile(new URL("../scripts/patch-android-theme.py", import.meta.url), "utf8");
  assert.match(html, /<meta name="theme-color" content="#1F3F6E">/);
  assert.match(manifest, /"theme_color": "#1F3F6E"/);
  assert.match(iconBuilder, /const brandDeep = "#1F3F6E"/);
  assert.match(workflow, /--iconBackgroundColor '#1F3F6E' --splashBackgroundColor '#1F3F6E'/);
  assert.match(androidTheme, /"android:statusBarColor": "#1F3F6E"/);
  assert.match(androidTheme, /"android:navigationBarColor": "#1F3F6E"/);
});
