import test from "node:test";
import assert from "node:assert/strict";
import { normalizeGoogleProfile } from "../src/platform/google-profile.mjs";

test("normalizes basic Google identity without retaining the ID token", () => {
  const profile = normalizeGoogleProfile({
    idToken: "temporary-token",
    profile: { id: "subject-123", name: "Example Person", email: "person@example.com", imageUrl: "https://example.com/avatar.png" }
  });
  assert.equal(profile.id, "subject-123");
  assert.equal(profile.name, "Example Person");
  assert.equal(profile.email, "person@example.com");
  assert.equal(profile.imageUrl, "https://example.com/avatar.png");
  assert.equal(Object.hasOwn(profile, "idToken"), false);
  assert.ok(profile.connectedAt);
});

test("rejects incomplete identity and non-HTTPS avatar URLs", () => {
  assert.throws(() => normalizeGoogleProfile({ profile: { id: "subject-123" } }));
  const profile = normalizeGoogleProfile({ idToken: "token", profile: { id: "subject-123", imageUrl: "http://example.com/avatar.png" } });
  assert.equal(profile.imageUrl, null);
});
