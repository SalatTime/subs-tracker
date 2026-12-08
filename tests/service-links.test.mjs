import test from "node:test";
import assert from "node:assert/strict";
import {
  APPLE_SUBSCRIPTIONS_URL,
  GOOGLE_PLAY_SUBSCRIPTIONS_URL,
  LINK_FRESHNESS_DAYS,
  PURCHASE_CHANNEL_IDS,
  SERVICE_LINK_DIRECTORY_VERSION,
  findServiceLinkEntry,
  isLinkStale,
  normalizePurchaseChannel,
  resolveManagementLinks,
  validateExternalUrl
} from "../src/domain/service-links.mjs";

test("directory is versioned and exposes only supported purchase channels", () => {
  assert.match(SERVICE_LINK_DIRECTORY_VERSION, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(PURCHASE_CHANNEL_IDS, [
    "google-play", "apple-app-store", "provider-website", "carrier-third-party", "unknown"
  ]);
  assert.equal(normalizePurchaseChannel("Google Play"), "google-play");
  assert.equal(normalizePurchaseChannel("ios"), "apple-app-store");
  assert.equal(normalizePurchaseChannel("website"), "provider-website");
  assert.equal(normalizePurchaseChannel("telecom"), "carrier-third-party");
  assert.equal(normalizePurchaseChannel("something else"), "unknown");
});

test("Google Play billing uses the general Play subscriptions center and never a package/SKU URL", () => {
  const model = resolveManagementLinks({
    serviceName: "Netflix",
    channel: "google-play",
    customManageUrl: "https://help.netflix.com/en/node/407"
  });
  assert.equal(model.channel, "google-play");
  assert.equal(model.primary.url, GOOGLE_PLAY_SUBSCRIPTIONS_URL);
  assert.equal(model.secondary, null);
  assert.equal(model.primary.source, "google-play");
  assert.doesNotMatch(model.primary.url, /package=|sku=/);
  assert.equal(model.fallback, null);
});

test("Apple billing uses Apple subscription management, not the provider page", () => {
  const model = resolveManagementLinks({ serviceName: "Spotify", channel: "apple-app-store" });
  assert.equal(model.primary.url, APPLE_SUBSCRIPTIONS_URL);
  assert.equal(model.primary.source, "apple-app-store");
  assert.equal(model.secondary, null);
});

test("provider-website billing uses the verified official manage and cancel routes", () => {
  const model = resolveManagementLinks({ serviceName: "Netflix", channel: "provider-website" });
  assert.equal(model.primary.url, "https://help.netflix.com/en/node/407");
  assert.equal(model.secondary.url, "https://help.netflix.com/en/node/407");
  assert.equal(model.primary.verified, true);
  assert.equal(model.primary.source, "provider-directory");
  assert.equal(model.primary.lastVerified, "2026-12-08");
  assert.ok(model.notes.includes("provider-login-required"));
});

test("service aliases resolve to the same directory entry", () => {
  assert.equal(findServiceLinkEntry("YouTube").id, "youtube-premium");
  assert.equal(findServiceLinkEntry("youtube premium").id, "youtube-premium");
  assert.equal(findServiceLinkEntry("Disney+").id, "disney-plus");
  assert.equal(findServiceLinkEntry("Disney Plus").id, "disney-plus");
  assert.equal(findServiceLinkEntry("Office 365").id, "microsoft-365");
  assert.equal(findServiceLinkEntry("HBO Max").id, "max");
  assert.equal(findServiceLinkEntry("Unknown service"), null);
});

test("unknown billing channel never assumes provider-direct billing", () => {
  const known = resolveManagementLinks({ serviceName: "Netflix", channel: "unknown" });
  assert.equal(known.primary, null);
  assert.equal(known.secondary, null);
  assert.equal(known.fallback.kind, "help");
  assert.equal(known.fallback.url, "https://help.netflix.com/en/node/407");
  assert.ok(known.notes.includes("channel-unknown"));

  const unknown = resolveManagementLinks({ serviceName: "Unlisted", channel: "unknown" });
  assert.equal(unknown.primary, null);
  assert.equal(unknown.fallback.kind, "manual");
  assert.equal(unknown.fallback.url, null);
  assert.equal(unknown.fallback.messageKey, "managementFallbackManual");
});

test("carrier and third-party billing falls back to contact guidance without provider-direct links", () => {
  const model = resolveManagementLinks({ serviceName: "Netflix", channel: "carrier-third-party" });
  assert.equal(model.primary, null);
  assert.equal(model.secondary, null);
  assert.equal(model.fallback.kind, "manual");
  assert.equal(model.fallback.messageKey, "managementCarrierNote");
});

test("custom HTTPS links are allowed for unlisted providers but marked unverified", () => {
  const model = resolveManagementLinks({
    serviceName: "Unlisted",
    channel: "provider-website",
    customManageUrl: "https://billing.example.com/manage",
    customCancelUrl: "https://billing.example.com/cancel"
  });
  assert.equal(model.primary.url, "https://billing.example.com/manage");
  assert.equal(model.secondary.url, "https://billing.example.com/cancel");
  assert.equal(model.primary.verified, false);
  assert.equal(model.custom, true);
  assert.ok(model.notes.includes("custom-link-unverified"));
});

test("invalid custom links are ignored and never become navigation targets", () => {
  for (const value of [
    "http://example.com/manage",
    "javascript:alert(1)",
    "data:text/html,hello",
    "https://user:pass@example.com/manage",
    "https://localhost/manage",
    "https://127.0.0.1/manage",
    "not a url"
  ]) {
    assert.throws(() => validateExternalUrl(value), undefined, value);
    const model = resolveManagementLinks({
      serviceName: "Unlisted",
      channel: "provider-website",
      customManageUrl: value
    });
    assert.equal(model.primary, null, value);
    assert.equal(model.fallback.messageKey, "managementFallbackManual", value);
  }
});

test("directory URLs are constrained to the entry's official origins", () => {
  assert.throws(() => validateExternalUrl("https://evil.example/manage", {
    allowedOrigins: ["https://help.netflix.com"]
  }));
  assert.equal(validateExternalUrl("https://help.netflix.com/en/node/407", {
    allowedOrigins: ["https://help.netflix.com"]
  }).origin, "https://help.netflix.com");
});

test("link freshness is explicit and stale links carry a warning note", () => {
  assert.equal(LINK_FRESHNESS_DAYS, 365);
  assert.equal(isLinkStale("2026-12-08", new Date("2027-12-08T00:00:00Z")), false);
  assert.equal(isLinkStale("2026-12-08", new Date("2027-12-09T00:00:00Z")), true);
  assert.equal(isLinkStale("not-a-date", new Date("2027-01-01T00:00:00Z")), true);

  const stale = resolveManagementLinks({
    serviceName: "Netflix",
    channel: "provider-website",
    now: new Date("2028-06-01T00:00:00Z")
  });
  assert.equal(stale.primary.stale, true);
  assert.ok(stale.notes.includes("link-stale"));
});

test("custom links are never described as a completed cancellation", () => {
  const model = resolveManagementLinks({
    serviceName: "Netflix",
    channel: "provider-website"
  });
  assert.equal(model.primary.kind, "manage");
  assert.equal(model.secondary.kind, "cancel");
  assert.equal(model.primary.labelKey, "managementManage");
  assert.equal(model.secondary.labelKey, "managementCancel");
});
