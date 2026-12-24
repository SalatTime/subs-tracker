import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const css = await readFile(new URL("../src/styles/trackizer.css", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const app = await readFile(new URL("../src/app.mjs", import.meta.url), "utf8");

test("Trackizer-inspired skin is linked as a local stylesheet", () => {
  assert.match(html, /<link rel="stylesheet" href="src\/styles\/trackizer\.css">/);
  assert.match(sw, /"\.\/src\/styles\/trackizer\.css"/);
  assert.match(sw, /lopyra-shell-v13/);
});

test("Lopyra keeps its solar-yellow and near-black design tokens", () => {
  assert.match(css, /--bg:#0b0b09/);
  assert.match(css, /--surface:#151510/);
  assert.match(css, /--accent:#ffd21a/);
  assert.match(css, /--accent-ink:#15140d/);
});

test("Add and edit remain the existing native dialog API, presented as a side drawer", () => {
  assert.match(html, /<dialog id="editor" aria-labelledby="formTitle">/);
  assert.match(css, /dialog#editor\{[\s\S]*?position:fixed;[\s\S]*?inset-inline-start:0/);
  assert.match(css, /html\[dir=rtl\] dialog#editor/);
  assert.match(app, /\$\("editor"\)\.showModal\(\)/);
  assert.match(app, /\$\("editor"\)\.close\(\)/);
  assert.equal((html.match(/id="cancel"/g) || []).length, 1);
});

test("the editor keeps its translated Cancel action and Save action", () => {
  assert.match(html, /class="editor-drawer-head"[\s\S]*?id="cancel"/);
  assert.match(html, /id="saveButton"/);
  assert.match(app, /"cancel":\s*"cancel"/);
});

test("the first-run welcome is also a logical-edge drawer, not a centered dialog", () => {
  assert.match(css, /\.welcome-dialog\{[\s\S]*?position:fixed;[\s\S]*?inset-inline-start:0/);
  assert.match(css, /html\[dir=rtl\] \.welcome-dialog/);
});

test("no external assets or font services were introduced", () => {
  assert.doesNotMatch(html, /https?:\/\/[^"']*(fonts\.googleapis|fonts\.gstatic|cdn\.)/i);
  assert.doesNotMatch(css, /@import\s+url|fonts\.googleapis|fonts\.gstatic|cdnjs|unpkg|jsdelivr/i);
});

const manifest = JSON.parse(await readFile(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
const iconBuilder = await readFile(new URL("../scripts/make-icons.mjs", import.meta.url), "utf8");
const androidTheme = await readFile(new URL("../scripts/patch-android-theme.py", import.meta.url), "utf8");

test("PWA theme and background colors match the new black interface", () => {
  assert.equal(manifest.theme_color, "#0b0b09");
  assert.equal(manifest.background_color, "#0b0b09");
  assert.match(iconBuilder, /const brandDeep = "#0b0b09"/);
  assert.match(iconBuilder, /manifest\.background_color = brandDeep/);
});

test("Android status and navigation bars use the black interface background", () => {
  assert.match(androidTheme, /android:statusBarColor.*#0b0b09/);
  assert.match(androidTheme, /android:navigationBarColor.*#0b0b09/);
});
