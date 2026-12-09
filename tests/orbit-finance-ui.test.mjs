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
