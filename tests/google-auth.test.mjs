import test from "node:test";
import assert from "node:assert/strict";
import { normalizeGoogleProfile } from "../src/platform/google-profile.mjs";
import { sanitizeAuthDiagnosticEvent } from "../src/platform/auth-diagnostics.mjs";

test("normalizes Auth Manager Google identity without retaining its ID token", () => {
  const profile = normalizeGoogleProfile({
    user: { uid: "google-subject-123", displayName: "Example Person", email: "person@example.com", photoURL: "https://example.com/avatar.png" },
    credential: { idToken: "temporary-token" }
  });
  assert.equal(profile.id, "google-subject-123");
  assert.equal(profile.name, "Example Person");
  assert.equal(profile.email, "person@example.com");
  assert.equal(profile.imageUrl, "https://example.com/avatar.png");
  assert.equal(Object.hasOwn(profile, "idToken"), false);
  assert.ok(profile.connectedAt);
});

test("rejects incomplete identity and non-HTTPS profile photo URLs", () => {
  assert.throws(() => normalizeGoogleProfile({ user: { uid: "google-subject-123" } }));
  const profile = normalizeGoogleProfile({
    user: { uid: "google-subject-123", photoURL: "http://example.com/avatar.png" },
    credential: { idToken: "token" }
  });
  assert.equal(profile.imageUrl, null);
});

test("native auth result diagnostic stage preserves only safe correlation and Activity result fields", () => {
  const correlationId = "123e4567-e89b-42d3-a456-426614174000";
  const result = sanitizeAuthDiagnosticEvent({
    stage: "native-result-received",
    correlation_id: correlationId,
    activity_result_code: -1,
    error_code: "auth/sign-in-failed",
    email: "must-not-be-copied@example.com",
    token: "never-log-this"
  });
  assert.equal(result.stage, "native-result-received");
  assert.equal(result.correlation_id, correlationId);
  assert.equal(result.activity_result_code, -1);
  assert.equal(result.error_code, "auth/sign-in-failed");
  assert.equal("email" in result, false);
  assert.equal("token" in result, false);
});

test("native PluginCall settlement stages are allow-listed", () => {
  const correlationId = "123e4567-e89b-42d3-a456-426614174000";
  assert.equal(sanitizeAuthDiagnosticEvent({
    stage: "native-plugin-call-resolve", correlation_id: correlationId
  }).stage, "native-plugin-call-resolve");
  assert.equal(sanitizeAuthDiagnosticEvent({
    stage: "native-plugin-call-reject", correlation_id: correlationId
  }).stage, "native-plugin-call-reject");
});
