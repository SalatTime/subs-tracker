import test from "node:test";
import assert from "node:assert/strict";
import { shouldShowWelcome } from "../src/domain/onboarding.mjs";

test("shows the welcome prompt only for a fresh native install", () => {
  assert.equal(shouldShowWelcome({
    native: true, completed: false, hasExistingData: false, hasGoogleProfile: false
  }), true);
});

test("does not interrupt web users or returning users", () => {
  assert.equal(shouldShowWelcome({
    native: false, completed: false, hasExistingData: false, hasGoogleProfile: false
  }), false);
  assert.equal(shouldShowWelcome({
    native: true, completed: true, hasExistingData: false, hasGoogleProfile: false
  }), false);
  assert.equal(shouldShowWelcome({
    native: true, completed: false, hasExistingData: true, hasGoogleProfile: false
  }), false);
  assert.equal(shouldShowWelcome({
    native: true, completed: false, hasExistingData: false, hasGoogleProfile: true
  }), false);
});
