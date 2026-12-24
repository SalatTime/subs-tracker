import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  appendAuthDiagnosticEvent, AUTH_SIGN_IN_TIMEOUT_MS, buildAuthDiagnosticReport, clearAuthDiagnosticEvents,
  createAuthCorrelationId, getAndroidDeviceSummary, inspectGoogleAuthPreflight, isAuthHangPotential,
  sanitizeAuthDiagnosticEvent
} from "../src/platform/auth-diagnostics.mjs";

test("preflight checks CapacitorAuthManager and auth.signIn", () => {
  assert.deepEqual(inspectGoogleAuthPreflight({
    auth: { signIn() {} }, nativePlugin: { signIn() {} }, googleProvider: "google"
  }), {
    auth_manager_sign_in: true, native_plugin_sign_in: true,
    google_provider_available: true, ok: true
  });
  assert.equal(inspectGoogleAuthPreflight({
    auth: {}, nativePlugin: {}, googleProvider: "google"
  }).ok, false);
});

test("correlation IDs are generated in UUID form and retained in events", () => {
  const id = createAuthCorrelationId({
    randomUUID: () => "123e4567-e89b-42d3-a456-426614174000"
  });
  assert.match(id, /^[0-9a-f-]{36}$/i);
  assert.equal(sanitizeAuthDiagnosticEvent({
    stage: "js-preflight", correlation_id: id
  }).correlation_id, id);
});

test("problem report is allow-listed and omits tokens, email, user ID and OAuth client ID", () => {
  clearAuthDiagnosticEvents();
  const correlationId = "123e4567-e89b-42d3-a456-426614174000";
  appendAuthDiagnosticEvent({
    stage: "js-preflight", correlation_id: correlationId,
    token: "secret-token-should-never-appear",
    idToken: "another-secret-token",
    email: "private.person@example.com",
    user_id: "internal-user-123",
    client_id: "123456-secret.apps.googleusercontent.com",
    error_name: "AuthError", error_code: "auth/sign-in-failed",
    malicious_error_code: "private.person@example.com"
  });
  const report = buildAuthDiagnosticReport({
    correlationId, platform: "android",
    userAgent: "Mozilla/5.0 (Linux; Android 14; SM-A155M Build/UP1A; wv)",
    signingSha1: "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD",
    oauthConfigured: true
  });
  const parsed = JSON.parse(report);
  assert.equal(parsed.auth_plugin_version, "3.2.2");
  assert.equal(parsed.capacitor_version, "7.6.11");
  assert.equal(parsed.android_version, "14");
  assert.equal(parsed.device_model, "SM-A155M");
  assert.equal(parsed.correlation_id, correlationId);
  assert.equal(parsed.ci_apk_signing_sha1, "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD");
  assert.equal(parsed.ci_apk_signing_sha1_status, "embedded");
  assert.match(parsed.android_oauth_client_requirement, /Android OAuth client/);
  assert.match(parsed.android_oauth_client_requirement, /SHA-1/);
  assert.doesNotMatch(parsed.android_oauth_client_requirement, /SHA-1\/SHA-256/);
  assert.match(parsed.android_oauth_client_requirement, /SHA-256 is only an artifact-integrity diagnostic/);
  assert.equal(parsed.oauth_configuration, "configured");
  for (const secret of [
    "secret-token-should-never-appear", "another-secret-token", "private.person@example.com",
    "internal-user-123", "123456-secret.apps.googleusercontent.com", "client_id", "idToken", "user_id"
  ]) assert.equal(report.includes(secret), false, secret);
  const unsafeEvent = sanitizeAuthDiagnosticEvent({
    stage: "sign-in-failed", correlation_id: correlationId,
    error_code: "private-user-identifier-12345"
  });
  assert.equal("error_code" in unsafeEvent, false);
});

test("the report marks a missing APK signing fingerprint as not-embedded", () => {
  const parsed = JSON.parse(buildAuthDiagnosticReport({ platform: "android", signingSha1: "unavailable" }));
  assert.equal(parsed.ci_apk_signing_sha1, "unavailable");
  assert.equal(parsed.ci_apk_signing_sha1_status, "not-embedded");
});

