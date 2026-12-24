import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { translate, MESSAGE_KEYS } from "../src/i18n/messages.mjs";
import { escapeHtml } from "../src/ui/escape-html.mjs";
import { deleteConfirmationText } from "../src/ui/confirm-copy.mjs";
import { nextCycleIndex } from "../src/ui/cycle-navigation.mjs";
import { resolveReturnFocus } from "../src/ui/dialog-focus.mjs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/app.mjs", import.meta.url), "utf8");
const shell = readFileSync(new URL("../src/ui/framework7-shell.mjs", import.meta.url), "utf8");

test("the editor is a Framework7 sheet, not a second modal system", () => {
  assert.doesNotMatch(html, /<dialog id="editor"/);
  assert.match(html, /<div class="sheet-modal lopyra-sheet" id="editor" role="dialog" aria-modal="true" aria-labelledby="formTitle" tabindex="-1">/);
  assert.match(html, /<div class="sheet-modal-inner">/);
  assert.match(html, /<span class="sheet-grab" aria-hidden="true"><\/span>/);
  assert.match(app, /f7App\.sheet\.create\(\{/);
  assert.match(app, /el: "#editor"/);
  assert.match(app, /closeByBackdropClick: true/);
  assert.match(app, /closeOnEscape: true/);
});

test("subscription and service search use Framework7 inline searchbars", () => {
  for (const id of ["subscriptionSearchbar", "serviceSearchbar"]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /class="searchbar searchbar-inline lopyra-searchbar" id="subscriptionSearchbar"/);
  assert.match(html, /class="searchbar searchbar-inline lopyra-searchbar" id="serviceSearchbar"/);
  assert.match(html, /<i class="searchbar-icon" aria-hidden="true"><\/i>/);
  assert.match(html, /<span class="input-clear-button" aria-hidden="true"><\/span>/);
  assert.equal(app.split("f7App.searchbar.create(").length - 1, 2);
  assert.match(app, /customSearch: true/);
});

test("billing frequency is a segmented radiogroup backed by the existing hidden cycle field", () => {
  assert.match(html, /id="cycleSegmented" role="radiogroup" aria-labelledby="cycleLabel"/);
  assert.equal(html.match(/data-cycle="(month|year|week)"/g).length, 3);
  assert.equal(html.match(/role="radio" aria-checked=/g).length, 3);
  assert.match(html, /<input id="cycle" type="hidden" value="month">/);
  assert.match(app, /function syncCycleSegmented\(value\)/);
  assert.match(app, /\$\("cycle"\)\.value = cycle/);
  assert.match(app, /\$\("cycleSegmented"\)\.addEventListener\("click"/);
});

test("toasts use Framework7 and confirm keeps a native fallback", () => {
  assert.match(app, /f7App\.toast\.show\(\{/);
  assert.match(app, /f7App\.dialog\.create\(\{/);
  assert.match(app, /destroyOnClose: true/);
  assert.match(app, /function confirmAction\(\{ title, text, okText, returnFocus = document\.activeElement \}\)/);
  assert.match(app, /if \(!f7App\) return Promise\.resolve\(window\.confirm\(text\)\);/);
  assert.match(app, /text: escapeHtml\(text\)/);
});

test("nested confirmation dialogs own Escape, focus and ARIA", () => {
  assert.match(app, /function enhanceDialogFocus\(dialog, \{ returnFocus, onCancel \}\)/);
  assert.match(app, /setAttribute\("role", "alertdialog"\)/);
  assert.match(app, /setAttribute\("aria-modal", "true"\)/);
  assert.match(app, /setAttribute\("aria-labelledby", title\.id\)/);
  assert.match(app, /event\.key === "Escape"/);
  assert.match(app, /event\.stopImmediatePropagation\(\)/);
  assert.match(app, /event\.key !== "Tab"/);
  assert.match(app, /window\.addEventListener\("keydown", onKeyDown, true\)/);
  assert.match(app, /window\.removeEventListener\("keydown", onKeyDown, true\)/);
  assert.match(app, /returnFocus: \(confirmed\) => confirmed \? \$\("navSubscriptionsTab"\) : \$\("deleteSubscription"\)/);
  assert.match(app, /on: \{ closed: \(\) => \{ finish\(false\); cleanup\(outcome\); \} \}/);
  assert.doesNotMatch(app, /returnFocus\(outcome\)/);
  assert.match(app, /const target = resolveReturnFocus\(returnFocus, confirmed\);/);
});

test("month view avoids Framework7 calendar classes and weekday headers are semantic", () => {
  assert.doesNotMatch(html, /class="calendar-sheet/);
  assert.match(html, /class="calendar-month-card card" id="calendarPanel"/);
  assert.doesNotMatch(html, /class="calendar-month"/);
  assert.match(html, /class="calendar-month-label" id="calendarMonthLabel"/);
  assert.match(html, /id="calendarWeekdays" class="calendar-grid" role="row"/);
  assert.match(app, /\$\("calendarMonthLabel"\)\.textContent/);
  assert.match(app, /dataset\.calendarMonth/);
  assert.match(app, /role="columnheader" aria-label="/);
});

test("the English month heading fits one line between the arrows on narrow phones", () => {
  const css = html.slice(html.indexOf("<style>"), html.indexOf("</style>"));
  const narrow = css.slice(css.indexOf("@media(max-width:380px)"), css.indexOf("@media(max-width:360px)"));
  assert.match(narrow, /html\[lang="en"\] \.calendar-month-label\{font-size:16px;white-space:nowrap\}/);
  assert.match(css, /\.calendar-month-label\{[^}]*font-size:19px/);
  assert.match(css, /\.calendar-nav\{[^}]*width:44px;height:44px/);
});

test("weekday headers stay Monday-first, compact, and fully named for assistive tech", () => {
  const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  for (const locale of ["en", "ar", "fr", "es", "de", "pt"]) {
    for (const name of names) {
      const key = "weekdayShort" + name;
      assert.ok(MESSAGE_KEYS.includes(key), key);
      assert.ok(translate(key, locale).trim(), `${locale}.${key}`);
    }
  }
  assert.deepEqual(names.map((name) => translate("weekdayShort" + name, "ar")),
    ["إثن", "ثلا", "أرب", "خمي", "جمع", "سبت", "أحد"]);
  for (const name of names) {
    assert.ok(translate("weekdayShort" + name, "ar").length < 5, name);
    assert.ok(translate("weekdayShort" + name, "en").length < 5, name);
  }
  assert.match(app, /weekday: "long"/);
  assert.match(app, /title="' \+ escapeHtml\(full\)/);
});

test("dialog cleanup resolves cancel and confirm focus targets without errors", () => {
  const cancel = { id: "deleteSubscription" };
  const confirm = { id: "navSubscriptionsTab" };
  const chooser = (confirmed) => (confirmed ? confirm : cancel);
  assert.equal(resolveReturnFocus(chooser, false), cancel);
  assert.equal(resolveReturnFocus(chooser, true), confirm);
  assert.equal(resolveReturnFocus(cancel, true), cancel);
});

test("toast messages also announce through a persistent live region", () => {
  assert.match(html, /<p id="liveStatus" class="visually-hidden" role="status" aria-live="polite" aria-atomic="true"><\/p>/);
  assert.match(app, /\$\("liveStatus"\)\.textContent = message;/);
  assert.match(html, /\.visually-hidden\{position:absolute!important/);
});

test("the sheet keeps keyboard, history and focus behaviour", () => {
  assert.match(app, /function trapEditorFocus\(event\)/);
  assert.match(app, /event\.key !== "Tab"/);
  assert.match(app, /window\.addEventListener\("keydown", onKeyDown, true\)/);
  assert.match(app, /window\.removeEventListener\("keydown", onKeyDown, true\)/);
  assert.match(app, /returnFocus: \(confirmed\) => confirmed \? \$\("navSubscriptionsTab"\) : \$\("deleteSubscription"\)/);
  assert.match(app, /on: \{ closed: \(\) => \{ finish\(false\); cleanup\(outcome\); \} \}/);
  assert.doesNotMatch(app, /returnFocus\(outcome\)/);
  assert.match(app, /history\.pushState\(\{ lopyraEditor: true \}, ""\)/);
  assert.match(app, /window\.addEventListener\("popstate"/);
  assert.match(app, /closeEditorSheet\(\{ fromHistory: true \}\)/);
  assert.match(app, /target\?\.focus\(\{ preventScroll: true \}\)/);
});

test("native confirm copy stays readable while the F7 boundary escapes it", () => {
  const payload = '<img src=x onerror="window.__xss=1">';
  for (const locale of ["en", "ar", "fr", "es", "de", "pt"]) {
    const raw = deleteConfirmationText(payload, locale);
    assert.ok(raw.includes(payload), locale + ": " + raw);
    const f7Text = escapeHtml(raw);
    assert.ok(!f7Text.includes("<img"), locale + ": " + f7Text);
    assert.ok(f7Text.includes("&lt;img src=x onerror=&quot;window.__xss=1&quot;&gt;"), locale + ": " + f7Text);
  }
  assert.equal(escapeHtml("&<>\"'"), "&amp;&lt;&gt;&quot;&#39;");
});

test("cycle keyboard navigation follows arrow direction and wraps", () => {
  assert.equal(nextCycleIndex(0, "ArrowRight", false, 3), 1);
  assert.equal(nextCycleIndex(2, "ArrowRight", false, 3), 0);
  assert.equal(nextCycleIndex(0, "ArrowLeft", false, 3), 2);
  assert.equal(nextCycleIndex(0, "ArrowRight", true, 3), 2);
  assert.equal(nextCycleIndex(0, "ArrowLeft", true, 3), 1);
  assert.equal(nextCycleIndex(1, "ArrowDown", false, 3), 2);
  assert.equal(nextCycleIndex(0, "ArrowUp", false, 3), 2);
  assert.equal(nextCycleIndex(2, "Home", false, 3), 0);
  assert.equal(nextCycleIndex(0, "End", false, 3), 2);
  assert.equal(nextCycleIndex(0, "Enter", false, 3), null);
  assert.equal(nextCycleIndex(-1, "ArrowRight", false, 3), null);
});

test("toast copy is always a static translated string", () => {
  const calls = app.split("\n").filter((line) => line.includes("showToast(") && !line.includes("function showToast"));
  assert.ok(calls.length >= 5, String(calls.length));
  for (const call of calls) assert.match(call, /showToast\(translate\("[A-Za-z]+", locale\)\)/, call);
});

test("the segmented control avoids F7's segmented-strong highlight contract", () => {
  assert.doesNotMatch(html, /segmented-strong/);
  assert.match(html, /class="segmented cycle-segmented"/);
  assert.match(html, /\.cycle-segmented \.button\.button-active\{/);
});

test("the segmented radio group wires keyboard navigation and roving focus", () => {
  assert.match(app, /function moveCycleSelection\(event\)/);
  assert.match(app, /nextCycleIndex\(current, event\.key, document\.documentElement\.dir === "rtl", buttons\.length\)/);
  assert.match(app, /\$\("cycleSegmented"\)\.addEventListener\("keydown", moveCycleSelection\)/);
  assert.match(app, /button\.tabIndex = active \? 0 : -1/);
  assert.match(html, /role="radio" aria-checked="true" tabindex="0"/);
  assert.equal(html.match(/role="radio" aria-checked="false" tabindex="-1"/g).length, 2);
});

test("Tab or Shift+Tab from the editor root stays inside the sheet", () => {
  assert.match(app, /if \(document\.activeElement === \$\("editor"\)\) \{/);
  assert.match(app, /\(event\.shiftKey \? last : first\)\.focus\(\)/);
});

test("language changes re-render management links only while the sheet is open", () => {
  assert.match(app, /if \(editorOpen\) renderManagementLinks\(\);/);
  assert.doesNotMatch(app, /\$\("editor"\)\.open/);
});

test("the subscriptions tab carries an accessible-neutral due badge without a fourth destination", () => {
  assert.match(html, /<span class="nav-badge" id="navDueBadge" aria-hidden="true" hidden><\/span>/);
  assert.equal(html.match(/class="tab"/g).length, 3);
  assert.match(app, /const dueSoon = items\.filter/);
  assert.match(app, /\$\("navDueBadge"\)/);
});

test("Framework7 is initialised exactly once and the shell exposes the instance", () => {
  assert.equal(app.split("initFramework7Shell();").length - 1, 1);
  assert.equal(shell.split("new Framework7(").length - 1, 1);
  assert.match(shell, /if \(app\) return app/);
  assert.match(shell, /export function getFramework7\(\)/);
  assert.match(app, /f7App = getFramework7\(\)/);
});

test("new toast and confirm copy exists in all six locales", () => {
  for (const key of ["deleteAction", "subscriptionSaved", "budgetSaved"]) {
    assert.ok(MESSAGE_KEYS.includes(key), key);
  }
  for (const locale of ["en", "ar", "fr", "es", "de", "pt"]) {
    for (const key of ["deleteAction", "subscriptionSaved", "budgetSaved"]) {
      assert.ok(translate(key, locale).trim(), `${locale}.${key}`);
    }
  }
});

test("RTL uses logical or mirrored searchbar rules and keeps the icon on the text start side", () => {
  assert.match(html, /\[dir="rtl"\] \.lopyra-searchbar\{/);
  assert.match(html, /\[dir="rtl"\] \.lopyra-searchbar \.searchbar-icon\{left:auto;right:0\}/);
  assert.match(html, /\[dir="rtl"\] \.lopyra-searchbar \.input-clear-button\{right:auto;left:0\}/);
  assert.match(html, /inset-inline-end:16px/);
});

test("the sheet uses local Framework7 assets only", () => {
  assert.doesNotMatch(html, /<link\b[^>]*href="https?:\/\//i);
  assert.doesNotMatch(html, /@import\s+url\(\s*["']?https?:/i);
  assert.doesNotMatch(shell, /https?:\/\//);
});
