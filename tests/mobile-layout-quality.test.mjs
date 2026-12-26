import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const qualityLayer = html.slice(html.lastIndexOf("/* Final mobile-first quality pass"));

test("mobile content clears the floating navigation and Android safe areas", () => {
  assert.match(qualityLayer, /padding-top:calc\(14px \+ env\(safe-area-inset-top\)\)/);
  assert.match(qualityLayer, /padding-bottom:calc\(124px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(qualityLayer, /@media\(max-width:380px\)[\s\S]*?padding:calc\(11px \+ env\(safe-area-inset-top\)\) 13px calc\(124px \+ env\(safe-area-inset-bottom\)\)/);
});

test("raised add action remains a compact round 48dp-plus control", () => {
  assert.match(qualityLayer, /\.orbit-ui #add\{[\s\S]*?width:56px[\s\S]*?height:56px[\s\S]*?border-radius:50%/);
  assert.match(qualityLayer, /\.orbit-ui #add \.add-plus\{display:block/);
  assert.match(qualityLayer, /\.orbit-ui #add #addLabel\{[\s\S]*?clip-path:inset\(50%\)/);
  assert.match(html, /id="add" class="add-subscription-button"[^>]*aria-label="Add subscription"/);
});

test("narrow screens keep forms and subscription content within the viewport", () => {
  assert.match(qualityLayer, /\.orbit-ui \.subscription-controls\{grid-template-columns:minmax\(0,1fr\) minmax\(104px,126px\)\}/);
  assert.match(qualityLayer, /@media\(max-width:340px\)[\s\S]*?\.orbit-ui \.service-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/);
  assert.match(qualityLayer, /\.orbit-ui \.orbit-calendar \.calendar-day\{min-height:48px/);
});

test("the quality layer respects reduced-motion preferences and visible focus", () => {
  assert.match(qualityLayer, /:where\(button,input,select,summary,\[tabindex="0"\]\):focus-visible/);
  assert.match(qualityLayer, /@media\(prefers-reduced-motion:reduce\)[\s\S]*animation:none!important;transition:none!important/);
});

test("dark theme boundaries meet the minimum interface contrast target", () => {
  assert.match(html, /@media\(prefers-color-scheme:dark\)\{\:root\{[^}]*--line:#6F5D6F/);
  assert.match(html, /--panel-line:#6F5D6F/);
  assert.match(html, /\.orbit-profile-button\{[^}]*border:1px solid #736073/);
});

test("light and dark theme controls maintain WCAG AA contrast", () => {
  assert.match(html, /--muted:#6E6E77/);
  assert.match(html, /--panel-line:#9393A3/);
  assert.match(html, /\.orbit-profile-button\{[^}]*border:1px solid #736073/);
});
