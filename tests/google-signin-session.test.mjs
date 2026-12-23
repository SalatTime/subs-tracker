import test from "node:test";
import assert from "node:assert/strict";
import {
  abandonNativeSignIn,
  abandonedSignInError,
  busySignInError,
  createSignInSession,
  GOOGLE_SIGN_IN_ABANDONED,
  GOOGLE_SIGN_IN_BUSY
} from "../src/platform/google-signin-session.mjs";

const ID = "123e4567-e89b-42d3-a456-426614174000";

test("a resolved native result commits exactly once", () => {
  const session = createSignInSession(ID);
  assert.equal(session.commitResult(() => true), true);
  assert.equal(session.commitResult(() => true), false);
  assert.equal(session.state, "settled");
  assert.equal(session.abandon(), false);
});

test("a late native result is discarded after abandonment", () => {
  const session = createSignInSession(ID);
  assert.equal(session.abandon(), true);
  assert.equal(session.commitResult(() => true), false);
  assert.equal(session.state, "abandoned");
});

test("a locally disabled sign-in cannot commit a late profile", () => {
  const session = createSignInSession(ID);
  assert.equal(session.commitResult(() => false), false);
  assert.equal(session.isPending(), true);
  assert.equal(session.settle(), true);
  assert.equal(session.commitResult(() => true), false);
});

test("native resolve before the watchdog wins, and abandonment then becomes a no-op", async () => {
  const session = createSignInSession(ID);
  const native = Promise.resolve({ user: { uid: "subject" } });
  const result = await native;
  session.finishNative();
  assert.equal(session.commitResult(() => true), true);
  assert.equal(session.abandon(), false);
  assert.equal(session.nativeSettled, true);
  assert.equal(result.user.uid, "subject");
});

test("abandonment before native resolve prevents profile persistence", async () => {
  const session = createSignInSession(ID);
  let releaseNative;
  const native = new Promise((resolve) => { releaseNative = resolve; });
  assert.equal(session.abandon(), true);
  releaseNative({ user: { uid: "late" } });
  await native;
  session.finishNative();
  assert.equal(session.commitResult(() => true), false);
  assert.equal(session.state, "abandoned");
});

test("the watchdog path abandons and blocks a late success even when storage still reads enabled", () => {
  const session = createSignInSession(ID);
  // The watchdog marks the JavaScript attempt abandoned before the native promise settles.
  assert.equal(session.abandon(), true);
  // A storage read that still says enabled must not override the abandonment.
  assert.equal(session.commitResult(() => true), false);
});

test("abandoned and busy errors carry stable local codes", () => {
  assert.equal(abandonedSignInError().code, GOOGLE_SIGN_IN_ABANDONED);
  assert.equal(busySignInError().code, GOOGLE_SIGN_IN_BUSY);
  assert.equal(abandonedSignInError().name, "AuthAbandonedError");
  assert.equal(busySignInError().name, "AuthBusyError");
});

test("native abandon is called with the same diagnostic UUID and reports success", async () => {
  const calls = [];
  const plugin = {
    async abandonSignIn(options) {
      calls.push(options);
      return { ok: true };
    }
  };
  const result = await abandonNativeSignIn(plugin, ID);
  assert.deepEqual(calls, [{ requestId: ID }]);
  assert.deepEqual(result, { supported: true, requested: true });
});

test("native abandon is not attempted when the plugin has no method", async () => {
  const result = await abandonNativeSignIn({}, ID);
  assert.deepEqual(result, { supported: false, requested: false });
  assert.deepEqual(await abandonNativeSignIn(null, ID), { supported: false, requested: false });
});

test("a failed native abandon is reported without pretending cancellation succeeded", async () => {
  const error = new Error("bridge unavailable");
  const plugin = { async abandonSignIn() { throw error; } };
  const result = await abandonNativeSignIn(plugin, ID);
  assert.equal(result.supported, true);
  assert.equal(result.requested, false);
  assert.equal(result.error, error);
});

test("JavaScript abandonment does not fabricate native settlement", () => {
  const session = createSignInSession(ID);
  assert.equal(session.isAwaitingNative(), true);
  assert.equal(session.abandon(), true);
  assert.equal(session.isAwaitingNative(), true);
  assert.equal(session.commitResult(() => true), false);
  session.finishNative();
  assert.equal(session.isAwaitingNative(), false);
});

test("a session reports native start and native settlement for retry gating", async () => {
  const session = createSignInSession(ID);
  assert.equal(session.nativeStarted, false);
  session.markNativeStarted();
  assert.equal(session.nativeStarted, true);
  const wait = session.whenNativeSettled(0);
  session.finishNative();
  assert.equal(await wait, true);
  assert.equal(session.isAwaitingNative(), false);
});

test("the native release wait times out instead of hanging on an unsettled call", async () => {
  const session = createSignInSession(ID);
  session.abandon();
  let fireTimer = null;
  const wait = session.whenNativeSettled(5000, {
    set: (callback) => { fireTimer = callback; return 1; },
    clear: () => {}
  });
  assert.equal(typeof fireTimer, "function");
  fireTimer();
  assert.equal(await wait, false);
  assert.equal(session.isAwaitingNative(), true);
});
