import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const [html, manifestText, iconGenerator, androidTheme] = await Promise.all([
  readFile(new URL("index.html", root), "utf8"),
  readFile(new URL("manifest.webmanifest", root), "utf8"),
  readFile(new URL("scripts/make-icons.mjs", root), "utf8"),
  readFile(new URL("scripts/patch-android-theme.py", root), "utf8")
]);

test("Stitch overview keeps its real app data and action anchors", () => {
  for (const id of [
    "overviewWorkspace", "overviewSideList", "monthly", "annualTotal",
    "overviewSelectedCard", "overviewSelectedEdit", "weekStrip",
    "overviewBudgetRing", "overviewCategoryList", "homeAdd",
    "upcomingList", "remindersPanel", "bottomNav"
  ]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing #" + id);
  }
});

test("very small screens turn the side rail into a usable horizontal selector", () => {
  const compactRules = html.slice(html.lastIndexOf("@media(max-width:380px)"));
  assert.match(compactRules, /\.overview-workspace\{display:flex;flex-direction:column/);
  assert.match(compactRules, /\.overview-side-list\{display:flex;gap:8px/);
  assert.match(compactRules, /overflow-x:auto/);
  assert.match(compactRules, /\.overview-side-item\{flex:0 0 76px/);
});

test("PWA and Android generated theme colors use Lopyra brand colors", () => {
  const manifest = JSON.parse(manifestText);
  assert.equal(manifest.theme_color, "#102D33");
  assert.equal(manifest.background_color, "#F4F8F5");
  assert.match(iconGenerator, /const brandDeep = "#102D33"/);
  assert.match(iconGenerator, /manifest\.background_color = "#F4F8F5"/);
  assert.match(androidTheme, /android:statusBarColor.*#102D33/);
  assert.match(androidTheme, /android:navigationBarColor.*#102D33/);
});

test("Stitch screen does not add remote runtime font or utility CSS dependencies", () => {
  assert.doesNotMatch(html, /cdn\.tailwindcss\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/);
});
