import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../src/app.mjs", import.meta.url), "utf8");

test("Orbit Finance dashboard exposes an accessible local financial orbit", () => {
  assert.match(html, /class="financial-orbit"/);
  assert.match(html, /id="orbitItems" class="orbit-items" aria-hidden="true"/);
  assert.match(html, /class="orbit-center"/);
  assert.match(html, /id="monthly"/);
});

test("Orbit Finance uses the approved teal, mint and gold palette", () => {
  assert.match(html, /--hero-a:#062e34/i);
  assert.match(html, /#27e4c5/i);
  assert.match(html, /#ffc13b/i);
  assert.match(html, /prefers-reduced-motion:reduce/);
});

test("orbit labels are rendered as text from existing records, capped at four", () => {
  assert.match(app, /slice\(0, 4\)/);
  assert.match(app, /name\.textContent = item\.name/);
  assert.match(app, /amount\.textContent = money\(item\.price, item\.currency\)/);
  assert.doesNotMatch(app.slice(app.indexOf("function renderFinancialOrbit()"), app.indexOf("function render()")), /innerHTML/);
});

test("visual orbit adds no remote assets or new persistence keys", () => {
  const orbitCss = html.slice(html.indexOf("/* Orbit Finance"), html.indexOf("</style>", html.indexOf("/* Orbit Finance")));
  assert.doesNotMatch(orbitCss, /url\(|https?:\/\//i);
  assert.doesNotMatch(app.slice(app.indexOf("function renderFinancialOrbit()"), app.indexOf("function render()")), /localStorage|fetch\(|XMLHttpRequest/);
});

test("Renewal Radar is a labelled 30-day horizon with a decorative visual track", () => {
  assert.match(html, /class="feature-panel renewal-radar"/);
  assert.match(html, /aria-labelledby="radarTitle"/);
  assert.match(html, /id="radarMarkers"/);
  assert.match(html, /class="radar" aria-hidden="true"/);
  assert.match(html, /id="radarToday"/);
});

test("Renewal Radar is RTL-aware, reduced-motion safe and asset-free", () => {
  const radarCss = html.slice(html.indexOf(".renewal-radar"), html.indexOf("</style>", html.indexOf(".renewal-radar")));
  assert.match(radarCss, /inset-inline-start:var\(--pos\)/);
  assert.match(radarCss, /\[dir="rtl"\] \.radar-track/);
  assert.match(radarCss, /prefers-reduced-motion:no-preference/);
  assert.doesNotMatch(radarCss, /url\(|https?:\/\//i);
  const radarJs = app.slice(app.indexOf("function renderRadar()"), app.indexOf("function setActiveView("));
  assert.match(radarJs, /remaining <= horizon/);
  assert.match(radarJs, /Math\.max\(0, Math\.min\(horizon, remaining\)\)/);
  assert.doesNotMatch(radarJs, /innerHTML|fetch\(|XMLHttpRequest|localStorage/);
});

test("both light and dark themes define the Orbit palette", () => {
  assert.match(html, /:root\{color-scheme:light;[^}]*--bg:#eef5f3/i);
  assert.match(html, /@media\(prefers-color-scheme:dark\)\{:root\{color-scheme:dark;[^}]*--bg:#071d20/i);
});

test("editor dialog carries an accessible name", () => {
  assert.match(html, /<dialog id="editor" aria-labelledby="formTitle"/);
});
