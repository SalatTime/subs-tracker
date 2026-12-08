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
  assert.match(app, /showModal\(\);\s*renderManagementLinks\(\)/);
  assert.match(app, /addEventListener\("input", renderManagementLinks\)/);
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
