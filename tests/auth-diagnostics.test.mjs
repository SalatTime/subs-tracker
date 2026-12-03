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
    error_name: "AuthError", error_code: "auth/sign-in-failed"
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
  assert.equal(parsed.signing_certificate_sha1, "AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD");
  assert.equal(parsed.oauth_configuration, "configured");
  for (const secret of [
    "secret-token-should-never-appear", "another-secret-token", "private.person@example.com",
    "internal-user-123", "123456-secret.apps.googleusercontent.com", "client_id", "idToken", "user_id"
  ]) assert.equal(report.includes(secret), false, secret);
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