test("bounded JS diagnostic ring keeps only the latest 60 records", () => {
  clearAuthDiagnosticEvents();
  const id = "123e4567-e89b-42d3-a456-426614174000";
  for (let i = 0; i < 65; i += 1) {
    appendAuthDiagnosticEvent({ stage: "sign-in-start", correlation_id: id, elapsed_ms: i });
  }
  const parsed = JSON.parse(buildAuthDiagnosticReport({ correlationId: id }));
  assert.equal(parsed.events.length, 60);
  assert.equal(parsed.events[0].elapsed_ms, 5);
});

test("device summary returns only Android version and model", () => {
  assert.deepEqual(getAndroidDeviceSummary("Linux; Android 12; SM-A125F Build/ABC"), {
    android_version: "12", device_model: "SM-A125F"
  });
});

test("diagnostic version constants match pinned npm dependencies", async () => {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const source = await readFile(new URL("../src/platform/auth-diagnostics.mjs", import.meta.url), "utf8");
  assert.ok(source.includes('const AUTH_PLUGIN_VERSION = "' + pkg.dependencies["capacitor-auth-manager"] + '"'));
  assert.ok(source.includes('const CAPACITOR_VERSION = "' + pkg.dependencies["@capacitor/core"] + '"'));
});


test("the 60-second watchdog threshold includes prepare and native sign-in", () => {
  assert.equal(AUTH_SIGN_IN_TIMEOUT_MS, 60000);
  assert.equal(isAuthHangPotential(59999), false);
  assert.equal(isAuthHangPotential(60000), true);
  assert.equal(isAuthHangPotential(60001), true);
  assert.equal(isAuthHangPotential(Number.NaN), false);
});

test("local Google sign-in flag can disable and re-enable the feature", async () => {
  const { isGoogleSignInLocallyEnabled, setGoogleSignInLocallyEnabled, GOOGLE_SIGN_IN_DISABLED_KEY } =
    await import("../src/platform/auth-diagnostics.mjs");
  const values = new Map();
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
  assert.equal(isGoogleSignInLocallyEnabled(storage), true);
  assert.equal(setGoogleSignInLocallyEnabled(false, storage), true);
  assert.equal(values.get(GOOGLE_SIGN_IN_DISABLED_KEY), "1");
  assert.equal(isGoogleSignInLocallyEnabled(storage), false);
  assert.equal(setGoogleSignInLocallyEnabled(true, storage), true);
  assert.equal(values.has(GOOGLE_SIGN_IN_DISABLED_KEY), false);
  assert.equal(isGoogleSignInLocallyEnabled(storage), true);
});

test("local Google sign-in flag fails safely when storage is unavailable", async () => {
  const { isGoogleSignInLocallyEnabled, setGoogleSignInLocallyEnabled } =
    await import("../src/platform/auth-diagnostics.mjs");
  const brokenStorage = {
    getItem() { throw new Error("storage denied"); },
    setItem() { throw new Error("storage denied"); },
    removeItem() { throw new Error("storage denied"); }
  };
  assert.equal(isGoogleSignInLocallyEnabled(brokenStorage), true);
  assert.equal(setGoogleSignInLocallyEnabled(false, brokenStorage), false);
});


test("the pinned dependency exposes the exact preflight bridge used by Lopyra", async () => {
  const plugin = await import("capacitor-auth-manager");
  assert.equal(typeof plugin.auth?.signIn, "function");
  assert.equal(typeof plugin.CapacitorAuthManager?.signIn, "function");
  assert.ok(plugin.AuthProvider?.GOOGLE !== undefined);
  assert.equal(inspectGoogleAuthPreflight({
    auth: plugin.auth,
    nativePlugin: plugin.CapacitorAuthManager,
    googleProvider: plugin.AuthProvider.GOOGLE
  }).ok, true);
});

test("the only diagnostic copy button is hidden inside the existing Google account panel", async () => {
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  const buttonId = 'id="googleCopyDiagnosticReport"';
  const occurrences = html.split(buttonId).length - 1;
  assert.equal(occurrences, 1);
  const panelStart = html.indexOf('id="googleAccountPanel"');
  const buttonStart = html.indexOf(buttonId);
  const panelEnd = html.indexOf("</section>", panelStart);
  assert.ok(panelStart >= 0 && buttonStart > panelStart && buttonStart < panelEnd);
  assert.match(html.slice(buttonStart - 100, buttonStart + 200), /type="button" hidden/);
});
