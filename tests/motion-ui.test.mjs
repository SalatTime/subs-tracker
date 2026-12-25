import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const start = html.indexOf("/* Motion and depth layer");
const layer = html.slice(start, html.indexOf("</style>", start));

test("motion layer turns itself off for reduced motion", () => {
  assert.match(layer, /prefers-reduced-motion:reduce\)[\s\S]*animation:none!important;transition:none!important/);
});

test("motion is finite and never loops indefinitely", () => {
  assert.doesNotMatch(layer, /infinite/);
  assert.match(layer, /add-float 3\.2s ease-in-out 1s 3/);
});
