import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/app.mjs", import.meta.url), "utf8");

test("Home has one responsive subscriptions panel next to the next-payment summary", () => {
  assert.match(html, /class="home-workspace"/);
  assert.match(html, /class="home-subscriptions-panel"/);
  assert.match(html, /id="homeSubscriptionsList"/);
  assert.match(html, /id="nextPaymentAmount"/);
  assert.match(html, /id="homeAdd"/);
});

test("Home side-list uses the real subscription records and existing editor", () => {
  assert.match(app, /function renderHomeSubscriptionList\(\)/);
  assert.match(app, /\[\.\.\.items\]\.sort/);
  assert.match(app, /serviceForName\(item\.name\)/);
  assert.match(app, /money\(item\.price, item\.currency\)/);
  assert.match(app, /openEditor\(item\)/);
  assert.match(app, /renderHomeSubscriptionList\(\);/);
  assert.match(app, /setActiveView\("subscriptions"\)/);
  assert.doesNotMatch(app, /const HOME_DEMO_SUBSCRIPTIONS/);
});

test("Home side-list is touch-friendly and stacks on narrow screens", () => {
  assert.match(html, /\.home-subscription-row\{[\s\S]*?min-height:66px/);
  assert.match(html, /@media\(max-width:760px\)[\s\S]*?home-workspace\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(html, /prefers-reduced-motion:reduce/);
});

test("Home primary colors are scoped to the Home view", () => {
  assert.match(html, /#overviewView \.statement[\s\S]*?background:#102D33/);
  assert.match(html, /#overviewView \.home-subscriptions-panel[\s\S]*?background:#F4F8F5/);
  assert.doesNotMatch(html, /https:\/\/cdn\.tailwindcss\.com/);
});
