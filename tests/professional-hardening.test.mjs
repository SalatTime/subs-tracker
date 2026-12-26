import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [html, app, sw, makeIcons, manifestText, debugWorkflow, releaseWorkflow] = await Promise.all([
  readFile(new URL("../index.html", import.meta.url), "utf8"),
  readFile(new URL("../src/app.mjs", import.meta.url), "utf8"),
  readFile(new URL("../sw.js", import.meta.url), "utf8"),
  readFile(new URL("../scripts/make-icons.mjs", import.meta.url), "utf8"),
  readFile(new URL("../manifest.webmanifest", import.meta.url), "utf8"),
  readFile(new URL("../.github/workflows/android.yml", import.meta.url), "utf8"),
  readFile(new URL("../.github/workflows/android-release.yml", import.meta.url), "utf8")
]);
const manifest = JSON.parse(manifestText);

test("Add action localizes its label without replacing its icon or accessible name", () => {
  const mapStart = app.indexOf("const textFields =");
  const mapEnd = app.indexOf("for (const [id, key] of Object.entries(textFields))");
  assert.ok(mapStart >= 0 && mapEnd > mapStart);
  const textFields = app.slice(mapStart, mapEnd);
  assert.match(textFields, /"addLabel":\s*"add"/);
  assert.doesNotMatch(textFields, /(?:^|[,\s])"add":\s*"add"/);
  const addButton = html.match(/<button id="add"[\s\S]*?<\/button>/)?.[0] || "";
  assert.ok(addButton);
  assert.match(addButton, /<span class="add-plus" aria-hidden="true">/);
  assert.match(addButton, /<span id="addLabel">/);
});

test("mobile action and calendar controls keep a 48dp minimum height", () => {
  const marker = "/* Mobile interaction accessibility — keep visible controls";
  const cssStart = html.indexOf(marker);
  const cssEnd = html.indexOf("</style>", cssStart);
  assert.ok(cssStart >= 0 && cssEnd > cssStart);
  const css = html.slice(cssStart, cssEnd);
  assert.match(css, /\.orbit-ui \.primary,[\s\S]*?min-height:\s*48px/);
  assert.match(css, /\.orbit-ui \.text-action\s*\{[\s\S]*?min-height:\s*48px/);
  assert.match(css, /\.orbit-ui \.month-calendar > summary\s*\{[\s\S]*?min-height:\s*48px/);
  assert.match(css, /\.orbit-ui \.calendar-day\s*\{[\s\S]*?min-height:\s*48px/);
});

test("offline failures are diagnosable and service-worker requests stay same-origin", () => {
  assert.match(sw, /const CACHE = "lopyra-shell-v12"/);
  assert.match(sw, /console\.error\("\[Lopyra Offline\] Failed to cache the app shell\."/);
  assert.match(sw, /if \(url\.origin !== self\.location\.origin\) return;/);
  assert.match(app, /console\.warn\("\[Lopyra Offline\] Service worker registration failed\."/);
  assert.doesNotMatch(html, /(?:src|href)=["']https?:\/\//i);
  assert.doesNotMatch(app, /\bfetch\s*\(/);
});

test("debug and release Android artwork use the single documented icon background", () => {
  assert.match(makeIcons, /const brandDeep = "#09090B"/);
  assert.equal(manifest.background_color, "#09090B");
  assert.match(debugWorkflow, /--iconBackgroundColor '#09090B' --splashBackgroundColor '#09090B'/);
  assert.match(releaseWorkflow, /--iconBackgroundColor '#09090B' --splashBackgroundColor '#09090B'/);
  assert.doesNotMatch(releaseWorkflow, /run:\s*node scripts\/make-icons\.mjs/);
});
