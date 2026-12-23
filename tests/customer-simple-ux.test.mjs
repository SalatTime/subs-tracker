import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SUPPORTED_LOCALES, translate, hasTranslation } from "../src/i18n/messages.mjs";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../src/app.mjs", import.meta.url), "utf8");
const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
const nav = html.slice(html.indexOf('id="bottomNav"'), html.indexOf("</nav>"));

test("the bottom dock offers exactly Home, Subscriptions and Calendar", () => {
  const views = [...nav.matchAll(/data-view="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(views, ["overview", "subscriptions", "calendar"]);
  assert.match(nav, /id="navHome"/);
  assert.match(nav, /id="navSubscriptions"/);
  assert.match(nav, /id="navCalendar"/);
  const navTabs = [...nav.matchAll(/class="tab"/g)];
  assert.equal(navTabs.length, 3);
  assert.match(css, /#bottomNav\.toolbar\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
});

test("activity stays reachable from Home without competing for a primary tab", () => {
  const home = html.slice(html.indexOf('id="overviewView"'), html.indexOf('id="subscriptionsView"'));
  assert.match(home, /id="homeActivityLink"[^>]*data-view="insights"/);
  assert.match(home, /id="homeActivityLabel"/);
  assert.doesNotMatch(nav, /data-view="insights"/);
});

test("settings is a 44px gear affordance in the top-right masthead", () => {
  const masthead = html.slice(html.indexOf('<header class="masthead'), html.indexOf("</header>"));
  assert.match(masthead, /id="settingsOpen"[^>]*data-view="settings"/);
  assert.match(masthead, /class="settings-icon"/);
  assert.match(css, /\.settings-link\{[^}]*min-height:44px[^}]*min-width:44px/);
});

test("Home answers what is due next and when before anything else", () => {
  const home = html.slice(html.indexOf('class="statement"'), html.indexOf('id="homeMorePanel"'));
  const label = home.indexOf('id="summaryLabel"');
  const amount = home.indexOf('id="nextPaymentAmount"');
  const name = home.indexOf('id="nextPaymentName"');
  const when = home.indexOf('id="nextPaymentWhen"');
  assert.ok(label >= 0 && amount > label && name > amount && when > name);
  assert.match(home, /id="monthly"/);
  assert.match(app, /\$\("nextPaymentAmount"\)\.textContent = nextItem \? money\(nextItem\.price, nextItem\.currency\)/);
  assert.match(app, /\$\("nextPaymentName"\)\.textContent = nextItem \? nextItem\.name : translate\("homeNoPayments", locale\)/);
  assert.match(app, /const due = nextItem \? dueState\(nextItem\.date\)/);
});

test("Home lists three upcoming payments and one obvious add action", () => {
  const upcoming = app.slice(app.indexOf("function renderUpcoming()"), app.indexOf("function setActiveView("));
  assert.match(upcoming, /\.slice\(0, 3\)/);
  assert.match(html, /<div class="statement-action">\s*<button class="add-cta" id="homeAdd"/);
  assert.match(css, /\.statement-action\{margin-top:16px\}/);
});

test("the empty Home is one sentence and one dominant add action", () => {
  const home = html.slice(html.indexOf('id="overviewView"'), html.indexOf('id="subscriptionsView"'));
  const emptyStart = home.indexOf('id="homeEmpty"');
  const overviewStart = home.indexOf('id="homeOverview"');
  assert.ok(emptyStart >= 0 && overviewStart > emptyStart);
  assert.match(home, /<section class="home-empty" id="homeEmpty" aria-labelledby="homeEmptyTitle" hidden>/);
  assert.match(home, /id="homeEmptyTitle"/);
  assert.match(home, /id="homeEmptyBody"/);
  assert.match(home, /id="homeEmptyAdd"[^>]*><span id="homeEmptyAddLabel">/);
  assert.match(app, /\$\("homeEmpty"\)\.hidden = !empty/);
  assert.match(app, /\$\("homeOverview"\)\.hidden = empty/);
  assert.match(app, /\$\("homeMorePanel"\)\.hidden = empty/);
  assert.match(app, /\$\("homeEmptyAdd"\)\.addEventListener\("click", \(\) => openEditor\(\)\)/);
});

test("charts, budgets and categories move behind a Home disclosure", () => {
  const home = html.slice(html.indexOf('id="overviewView"'), html.indexOf('id="subscriptionsView"'));
  const disclosure = home.indexOf('id="homeMorePanel"');
  assert.ok(disclosure > 0, "home disclosure missing");
  assert.ok(home.indexOf('id="categoryCards"') > disclosure);
  assert.ok(home.indexOf('id="spendingSnapshot"') > disclosure);
  assert.ok(home.indexOf('id="upcomingPanel"') < disclosure);
  assert.match(css, /\.more-panel>summary\{[^}]*min-height:52px/);
});

test("Calendar opens on an upcoming-payments agenda and keeps the month grid secondary", () => {
  const calendar = html.slice(html.indexOf('id="calendarView"'), html.indexOf('id="insightsView"'));
  assert.ok(calendar.indexOf('id="calendarAgenda"') < calendar.indexOf('id="calendarMonthPanel"'));
  assert.match(calendar, /<details class="more-panel" id="calendarMonthPanel">/);
  assert.match(app, /function renderCalendarAgenda\(\)/);
  assert.match(app, /renderCalendarAgenda\(\);/);
  assert.match(app, /function upcomingPaymentEvents\(horizonDays = 60\)/);
});

test("the editor asks for required fields first and collapses the rest", () => {
  const body = html.slice(html.indexOf('<div class="form-body">'), html.indexOf('<footer class="dialog-foot">'));
  const details = body.indexOf('id="editorMore"');
  assert.ok(details > 0);
  for (const id of ['id="name"', 'id="price"', 'id="date"']) {
    assert.ok(body.indexOf(id) > 0 && body.indexOf(id) < details, id + " must stay visible");
  }
  for (const id of ['id="category"', 'id="trialEndDate"', 'id="channel"', 'id="manageUrl"']) {
    assert.ok(body.indexOf(id) > details, id + " must sit behind More options");
  }
  assert.match(body, /<summary id="moreOptionsSummary">/);
  assert.match(app, /function usesAdvancedEditorFields\(item\)/);
  assert.match(app, /\$\("editorMore"\)\.open = usesAdvancedEditorFields\(item\)/);
});

test("category tiles derive their text colours from tokens instead of a dark tile override", () => {
  assert.doesNotMatch(css, /nth-child\(3\)\{background:#282720/);
  assert.match(css, /\.category-card\{[^}]*background:var\(--surface\)[^}]*color:var\(--ink\)/);
  assert.match(css, /\.category-copy strong\{color:var\(--ink\)/);
  assert.match(css, /\.category-copy small\{color:var\(--muted\)/);
  assert.doesNotMatch(app, /serviceIconMarkup\(service, "category-icon"\)[\s\S]{0,200}#141414/);
});

test("the simplified copy exists in all six locales", () => {
  const keys = [
    "nextPaymentLabel", "homeMonthlyLabel", "homeNoPayments", "homeEmptyTitle", "homeEmptyBody",
    "homeEmptyAdd", "homeActivity", "homeMore", "calendarAgendaTitle", "calendarAgendaEmpty",
    "calendarMonthToggle", "moreOptions", "servicePickerNote"
  ];
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of keys) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
      assert.ok(translate(key, locale).length > 0, locale + " empty " + key);
    }
  }
  for (const locale of ["ar", "fr", "es", "de", "pt"]) {
    for (const key of ["nextPaymentLabel", "homeEmptyBody", "homeActivity", "calendarAgendaTitle", "moreOptions"]) {
      assert.notEqual(translate(key, locale), translate(key, "en"), locale + " falls back to English for " + key);
    }
  }
});
