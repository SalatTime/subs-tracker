import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolveManagementLinks } from "../src/domain/service-links.mjs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/app.mjs", import.meta.url), "utf8");
const directory = readFileSync(new URL("../src/domain/service-links.mjs", import.meta.url), "utf8");

test("subscription editor exposes billing channel and management actions", () => {
  for (const id of [
    "channel", "channelLabel", "managementLinks", "manageLink", "cancelLink", "helpLink",
    "managementFallback", "managementFreshness", "managementCustomNote", "manageUrl", "cancelUrl"
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  for (const channel of ["unknown", "google-play", "apple-app-store", "provider-website", "carrier-third-party"]) {
    assert.match(html, new RegExp(`<option value="${channel}"`), channel);
  }
});

test("external management links are explicit taps with noopener and noreferrer", () => {
  for (const id of ["manageLink", "cancelLink", "helpLink"]) {
    const tag = html.match(new RegExp(`<a[^>]*id="${id}"[^>]*>`));
    assert.ok(tag, id);
    assert.match(tag[0], /target="_blank"/);
    assert.match(tag[0], /rel="noopener noreferrer"/);
  }
});

test("app renders channel-aware links and validates custom URLs before saving", () => {
  assert.match(app, /resolveManagementLinks/);
  assert.match(app, /validateExternalUrl/);
  assert.match(app, /renderManagementLinks/);
  assert.ok(app.includes('channel: $("channel").value'));
  assert.match(app, /manageUrl/);
  assert.match(app, /cancelUrl/);
});

test("management links render for a new subscription, not only while editing", () => {
  assert.doesNotMatch(app, /if \(!editing\)/);
  assert.match(app, /openEditorSheet\(\);\s*renderManagementLinks\(\)/);
  assert.match(app, /addEventListener\("input", renderManagementLinks\)/);
});

test("choosing a service or custom entry refreshes the management panel", () => {
  assert.match(app, /selectedServiceId = service\.id;[\s\S]*?\$?\("name"\)\.value = service\.name;[\s\S]*?renderManagementLinks\(\)/);
  assert.match(app, /data-service-custom[\s\S]*?renderManagementLinks\(\)/);
});

test("editor validation and save errors are shown inside the open dialog", () => {
  const notice = html.match(/<p[^>]*id="formNotice"[^>]*>/);
  assert.ok(notice, "formNotice element is missing");
  assert.match(notice[0], /role="alert"/);
  assert.match(notice[0], /hidden/);
  assert.match(app, /function showFormNotice\(/);
  assert.match(app, /showFormNotice\(translate\("invalidLink", locale\)\)/);
  assert.match(app, /showFormNotice\(translate\("saveError", locale\)\)/);
  assert.match(app, /showFormNotice\(""\)/);
});

test("directory source contains only HTTPS URLs and no Play package/SKU override", () => {
  assert.doesNotMatch(directory, /http:\/\//);
  assert.doesNotMatch(directory, /[?&](package|sku)=/);
  assert.doesNotMatch(directory, /fetch\(|XMLHttpRequest|navigator\.sendBeacon/);
});

test("every directory service resolves to an HTTPS route for provider-website billing", () => {
  for (const service of ["Netflix", "YouTube", "Spotify", "Microsoft 365", "Disney+", "Max"]) {
    const model = resolveManagementLinks({ serviceName: service, channel: "provider-website" });
    assert.match(model.primary.url, /^https:\/\//, service);
    assert.equal(model.primary.verified, true, service);
  }
});

test("narrow editor uses one-column form fields and a two-column service picker", () => {
  assert.match(html, /#editor \.grid\{grid-template-columns:1fr\}/);
  assert.match(html, /\.service-grid\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
});

test("keyboard focus is visible on buttons, links, inputs, selects and summaries", () => {
  assert.match(html, /button:focus-visible,input:focus-visible,select:focus-visible,a:focus-visible,summary:focus-visible/);
});

test("mixed-direction names and URLs keep their natural reading direction", () => {
  assert.match(app, /<span class="service-name" dir="auto">/);
  assert.match(app, /<b dir="auto">/);
  assert.match(html, /id="name"[^>]*dir="auto"/);
  assert.match(html, /id="manageUrl"[^>]*dir="ltr"/);
  assert.match(html, /id="cancelUrl"[^>]*dir="ltr"/);
});

test("both budget bars expose progressbar semantics", () => {
  for (const id of ["budgetProgress", "snapshotBudgetProgress"]) {
    const tag = html.match(new RegExp(`<div id="${id}"[^>]*>`));
    assert.ok(tag, id);
    assert.match(tag[0], /role="progressbar"/);
    assert.match(tag[0], /aria-valuemin="0"/);
    assert.match(tag[0], /aria-valuemax="100"/);
  }
  assert.match(app, /const progress = \$\("budgetProgress"\)/);
  assert.match(app, /progress\.setAttribute\("aria-valuenow"/);
});
