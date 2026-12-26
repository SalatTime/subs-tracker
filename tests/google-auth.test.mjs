import test from "node:test";
import assert from "node:assert/strict";
import {
  buildGoogleAuthDiagnostic,
  formatGoogleAuthDiagnostic,
  googleAuthErrorReport,
  normalizeGoogleProfile
} from "../src/platform/google-auth.mjs";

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

test("the sign-in diagnostic keeps native stage/name/code/message and package plus signing SHA-1", () => {
  const message = "Legacy Google Sign-In status 10 (DEVELOPER_ERROR): package=com.salattime.lopyra, "
    + "signing SHA-1=09:D3:E4:EF:44:67:4C:94:03:B4:BA:E8:6F:E1:1C:A9:B4:F4:11:56";
  const diagnostic = buildGoogleAuthDiagnostic("native-sign-in", {
    name: "AuthError",
    code: "auth/missing-configuration",
    message
  });
  assert.equal(diagnostic.schema, "lopyra.google-auth-error.v1");
  assert.equal(diagnostic.stage, "native-sign-in");
  assert.equal(diagnostic.name, "AuthError");
  assert.equal(diagnostic.code, "auth/missing-configuration");
  assert.match(diagnostic.message, /DEVELOPER_ERROR/);
  assert.match(diagnostic.message, /package=com\.salattime\.lopyra/);
  assert.match(diagnostic.message, /09:D3:E4:EF:44:67:4C:94:03:B4:BA:E8:6F:E1:1C:A9:B4:F4:11:56/);
});

test("the sign-in diagnostic scrubs tokens, email, account ids, client ids and secrets", () => {
  const message = "failure serverClientId=232393832492-qnmcljec03spp72inphuu9l986n84kp5.apps.googleusercontent.com "
    + "email=person@example.com idToken=eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123456 "
    + "Authorization: Bearer abcdefghijklmnopqrstuvwxyz uid=google-subject-1 client_secret=GOCSPX-abcdefghijkl "
    + "token=plain-generic-token-value account_id=1234567890 password=hunter2";
  const report = formatGoogleAuthDiagnostic(buildGoogleAuthDiagnostic("native-sign-in", {
    name: "AuthError",
    code: "auth/sign-in-failed",
    message
  }));
  assert.match(report, /stage: native-sign-in/);
  assert.match(report, /code: auth\/sign-in-failed/);
  assert.doesNotMatch(report, /232393832492/);
  assert.doesNotMatch(report, /person@example\.com/);
  assert.doesNotMatch(report, /eyJhbGciOiJSUzI1NiJ9/);
  assert.doesNotMatch(report, /abcdefghijklmnopqrstuvwxyz/);
  assert.doesNotMatch(report, /google-subject-1/);
  assert.doesNotMatch(report, /1234567890/);
  assert.doesNotMatch(report, /GOCSPX-abcdefghijkl/);
  assert.doesNotMatch(report, /plain-generic-token-value/);
  assert.doesNotMatch(report, /hunter2/);
  assert.match(report, /\[redacted-client-id\]/);
  assert.match(report, /\[redacted-email\]/);
  assert.match(report, /idToken=\[redacted\]/);
  assert.match(report, /token=\[redacted\]/);
});

test("a thrown native error carries its own readable report without remapping the code", () => {
  const error = new Error("Credential Manager: NoCredentialException [28444]");
  error.name = "AuthError";
  error.code = "auth/sign-in-failed";
  error.lopyraDiagnostic = buildGoogleAuthDiagnostic("native-sign-in", error);
  const report = googleAuthErrorReport(error);
  assert.match(report, /^Lopyra Google sign-in error/);
  assert.match(report, /name: AuthError/);
  assert.match(report, /code: auth\/sign-in-failed/);
  assert.match(report, /Credential Manager: NoCredentialException/);
});

test("a pre-attached diagnostic is rebuilt and sanitized instead of trusted", () => {
  const report = googleAuthErrorReport({
    lopyraDiagnostic: {
      schema: "attacker-schema",
      stage: "native-sign-in\ninjected",
      name: "AuthError",
      code: "auth/missing-configuration",
      message: "email=person@example.com idToken=eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123456 "
        + "serverClientId=232393832492-qnmcljec03spp72inphuu9l986n84kp5.apps.googleusercontent.com",
      extra: "must-not-appear"
    }
  });
  assert.match(report, /schema: lopyra\.google-auth-error\.v1/);
  assert.match(report, /stage: native-sign-in injected/);
  assert.doesNotMatch(report, /attacker-schema/);
  assert.doesNotMatch(report, /person@example\.com/);
  assert.doesNotMatch(report, /232393832492/);
  assert.doesNotMatch(report, /must-not-appear/);
});

test("a hostile diagnostic getter cannot prevent an error report", () => {
  const diagnostic = {};
  Object.defineProperty(diagnostic, "message", { get() { throw new Error("hostile getter"); } });
  const report = googleAuthErrorReport({ lopyraDiagnostic: diagnostic });
  assert.match(report, /stage: unknown/);
  assert.match(report, /code: unknown/);
});

test("an unannotated error still produces a report with the unknown stage", () => {
  const report = googleAuthErrorReport(new Error("plain failure"));
  assert.match(report, /stage: unknown/);
  assert.match(report, /code: unknown/);
  assert.match(report, /plain failure/);
});
