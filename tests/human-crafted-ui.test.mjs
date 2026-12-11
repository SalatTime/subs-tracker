import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseThemeTokens } from "../scripts/a11y-audit.mjs";
import { SUPPORTED_LOCALES, translate, hasTranslation } from "../src/i18n/messages.mjs";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../src/app.mjs", import.meta.url), "utf8");

test("the primary screen is a statement-ledger composition, not a map or orbit", () => {
  assert.match(html, /class="statement"/);
  assert.match(html, /id="monthly"/);
  assert.match(html, /class="category-card-grid"/);
  assert.match(html, /class="overview-grid"/);
  assert.match(html, /id="upcomingList" class="ledger"/);
  assert.match(html, /class="ledger-head"/);
  assert.match(app, /class="upcoming-item"/);
  assert.match(app, /serviceIconMarkup\(service, "upcoming-mark"/);
  assert.doesNotMatch(html, /atlas-map|financial-orbit|orbit-center|renewal-radar|radar-track/);
  assert.doesNotMatch(app, /renderFinancialOrbit|renderRadar|atlas-marker/);
});

test("the effective theme is an orange field with near-black ink and warm card surfaces", () => {
  const { light, dark } = parseThemeTokens(html);
  assert.equal(light.bg, "#FF9B59");
  assert.equal(light.surface, "#FFFCF6");
  assert.equal(light.card, "#171717");
  assert.equal(light["card-ink"], "#FAF5EB");
  assert.equal(light.ink, "#131313");
  assert.equal(light.accent, "#F55C14");
  assert.equal(light["accent-text"], "#3A1F10");
  assert.equal(light.warning, "#B03D08");
  assert.equal(dark.bg, "#131313");
  assert.equal(dark.card, "#171717");
  assert.equal(dark["card-ink"], "#FAF5EB");
  assert.equal(dark.ink, "#FAF5EB");
  assert.equal(dark.accent, "#F55C14");
  assert.equal(dark["accent-text"], "#FF8A4C");
  assert.equal(dark.warning, "#FF8A4C");
  assert.doesNotMatch(html, /--hero-a|linear-gradient|radial-gradient|backdrop-filter/);
});

test("the interface uses a rounded system sans stack and no serif display face", () => {
  assert.match(html, /--display:ui-rounded/);
  assert.match(html, /--sans:ui-rounded/);
  assert.doesNotMatch(html, /ui-serif|Iowan|Palatino|Georgia/);
  assert.doesNotMatch(html, /@font-face|fonts\.googleapis|fonts\.gstatic/);
  assert.match(html, /--radius:14px/);
});

test("renewal rows are icon-led ledger entries with text due states", () => {
  const render = app.slice(app.indexOf("function renderUpcoming()"), app.indexOf("function setActiveView("));
  assert.match(render, /serviceIconMarkup\(service, "upcoming-mark"/);
  assert.match(render, /formatDate\(item\.date, \{ month: "short", day: "numeric" \}\)/);
  assert.match(render, /due\.className/);
  assert.match(app, /className: "due-soon"/);
  assert.match(app, /translate\("inDays", locale\)/);
  assert.doesNotMatch(render, /avatar|due-pill|innerHTML\s*\+=\s*`/);
});

test("settings is a first-class screen reachable from the masthead", () => {
  assert.match(html, /id="settingsView"/);
  assert.match(html, /id="settingsOpen"[^>]*data-view="settings"/);
  assert.match(html, /id="language"[^>]*aria-label="Language"/);
  assert.match(html, /id="backupTitle"/);
  assert.match(html, /id="privacyTitle"/);
  const setView = app.slice(app.indexOf("function setActiveView("), app.indexOf("function render()"));
  assert.match(setView, /settings: "settingsView"/);
  assert.match(setView, /document\.querySelectorAll\("\[data-view\]"\)/);
});

test("the ledger stays local, RTL-aware, responsive and asset-free", () => {
  const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
  assert.doesNotMatch(css, /url\(|https?:\/\//i);
  assert.match(css, /\[dir="rtl"\]/);
  assert.match(css, /margin-inline-start/);
  assert.match(css, /border-inline-start/);
  assert.match(css, /text-align:end/);
  assert.match(css, /@media\(max-width:380px\)/);
  assert.match(css, /@media\(min-width:900px\)/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /font-variant-numeric:tabular-nums/);
});

test("RTL row names follow the reading start and progress fills mirror", () => {
  const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
  assert.match(css, /\[dir="rtl"\] \.upcoming-main,\[dir="rtl"\] \.item-main\{text-align:right\}/);
  assert.match(css, /\[dir="rtl"\] \.progress-fill,\[dir="rtl"\] \.category-fill,\[dir="rtl"\] \.snapshot-fill\{margin-left:auto\}/);
  assert.doesNotMatch(css, /\[dir="rtl"\] \.calendar-nav\{transform:scaleX/);
});

test("the narrow statement stacks and localized labels do not break the tabs", () => {
  const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
  const mobile = css.slice(css.indexOf("@media(max-width:560px)"), css.indexOf("@media(max-width:380px)"));
  assert.match(mobile, /\.statement\{display:block\}/);
  assert.match(mobile, /\.statement-action\{margin-top:16px\}/);
  assert.match(css, /\.budget-status\{[^}]*text-wrap:balance/);
  assert.match(css, /\.snapshot-budget-feedback\{[^}]*text-wrap:balance/);
  assert.equal(translate("navOverview", "fr"), "Aperçu");
});

test("empty state is a composed typographic page with a real action", () => {
  const render = app.slice(app.indexOf("function render()"), app.indexOf("renderUpcoming();"));
  assert.match(render, /empty-state/);
  assert.match(render, /empty-figure/);
  assert.match(render, /translate\("emptyTitle", locale\)/);
  assert.match(render, /translate\("emptyBody", locale\)/);
  assert.match(render, /categoryEmptyTitle/);
  assert.match(render, /data-empty-add/);
  assert.match(app, /event\.target\.closest\("\[data-empty-add\]"\)/);
});

test("all functional IDs and management hooks survive the recomposition", () => {
  for (const id of [
    "add", "homeAdd", "homeAddLabel", "list", "editor", "form", "formTitle", "name", "price", "currency",
    "cycle", "date", "category", "trialEndDate", "channel", "serviceSearch", "serviceOptions",
    "serviceDirectoryTitle", "serviceTrademarkNote", "categoryCards", "listFilter", "listFilterLabel",
    "clearFilter", "activityTotal", "activityTotalLabel", "activityCount", "activityList",
    "managementLinks", "manageLink", "cancelLink", "helpLink", "manageUrl", "cancelUrl",
    "deleteSubscription", "saveButton", "cancel", "closeEditor", "budgetAmount",
    "budgetCurrency", "saveBudget", "budgetProgress", "categoryInsights", "calendarGrid",
    "calendarEvents", "exportBackup", "chooseBackup", "importBackupFile", "googleAccountPanel",
    "remindersPanel", "welcomeDialog", "welcomeGoogleSignIn", "welcomeContinueWithoutAccount"
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(app, /<span class="service-name" dir="auto">/);
});

test("new interface copy is genuinely translated in all six locales", () => {
  const keys = [
    "navOverview", "navServices", "navCalendar", "navSpending", "navActivity", "settingsTitle", "settingsKicker",
    "languageTitle", "languageDescription", "privacyTitle", "privacyBody", "upcomingKicker",
    "snapshotKicker", "listKicker", "calendarKicker", "insightsKicker", "budgetKicker",
    "serviceSection", "serviceDirectory", "serviceChoose", "serviceManual", "serviceTrademarkNote",
    "billingSection", "renewalSection", "nextPayment", "skipToContent", "close", "inDays",
    "calendarItemCount", "addFromList", "categoryCardsTitle", "categoryServiceCount",
    "categoryEmptyTitle", "categoryEmptyBody", "activityTitle", "activitySubhead",
    "activityTotalLabel", "activityRecentKicker", "activityRecentTitle", "activityEmpty", "filterClear",
    "subscriptionCount", "emptyTitle", "emptyBody", "addFirst"
  ];
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of keys) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
      assert.ok(translate(key, locale).length > 0, locale + " empty " + key);
    }
  }
  for (const locale of ["ar", "fr", "es", "de", "pt"]) {
    for (const key of ["navOverview", "settingsTitle", "upcomingKicker", "emptyTitle", "privacyTitle"]) {
      assert.notEqual(translate(key, locale), translate(key, "en"), locale + " silently falls back to English for " + key);
    }
  }
  assert.match(translate("inDays", "en"), /\{days\}/);
  assert.match(translate("subscriptionCount", "en"), /\{count\}/);
});
