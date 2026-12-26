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


test("uses the Google provider avatar when the top-level photoURL is absent", () => {
  const profile = normalizeGoogleProfile({
    user: {
      uid: "google-subject-456",
      providerData: [{ providerId: "google.com", photoURL: "https://google.example/avatar.jpg" }]
    },
    credential: { idToken: "temporary-token" }
  });
  assert.equal(profile.imageUrl, "https://google.example/avatar.jpg");
});

test("falls back to the Google profile picture claim and rejects insecure URLs", () => {
  const profile = normalizeGoogleProfile({
    user: { uid: "google-subject-789" },
    additionalUserInfo: { profile: { picture: "https://google.example/profile.png" } },
    credential: { idToken: "temporary-token" }
  });
  assert.equal(profile.imageUrl, "https://google.example/profile.png");
  const insecure = normalizeGoogleProfile({
    user: { uid: "google-subject-999" },
    additionalUserInfo: { profile: { picture: "http://example.com/avatar.png" } },
    credential: { idToken: "temporary-token" }
  });
  assert.equal(insecure.imageUrl, null);
});
