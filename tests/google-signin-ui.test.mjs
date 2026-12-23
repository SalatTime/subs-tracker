import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("the watchdog path never persists the permanent local disabled flag", async () => {
  const [auth, diagnostics] = await Promise.all([
    read("src/platform/google-auth.mjs"),
    read("src/platform/auth-diagnostics.mjs")
  ]);
  assert.doesNotMatch(auth, /setGoogleSignInLocallyEnabled\(false/);
  assert.doesNotMatch(auth, /GOOGLE_SIGN_IN_DISABLED_KEY[^\n]*setItem/);
  // The flag helpers still exist for backwards-compatible storage reads only.
  assert.match(diagnostics, /export const GOOGLE_SIGN_IN_DISABLED_KEY/);
});

test("the app shows a localized recoverable timeout and clears its busy state", async () => {
  const [app, messages] = await Promise.all([
    read("src/app.mjs"),
    read("src/i18n/messages.mjs")
  ]);
  assert.match(app, /addEventListener\("lopyra:google-signin-timeout"/);
  assert.match(app, /translate\("googleSignInTimeout", locale\)/);
  assert.match(app, /googleSignInInFlight = false;/);
  assert.match(app, /googleSignInAttempt \+= 1;/);
  assert.doesNotMatch(app, /addEventListener\("lopyra:google-signin-disabled"/);
  for (const locale of ["en", "ar", "fr", "es", "de", "pt"]) {
    assert.ok(messages.includes("googleSignInTimeout:"), `missing timeout copy for ${locale}`);
  }
  assert.equal((messages.match(/googleSignInTimeout:/g) || []).length, 6);
});

test("a stale attempt cannot clear the busy state of the attempt that replaced it", async () => {
  const app = await read("src/app.mjs");
  assert.match(app, /const isCurrent = \(\) => attempt === googleSignInAttempt;/);
  assert.match(app, /finally \{\s*if \(!isCurrent\(\)\) return;\s*googleSignInInFlight = false;/);
  assert.match(app, /await signInWithGoogle\(localStorage\);\s*if \(!isCurrent\(\)\) return;/);
});

test("a stale local disabled flag is cleared on startup so upgraded users recover", async () => {
  const app = await read("src/app.mjs");
  assert.match(app, /localStorage\.getItem\(GOOGLE_SIGN_IN_DISABLED_KEY\) === "1"/);
  assert.match(app, /setGoogleSignInEnabled\(true, localStorage\)/);
});

test("the app routes native auth failures through the actionable message classifier", async () => {
  const app = await read("src/app.mjs");
  assert.match(app, /googleSignInErrorMessageKey/);
  assert.match(app, /translate\(googleSignInErrorMessageKey\(error\), locale\)/);
  assert.doesNotMatch(app, /reason === "GOOGLE_SIGN_IN_ABANDONED"/);
});
