import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SUPPORTED_LOCALES, hasTranslation, getDirection } from "../src/i18n/messages.mjs";
import { getCurrencyProjection } from "../src/domain/finance.mjs";
import { getUpcomingPayments } from "../src/domain/upcoming.mjs";
import { prepareSubscriptionList } from "../src/domain/subscription-list.mjs";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../src/app.mjs", import.meta.url), "utf8");

const subscriptions = [
  { id: "usd-small", name: "Cloud", price: 5, currency: "USD", cycle: "month", date: "2027-03-02", category: "cloud" },
  { id: "usd-large", name: "Video", price: 20, currency: "USD", cycle: "month", date: "2027-01-10", category: "entertainment" },
  { id: "dzd", name: "Music", price: 600, currency: "DZD", cycle: "year", date: "2027-02-01", category: "entertainment" }
];

test("bottom navigation exposes four direct screens and a raised central Add action", () => {
  const nav = html.slice(html.indexOf('<nav class="bottom-nav"'), html.indexOf("</nav>", html.indexOf('<nav class="bottom-nav"')));
  for (const view of ["overview", "subscriptions", "calendar", "insights"]) {
    assert.match(nav, new RegExp('data-view="' + view + '"'));
  }
  assert.match(nav, /<button id="add" class="add-subscription-button" type="button"/);
  assert.ok(nav.indexOf('data-view="subscriptions"') < nav.indexOf('id="add"'));
  assert.ok(nav.indexOf('id="add"') < nav.indexOf('data-view="calendar"'));
  assert.match(html, /\.orbit-ui \.bottom-nav\{grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  for (const id of ["overviewView", "subscriptionsView", "calendarView", "insightsView"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
  assert.match(html, /id="subscriptionsView"[^>]*hidden/);
  assert.match(html, /id="calendarView"[^>]*hidden/);
  assert.match(html, /id="insightsView"[^>]*hidden/);
});

test("navigation switches whole screens instead of opening the tools sheet", () => {
  assert.match(app, /function setActiveView\(view\)/);
  assert.match(app, /element\.hidden = name !== target/);
  assert.match(app, /button\.classList\.toggle\("active",active\)/);
  assert.match(app, /if \(target === "calendar"\) renderCalendar\(\)/);
  assert.match(app, /if \(target === "insights"\) renderSpendingInsights\(\)/);
  assert.doesNotMatch(app, /openToolsDialog\("calendar"\)/);
  assert.doesNotMatch(app, /openToolsDialog\("insights"\)/);
});

test("ring period toggle annualizes only the selected currency", () => {
  const usd = getCurrencyProjection(subscriptions, "USD");
  assert.equal(usd.monthly, 25);
  assert.equal(usd.yearly, 300);
  const dzd = getCurrencyProjection(subscriptions, "DZD");
  assert.equal(dzd.monthly, 50);
  assert.equal(dzd.yearly, 600);
  assert.equal(getCurrencyProjection(subscriptions, "EUR").yearly, 0);
  assert.match(app, /spendingPeriod==="year"\?group\.total\*12:group\.total/);
  assert.match(app, /annualForecast/);
  assert.match(html, /id="periodMonthly"/);
  assert.match(html, /id="periodYearly"/);
});

test("upcoming payments are sorted, capped at three and keep days-left labels", () => {
  const upcoming = getUpcomingPayments(subscriptions, 2);
  assert.deepEqual(upcoming.map((item) => item.id), ["usd-large", "dzd"]);
  assert.equal(getUpcomingPayments(subscriptions).length, 3);
  assert.match(app, /getUpcomingPayments\(items, 3\)/);
  assert.match(app, /function dueLabel\(value\)/);
  assert.match(app, /if \\(item\\) \\{ selectSubscription\\(item\\.id\\); \\$\\("subscriptionDetailDialog"\\)\\.showModal\\(\\); \\}/);
});

test("subscription search and sort operate on real saved records", () => {
  assert.deepEqual(prepareSubscriptionList(subscriptions, { query: "music" }).map((item) => item.id), ["dzd"]);
  assert.deepEqual(prepareSubscriptionList(subscriptions, { query: "entertainment" }).map((item) => item.id), ["usd-large", "dzd"]);
  assert.deepEqual(prepareSubscriptionList(subscriptions, { sort: "name" }).map((item) => item.name), ["Cloud", "Music", "Video"]);
  const amount = prepareSubscriptionList(subscriptions, { sort: "amount" });
  const usdAmounts = amount.filter((item) => item.currency === "USD").map((item) => item.price);
  assert.deepEqual(usdAmounts, [20, 5]);
  assert.match(html, /id="subscriptionSearch"/);
  assert.match(html, /id="subscriptionSort"/);
  assert.match(app, /prepareSubscriptionList\(items,\{query:subscriptionQuery,sort:subscriptionSort,locale\}\)/);
});

test("calendar selection is real, labelled, and keeps 48dp day targets", () => {
  assert.match(html, /id="calendarEvents" class="calendar-events" aria-live="polite"/);
  assert.match(html, /id="fullMonthCalendar" class="month-calendar" open/);
  assert.match(app, /data-calendar-date/);
  assert.match(app, /selectedCalendarDate = button\.dataset\.calendarDate/);
  assert.match(app, /dateEvents\.map\(\(event\) =>/);
  assert.match(html, /\.orbit-ui \.calendar-day\s*\{[\s\S]*?min-height:\s*48px/);
  assert.match(html, /\.orbit-ui \.orbit-calendar \.calendar-five-day\{min-width:48px\}/);
  assert.match(app, /const rtl = getDirection\(locale\) === "rtl"/);
});

test("home attention alerts are derived only from real trial and renewal dates", () => {
  assert.match(app, /function renderHomeAlerts\(\)/);
  assert.match(app, /if \(item\.trialEndDate\)/);
  assert.match(app, /const renewalDays = daysUntil\(item\.date\)/);
  assert.match(app, /alerts\.slice\(0, 3\)/);
  assert.match(html, /id="orbitAlerts"[^>]*hidden/);
  assert.match(html, /id="orbitAlertsList"/);
});

test("new screens, sorting and add-flow copy exists in all locales, Arabic stays RTL", () => {
  const keys = [
    "alertsTitle", "annualForecast", "periodToggleLabel", "subscriptionSearchLabel",
    "subscriptionSearchPlaceholder", "subscriptionSortLabel", "sortRenewalDate", "sortName",
    "sortAmount", "noSearchResults", "insightsForecastTitle", "monthlyForecast",
    "yearlyForecast", "editorServiceStep", "editorBillingStep", "moreDetails",
    "yearlySpend", "chartTitleYearly", "insightsHint", "navHomeShort",
    "navSubscriptionsShort", "navCalendarShort", "navInsightsShort"
  ];
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of keys) assert.equal(hasTranslation(key, locale), true, locale + " " + key);
  }
  assert.equal(getDirection("ar"), "rtl");
});

test("guided add flow retains every existing field and optional value", () => {
  for (const id of ["servicePicker", "serviceSearch", "serviceOptions", "name", "price", "currency", "cycle", "date", "category", "trialEndDate", "trialHelper", "editorExtra"]) {
    assert.match(html, new RegExp('id="' + id + '"'), id);
  }
  assert.match(html, /<details id="editorExtra" class="editor-extra">/);
  assert.match(html, /id="editorServiceStep"/);
  assert.match(html, /id="editorBillingStep"/);
  assert.match(app, /\$\("editorExtra"\)\.open = Boolean\(item\)/);
});

test("closed dialogs stay hidden and the light editor keeps readable contrast", () => {
  assert.match(html, /dialog:not\(\[open\]\)\{display:none!important\}/);
  assert.match(html, /@media\(prefers-color-scheme:light\)\{\s*\.orbit-ui #editor h2\{color:#111114\}/);
  assert.match(html, /\.orbit-ui #editor input,\.orbit-ui #editor select\{border-color:#D4D4DC;background:#FFFFFF;color:#111114\}/);
  assert.match(html, /\.orbit-ui \.orbit-calendar \.calendar-card\{padding:16px/);
});

test("add action uses AA dark text on a lighter red and panel boundaries are strengthened", () => {
  assert.match(html, /\.orbit-ui #add,\.orbit-ui \.add-subscription-button\{color:#09090B;background:linear-gradient\(110deg,#FF625D,#FF4D57\)/);
  assert.match(html, /--panel-line-strong:#8E8E9A/);
  assert.match(html, /--panel-line-strong:#6F6D7E/);
});


test("subscription cycle badges keep readable contrast in light and dark themes", () => {
  assert.ok(html.includes(".orbit-ui #list .subscription-row .item-value small{background:var(--accent-soft);color:#8F1825}"));
  assert.ok(html.includes("@media(prefers-color-scheme:dark){.orbit-ui #list .subscription-row .item-value small{color:#FFE4E6}}"));
});
