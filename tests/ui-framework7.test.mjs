import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { FRAMEWORK7_STYLESHEETS, framework7RootClasses, framework7StylesheetFor } from "../src/ui/theme.mjs";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../src/app.mjs", import.meta.url), "utf8");
const build = await readFile(new URL("../scripts/build-web.mjs", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");

test("every element id used by app.mjs exists in index.html", () => {
  const ids = new Set([...app.matchAll(/\$\("([\w-]+)"\)/g)].map((match) => match[1]));
  assert.ok(ids.size > 40);
  for (const id of ids) assert.match(html, new RegExp('id="' + id + '"'), "missing #" + id);
});

test("index.html uses the Framework7 app layout", () => {
  assert.match(html, /<div id="app" class="framework7-root">/);
  assert.match(html, /class="view view-main safe-areas"/);
  assert.match(html, /class="page"/);
  assert.match(html, /class="navbar top"/);
  assert.match(html, /class="page-content" id="pageContent"/);
  assert.match(html, /<nav class="toolbar tabbar tabbar-icons toolbar-bottom bottom-nav" id="bottomNav"/);
  assert.match(html, /<link id="framework7Stylesheet" rel="stylesheet" href="vendor\/framework7\/framework7.css">/);
});

test("bottom tabbar keeps the four app views", () => {
  const views = [...html.matchAll(/class="tab-link[^"]*" type="button" data-view="(\w+)"/g)].map((match) => match[1]);
  assert.deepEqual(views, ["overview", "subscriptions", "calendar", "insights"]);
  assert.match(html, /class="tab-link tab-link-active nav-button" type="button" data-view="overview" aria-current="page"/);
});

test("Framework7 stylesheet follows the text direction", () => {
  assert.equal(framework7StylesheetFor("rtl"), FRAMEWORK7_STYLESHEETS.rtl);
  assert.equal(framework7StylesheetFor("ltr"), FRAMEWORK7_STYLESHEETS.ltr);
  assert.equal(framework7StylesheetFor(undefined), FRAMEWORK7_STYLESHEETS.ltr);
  assert.deepEqual(framework7RootClasses({ dark: true }), ["md", "dark"]);
  assert.deepEqual(framework7RootClasses(), ["md"]);
});

test("Framework7 CSS is bundled locally and cached for offline use", () => {
  assert.match(build, /node_modules\/framework7/);
  assert.match(build, /framework7-rtl\.css/);
  for (const file of Object.values(FRAMEWORK7_STYLESHEETS)) assert.ok(sw.includes("./" + file), file + " not cached");
  assert.ok(sw.includes("./src/styles/lopyra.css"));
});
