import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseThemeTokens } from "../scripts/a11y-audit.mjs";
import { SUPPORTED_LOCALES, translate, hasTranslation } from "../src/i18n/messages.mjs";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../src/app.mjs", import.meta.url), "utf8");

test("the primary screen is a layered Pocket Atlas map, not an orbit dashboard", () => {
  assert.match(html, /class="summary orbit-hero atlas-map"/);
  assert.match(html, /class="atlas-map-head"/);
  assert.match(html, /class="atlas-map-frame"/);
  assert.match(html, /class="atlas-contours"/);
  assert.match(html, /class="atlas-graticule"/);
  assert.match(html, /class="atlas-compass"/);
  assert.match(html, /id="atlasMap"/);
  assert.match(html, /class="atlas-next-port"/);
  assert.match(html, /id="monthly"/);
  assert.match(html, /id="next"/);
});

test("the effective theme is parchment, forest ink, brass and terracotta", () => {
  const { light, dark } = parseThemeTokens(html);
  assert.equal(light.bg, "#f2e8d6");
  assert.equal(light.paper, "#f2e8d6");
  assert.equal(light.accent, "#23523f");
  assert.equal(light["hero-a"], "#16352c");
  assert.equal(dark.bg, "#0e1714");
  assert.equal(dark.accent, "#e0b96c");
  assert.equal(dark["hero-a"], "#0b1915");
  assert.equal(light["atlas-brass"], "#b8862f");
  assert.equal(light["atlas-terracotta"], "#b4552d");
});

test("subscriptions render as map markers with destination numbers", () => {
  const render = app.slice(app.indexOf("function renderFinancialOrbit()"), app.indexOf("function render()"));
  assert.match(render, /slice\(0, 4\)/);
  assert.match(render, /className = "atlas-marker"/);
  assert.match(render, /dataset\.destination/);
  assert.match(render, /name\.textContent = item\.name/);
  assert.match(render, /amount\.textContent = money\(item\.price, item\.currency\)/);
  assert.doesNotMatch(render, /innerHTML|fetch\(|XMLHttpRequest|localStorage/);
});

test("the atlas layer stays local, RTL-aware and reduced-motion safe", () => {
  const atlasCss = html.slice(html.indexOf("/* Pocket Atlas"), html.indexOf("</style>", html.indexOf("/* Pocket Atlas")));
  assert.doesNotMatch(atlasCss, /url\(|https?:\/\//i);
  assert.match(atlasCss, /\[dir="rtl"\] \.orbit-center/);
  assert.match(atlasCss, /inset-inline-start/);
  assert.match(atlasCss, /prefers-reduced-motion:no-preference/);
  assert.match(atlasCss, /prefers-reduced-motion:reduce/);
  assert.match(atlasCss, /@media\(max-width:360px\)/);
});

test("Pocket Atlas copy is present and genuinely translated in all six locales", () => {
  const keys = [
    "atlasKicker", "atlasSubtitle", "atlasMapLabel", "atlasAddHint", "atlasNextHint",
    "atlasSpendKicker", "atlasRouteKicker", "atlasRouteNote", "atlasReminderKicker",
    "atlasListKicker", "atlasListSubtitle", "atlasCalendarKicker", "atlasCalendarSubtitle",
    "atlasInsightsKicker", "atlasInsightsSubtitle", "atlasPlateLabel", "atlasScaleLabel",
    "listTitle", "calendarPageTitle", "insightsPageTitle", "navAtlas"
  ];
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of keys) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
      assert.ok(translate(key, locale).length > 0, locale + " empty " + key);
    }
  }
  for (const locale of ["ar", "fr", "es", "de", "pt"]) {
    for (const key of ["atlasKicker", "atlasSubtitle", "atlasRouteNote", "listTitle", "calendarPageTitle", "insightsPageTitle"]) {
      assert.notEqual(translate(key, locale), translate(key, "en"), locale + " silently falls back to English for " + key);
    }
  }
  assert.equal(translate("atlasKicker", "ar").includes("أطلس"), true);
});
