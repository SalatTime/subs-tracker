import test from "node:test";
import assert from "node:assert/strict";
import { normalizeGoogleProfile } from "../src/platform/google-profile.mjs";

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

test("incomplete Google identity is reported with a safe diagnostic code",()=>{
  assert.throws(
    () => normalizeGoogleProfile({ user: { uid: "google-subject-123" } }),
    (error) => error.code === "GOOGLE_IDENTITY_INCOMPLETE"
  );
});
