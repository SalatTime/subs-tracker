import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { SERVICE_SUGGESTIONS } from "../src/domain/services.mjs";
import { SUPPORTED_LOCALES, hasTranslation } from "../src/i18n/messages.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
const html = read("index.html");
const app = read("src/app.mjs");
const sw = read("sw.js");
const build = read("scripts/build-web.mjs");

const popularIds = [
  "youtube-premium", "netflix", "spotify", "disney-plus",
  "prime-video", "icloud-plus", "google-play", "microsoft-365"
];

test("the add menu opens with recognizable services already rendered", () => {
  const popular = SERVICE_SUGGESTIONS.filter((service) => service.popular);
  assert.deepEqual(popular.map((service) => service.id).sort(), [...popularIds].sort());
  for (const id of popularIds) {
    const service = SERVICE_SUGGESTIONS.find((candidate) => candidate.id === id);
    assert.ok(service, id);
    assert.ok(service.asset, id + " must use a genuine local icon");
  }
  assert.match(html, /id="serviceOptions" class="service-grid" role="group"/);
  assert.doesNotMatch(html, /id="servicePicker"[^>]*hidden/);
  assert.match(app, /renderServiceSuggestions\(\$?\("serviceSearch"\)\.value\)/);
  const openEditor = app.slice(app.indexOf("function openEditor("), app.indexOf("function openEditor(") + 1200);
  assert.ok(openEditor.indexOf('renderServiceSuggestions("")') < openEditor.indexOf("openEditorSheet()"));
  assert.match(app, /serviceIconMarkup\(service, "service-icon"\)/);
  assert.match(app, /data-service-custom/);
  assert.match(app, /translate\("serviceManual", locale\)/);
});

test("every declared service icon is a local shipped asset and precached offline", () => {
  const core = sw.slice(sw.indexOf("const CORE = ["), sw.indexOf("];", sw.indexOf("const CORE = [")));
  for (const service of SERVICE_SUGGESTIONS) {
    if (!service.asset) continue;
    assert.match(service.asset, /^assets\/services\/[a-z0-9-]+\.svg$/, service.id);
    assert.ok(existsSync(path.join(root, service.asset)), service.asset + " is missing");
    assert.ok(core.includes('"./' + service.asset + '"'), service.asset + " is not precached");
  }
  assert.match(build, /cp\(path\.join\(root, "assets"\).*recursive/);
});

test("service icon assets make no network requests or remote references", () => {
  const allowed = [
    "http://www.w3.org/2000/svg",
    "http://www.w3.org/1999/xlink",
    "https://www.w3.org/2000/svg",
    "https://www.w3.org/1999/xlink"
  ];
  for (const service of SERVICE_SUGGESTIONS) {
    if (!service.asset) continue;
    const svg = readFileSync(path.join(root, service.asset), "utf8");
    assert.doesNotMatch(svg, /<image\b|<script\b|@import|url\(\s*['"]?https?:/i, service.asset);
    for (const match of svg.matchAll(/https?:\/\/[^"')\s]+/g)) {
      assert.ok(allowed.some((prefix) => match[0].startsWith(prefix)), service.asset + " remote URL " + match[0]);
    }
  }
});

test("category shortcuts are labelled buttons that filter the local list", () => {
  assert.match(html, /id="categoryCards"/);
  assert.match(html, /id="listFilter"[^>]*hidden/);
  assert.match(html, /id="clearFilter"/);
  assert.match(app, /data-category=/);
  assert.match(app, /aria-label="'/);
  assert.match(app, /categoryFilter = card\.dataset\.category/);
  assert.match(app, /categoryFilter = null;\s*render\(\)/);
});

test("activity screen derives renewal and trial movements from stored subscriptions", () => {
  assert.match(html, /id="insightsView"/);
  assert.match(html, /id="activityTotal"/);
  assert.match(html, /id="activityCount"/);
  assert.match(html, /id="activityList" class="activity-list" role="list"/);
  const activity = app.slice(app.indexOf("function activityEvents()"), app.indexOf("function renderSpendingInsights()"));
  assert.match(activity, /item\.date/);
  assert.match(activity, /item\.trialEndDate/);
  assert.match(activity, /calendarRenewal/);
  assert.match(activity, /calendarTrial/);
  assert.match(activity, /monthlyTotals\(\)/);
});

test("the new activity and directory copy is translated in all six locales", () => {
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of [
      "homeHeadline", "addFromList", "categoryCardsTitle", "categoryServiceCount",
      "categoryServiceCountOne", "subscriptionCountOne", "categoryEmptyTitle",
      "categoryEmptyBody", "serviceDirectory", "serviceChoose", "serviceManual",
      "serviceTrademarkNote", "activityTitle", "activitySubhead", "activityTotalLabel",
      "activityRecentKicker", "activityRecentTitle", "activityEmpty", "navActivity", "filterClear"
    ]) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
    }
  }
});
