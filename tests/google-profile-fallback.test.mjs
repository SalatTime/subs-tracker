import test from "node:test";
import assert from "node:assert/strict";
import { normalizeGoogleProfile } from "../src/platform/google-profile.mjs";

const b64url = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const idToken = (claims) => `header.${b64url(claims)}.signature`;
const googleResult = ({ user = {}, token = "temporary-token", ...rest } = {}) => ({
  ...rest,
  user: { uid: "google-subject-1", ...user },
  credential: { idToken: token }
});

test("uses every supported Google photo casing and location", () => {
  const cases = [
    ["user.photoURL", googleResult({ user: { photoURL: "https://google.example/a.png" } })],
    ["user.photoUrl", googleResult({ user: { photoUrl: "https://google.example/b.png" } })],
    ["provider photoURL", googleResult({ user: { providerData: [{ providerId: "google.com", photoURL: "https://google.example/c.png" }] } })],
    ["provider photoUrl", googleResult({ user: { providerData: [{ providerId: "google.com", photoUrl: "https://google.example/d.png" }] } })],
    ["additionalUserInfo.profile.picture", googleResult({ additionalUserInfo: { profile: { picture: "https://google.example/e.png" } } })],
    ["result.profile.picture", googleResult({ profile: { picture: "https://google.example/f.png" } })]
  ];
  for (const [label, result] of cases) {
    assert.match(normalizeGoogleProfile(result).imageUrl, /^https:\/\/google\.example\//, label);
  }
});

test("prefers the Google provider over another provider and keeps top-level photoURL first", () => {
  const provider = normalizeGoogleProfile(googleResult({
    user: {
      providerData: [
        { providerId: "facebook.com", photoURL: "https://other.example/fb.png" },
        { providerId: "google.com", photoUrl: "https://google.example/google.png" }
      ]
    }
  }));
  assert.equal(provider.imageUrl, "https://google.example/google.png");
  const topLevel = normalizeGoogleProfile(googleResult({
    user: { photoURL: "https://google.example/top.png", photoUrl: "https://google.example/lower.png" }
  }));
  assert.equal(topLevel.imageUrl, "https://google.example/top.png");
});

test("decodes only the JWT payload to use the Google picture claim", () => {
  const profile = normalizeGoogleProfile(googleResult({
    token: idToken({ picture: "https://lh3.googleusercontent.com/jwt-avatar.png", name: "JWT Name", email: "jwt@example.com" })
  }));
  assert.equal(profile.imageUrl, "https://lh3.googleusercontent.com/jwt-avatar.png");
  assert.equal(Object.hasOwn(profile, "idToken"), false);
  assert.doesNotMatch(JSON.stringify(profile), /header\.|signature/);
});

test("JWT name and email claims are only used when the user object lacks them", () => {
  const token = idToken({ picture: "https://google.example/jwt.png", name: "Claim Name", email: "claim@example.com" });
  const fallback = normalizeGoogleProfile(googleResult({ token }));
  assert.equal(fallback.name, "Claim Name");
  assert.equal(fallback.email, "claim@example.com");
  const preferred = normalizeGoogleProfile(googleResult({
    user: { displayName: "User Name", email: "user@example.com" },
    token
  }));
  assert.equal(preferred.name, "User Name");
  assert.equal(preferred.email, "user@example.com");
});

test("rejects insecure or malformed photo URLs from every source", () => {
  const insecure = [
    googleResult({ user: { photoURL: "http://google.example/a.png" } }),
    googleResult({ user: { photoUrl: "http://google.example/b.png" } }),
    googleResult({ user: { providerData: [{ providerId: "google.com", photoURL: "http://google.example/c.png" }] } }),
    googleResult({ additionalUserInfo: { profile: { picture: "http://google.example/d.png" } } }),
    googleResult({ profile: { picture: "javascript:alert(1)" } }),
    googleResult({ profile: { picture: "https://" } }),
    googleResult({ profile: { picture: "   " } })
  ];
  for (const result of insecure) {
    assert.equal(normalizeGoogleProfile(result).imageUrl, null, JSON.stringify(result));
  }
  const jwtInsecure = normalizeGoogleProfile(googleResult({
    token: idToken({ picture: "http://google.example/jwt.png" })
  }));
  assert.equal(jwtInsecure.imageUrl, null);
});

test("a malformed JWT payload is ignored without breaking normalization", () => {
  const profile = normalizeGoogleProfile(googleResult({ user: { displayName: "Still Here" }, token: "not-a-jwt" }));
  assert.equal(profile.name, "Still Here");
  assert.equal(profile.imageUrl, null);
  const badJson = normalizeGoogleProfile(googleResult({ token: "h.%%%.s" }));
  assert.equal(badJson.imageUrl, null);
});
