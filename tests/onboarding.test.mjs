import test from "node:test";
import assert from "node:assert/strict";
import { shouldShowWelcome } from "../src/domain/onboarding.mjs";

test("shows the one-time welcome on Android until the user chooses", () => {
  assert.equal(shouldShowWelcome({
    native: true, completed: false, hasGoogleProfile: false
  }), true);
});

test("does not show the prompt on web or after Google is linked or dismissed", () => {
  assert.equal(shouldShowWelcome({
    native: false, completed: false, hasGoogleProfile: false
  }), false);
  assert.equal(shouldShowWelcome({
    native: true, completed: true, hasGoogleProfile: false
  }), false);
  assert.equal(shouldShowWelcome({
    native: true, completed: false, hasGoogleProfile: true
  }), false);
});
