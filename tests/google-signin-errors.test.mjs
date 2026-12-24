import test from "node:test";
import assert from "node:assert/strict";
import { googleSignInErrorMessageKey } from "../src/platform/google-auth.mjs";
import { GOOGLE_SIGN_IN_ABANDONED, GOOGLE_SIGN_IN_BUSY } from "../src/platform/google-signin-session.mjs";
import { SUPPORTED_LOCALES, hasTranslation, translate } from "../src/i18n/messages.mjs";

const MESSAGE_KEYS = new Set([
  "googleSignInError", "googleSignInCancelled", "googleSignInAbandoned", "googleSignInBusy",
  "googleSignInConfigError", "googleSignInNetworkError", "googleSignInPlayServicesError",
  "googleSignInNoAccount"
]);

function errorWith(code, message = "") {
  const error = new Error(message);
  if (code) error.code = code;
  return error;
}

test("native auth codes map to the actionable message the user needs", () => {
  const cases = [
    [GOOGLE_SIGN_IN_ABANDONED, "googleSignInAbandoned"],
    [GOOGLE_SIGN_IN_BUSY, "googleSignInBusy"],
    ["auth/user-cancelled", "googleSignInCancelled"],
    ["auth/popup-closed-by-user", "googleSignInCancelled"],
    ["auth/missing-configuration", "googleSignInConfigError"],
    ["auth/app-not-authorized", "googleSignInConfigError"],
    ["auth/invalid-api-key", "googleSignInConfigError"],
    ["auth/network-error", "googleSignInNetworkError"],
    ["auth/provider-not-initialized", "googleSignInPlayServicesError"],
    ["auth/operation-not-allowed", "googleSignInBusy"]
  ];
  for (const [code, expected] of cases) {
    assert.equal(googleSignInErrorMessageKey(errorWith(code)), expected, code);
  }
});

test("a DEVELOPER_ERROR explains the package/signing registration gap", () => {
  assert.equal(
    googleSignInErrorMessageKey(errorWith("auth/sign-in-failed",
      "Legacy Google Sign-In status 10 (DEVELOPER_ERROR)")),
    "googleSignInConfigError");
});

test("an empty chooser is a recoverable account problem, not a registration claim", () => {
  assert.equal(
    googleSignInErrorMessageKey(errorWith("auth/sign-in-failed",
      "No Google account was offered (NoCredentialException; package com.salattime.lopyra)")),
    "googleSignInNoAccount");
});

test("an unknown or malformed result falls back to the generic recoverable message", () => {
  assert.equal(googleSignInErrorMessageKey(errorWith("auth/internal-error")), "googleSignInError");
  assert.equal(googleSignInErrorMessageKey(new Error("Google identity is incomplete.")), "googleSignInError");
  assert.equal(googleSignInErrorMessageKey(null), "googleSignInError");
  assert.equal(googleSignInErrorMessageKey(undefined), "googleSignInError");
});

test("a legacy cancel message is still treated as a cancellation", () => {
  assert.equal(
    googleSignInErrorMessageKey(errorWith(undefined, "User cancelled Google sign-in")),
    "googleSignInCancelled");
});

test("only allow-listed message keys are returned, never native error text", () => {
  const samples = [
    errorWith("auth/missing-configuration", "client 123-abc.apps.googleusercontent.com"),
    errorWith("auth/sign-in-failed", "email person@example.com token secret"),
    errorWith(undefined, "raw provider exception")
  ];
  for (const error of samples) {
    const key = googleSignInErrorMessageKey(error);
    assert.ok(MESSAGE_KEYS.has(key), "unexpected key " + key);
    assert.doesNotMatch(key, /example|token|secret|client/i);
  }
});

test("every message the classifier can return is translated in all six locales", () => {
  for (const key of MESSAGE_KEYS) {
    for (const locale of SUPPORTED_LOCALES) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
      assert.ok(translate(key, locale).length > 0);
    }
  }
  assert.match(translate("googleSignInConfigError", "en"), /SHA-1/);
  assert.match(translate("googleSignInConfigError", "en"), /Android OAuth client/);
  assert.match(translate("googleSignInNetworkError", "en"), /internet/i);
  assert.match(translate("googleSignInPlayServicesError", "en"), /Play services/i);
  assert.match(translate("googleSignInBusy", "en"), /still finishing/i);
  // The no-account message is recoverable device guidance, not a registration claim.
  assert.match(translate("googleSignInNoAccount", "en"), /account/i);
  assert.doesNotMatch(translate("googleSignInNoAccount", "en"), /SHA-1|OAuth client/i);
  assert.notEqual(translate("googleSignInNoAccount", "en"), translate("googleSignInConfigError", "en"));
});
