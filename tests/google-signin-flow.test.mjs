import test from "node:test";
import assert from "node:assert/strict";
import {
  appendAuthDiagnosticEvent, clearAuthDiagnosticEvents, getAuthDiagnosticEvents,
  GOOGLE_SIGN_IN_DISABLED_KEY, isGoogleSignInLocallyEnabled
} from "../src/platform/auth-diagnostics.mjs";
import { createGoogleAuthService, GOOGLE_PROFILE_KEY } from "../src/platform/google-auth.mjs";
import { GOOGLE_SIGN_IN_ABANDONED, GOOGLE_SIGN_IN_BUSY } from "../src/platform/google-signin-session.mjs";

const CLIENT_ID = "1234567890-lopyra-test.apps.googleusercontent.com";
const PROFILE_RESULT = {
  user: { uid: "google-subject-1", displayName: "Test Person", email: "person@example.com" },
  credential: { idToken: "temporary-native-token" }
};

function createMemoryStorage() {
  const values = new Map();
  return {
    values,
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => { values.set(key, String(value)); },
    removeItem: (key) => { values.delete(key); }
  };
}

function createClock() {
  let now = 0;
  let sequence = 1;
  const timers = new Map();
  return {
    now: () => now,
    set(callback, delay) {
      const id = sequence++;
      timers.set(id, { at: now + Math.max(0, delay), callback });
      return id;
    },
    clear(id) { timers.delete(id); },
    advance(ms) {
      now += ms;
      for (;;) {
        let nextId = null;
        let nextAt = Infinity;
        for (const [id, timer] of timers) {
          if (timer.at <= now && timer.at < nextAt) { nextAt = timer.at; nextId = id; }
        }
        if (nextId === null) break;
        const timer = timers.get(nextId);
        timers.delete(nextId);
        timer.callback();
      }
    }
  };
}

function createVisibility() {
  let hidden = false;
  const listeners = new Set();
  return {
    isHidden: () => hidden,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(value) {
      hidden = value;
      for (const listener of [...listeners]) listener(hidden);
    }
  };
}

function createFakeAuth({ rejectOnAbandon = true } = {}) {
  const state = {
    prepared: 0,
    configured: null,
    signInCalls: [],
    abandonCalls: [],
    signOutCalls: 0
  };
  const auth = {
    configure(config) { state.configured = config; },
    async prepare() { state.prepared += 1; },
    signIn({ options }) {
      return new Promise((resolve, reject) => {
        state.signInCalls.push({
          correlationId: options.diagnosticCorrelationId,
          resolve,
          reject,
          settled: false
        });
      });
    },
    async signOut() { state.signOutCalls += 1; }
  };
  const plugin = {
    signIn() {},
    async abandonSignIn({ requestId }) {
      state.abandonCalls.push(requestId);
      if (!rejectOnAbandon) return {};
      const pending = state.signInCalls.find(
        (call) => call.correlationId === requestId && !call.settled);
      if (pending) {
        pending.settled = true;
        const error = new Error("Google sign-in request was abandoned");
        error.code = "auth/abandoned";
        pending.reject(error);
      }
      return {};
    }
  };
  return {
    state,
    module: { auth, AuthProvider: { GOOGLE: "google" }, CapacitorAuthManager: plugin }
  };
}

function createHarness(options = {}) {
  const clock = options.clock || createClock();
  const visibility = options.visibility || createVisibility();
  const storage = options.storage || createMemoryStorage();
  const fake = options.fake || createFakeAuth(options);
  const events = [];
  const service = createGoogleAuthService({
    now: () => clock.now(),
    setTimer: (callback, delay) => clock.set(callback, delay),
    clearTimer: (id) => clock.clear(id),
    loadModule: options.loadModule || (async () => fake.module),
    nativePlugin: async () => fake.module.CapacitorAuthManager,
    clientId: () => CLIENT_ID,
    isSupported: () => true,
    isLocallyEnabled: (target) => isGoogleSignInLocallyEnabled(target),
    diagnostic: (stage, correlationId, error, elapsedMs) => appendAuthDiagnosticEvent({
      stage,
      correlation_id: correlationId,
      elapsed_ms: elapsedMs,
      error_name: error?.name,
      error_code: error?.code
    }),
    dispatch: (name, detail) => events.push({ name, detail }),
    visibility
  });
  return { clock, visibility, storage, fake, events, service };
}

function settleCall(fake, index, value) {
  const call = fake.state.signInCalls[index];
  call.settled = true;
  call.resolve(value);
}

function rejectCall(fake, index, error) {
  const call = fake.state.signInCalls[index];
  call.settled = true;
  call.reject(error);
}

function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

function stages() {
  return getAuthDiagnosticEvents().map((event) => event.stage);
}

test.beforeEach(() => {
  clearAuthDiagnosticEvents();
});

test("success saves only the local profile and leaves the service idle", async () => {
  const harness = createHarness();
  const pending = harness.service.signIn(harness.storage);
  await flush();
  assert.equal(harness.fake.state.signInCalls.length, 1);

  settleCall(harness.fake, 0, PROFILE_RESULT);
  const profile = await pending;

  assert.equal(profile.id, "google-subject-1");
  assert.equal(profile.email, "person@example.com");
  const saved = JSON.parse(harness.storage.getItem(GOOGLE_PROFILE_KEY));
  assert.equal(saved.id, "google-subject-1");
  assert.equal(Object.hasOwn(saved, "idToken"), false);
  assert.equal(harness.service.isPending(), false);
  assert.ok(stages().includes("js-promise-resolve"));
  assert.ok(stages().includes("profile-saved"));
});

test("a native cancellation rejects without saving a profile and leaves the service idle", async () => {
  const harness = createHarness();
  const pending = harness.service.signIn(harness.storage);
  await flush();
  const error = new Error("User cancelled Google sign-in");
  error.code = "auth/user-cancelled";
  rejectCall(harness.fake, 0, error);

  await assert.rejects(pending, (received) => received.code === "auth/user-cancelled");
  assert.equal(harness.storage.getItem(GOOGLE_PROFILE_KEY), null);
  assert.equal(harness.service.isPending(), false);
  assert.ok(stages().includes("js-promise-reject"));
});

test("a native rejection rejects without saving a profile and leaves the service idle", async () => {
  const harness = createHarness();
  const pending = harness.service.signIn(harness.storage);
  await flush();
  const error = new Error("Google sign-in failed");
  error.code = "auth/sign-in-failed";
  rejectCall(harness.fake, 0, error);

  await assert.rejects(pending, (received) => received.code === "auth/sign-in-failed");
  assert.equal(harness.storage.getItem(GOOGLE_PROFILE_KEY), null);
  assert.equal(harness.service.isPending(), false);
});

test("the watchdog never persists the permanent local disabled flag", async () => {
  const harness = createHarness();
  const pending = harness.service.signIn(harness.storage);
  await flush();
  assert.equal(harness.fake.state.signInCalls.length, 1);

  harness.clock.advance(60_000);

  assert.equal(harness.storage.getItem(GOOGLE_SIGN_IN_DISABLED_KEY), null);
  assert.equal(isGoogleSignInLocallyEnabled(harness.storage), true);
  assert.ok(stages().includes("sign-in-timeout-possible-hang"));
  assert.equal(harness.events.filter((event) => event.name === "lopyra:google-signin-timeout").length, 1);
  // The abandoned native call is rejected by the patched plugin, so the attempt settles.
  await assert.rejects(pending, (received) => received.code === GOOGLE_SIGN_IN_ABANDONED);
  assert.equal(harness.storage.getItem(GOOGLE_PROFILE_KEY), null);
  assert.equal(harness.service.isPending(), false);
});

test("after a timeout the next intentional tap can complete a fresh sign-in", async () => {
  const harness = createHarness();
  const first = harness.service.signIn(harness.storage);
  await flush();
  harness.clock.advance(60_000);
  await assert.rejects(first, (received) => received.code === GOOGLE_SIGN_IN_ABANDONED);

  const second = harness.service.signIn(harness.storage);
  await flush();
  assert.equal(harness.fake.state.signInCalls.length, 2);
  settleCall(harness.fake, 1, PROFILE_RESULT);

  const profile = await second;
  assert.equal(profile.id, "google-subject-1");
  assert.equal(harness.storage.getItem(GOOGLE_SIGN_IN_DISABLED_KEY), null);
});

test("time spent in the chooser does not consume the watchdog", async () => {
  const harness = createHarness();
  const pending = harness.service.signIn(harness.storage);
  const pendingRejected = assert.rejects(pending, (received) => received.code === GOOGLE_SIGN_IN_ABANDONED);
  await flush();

  harness.clock.advance(30_000);
  harness.visibility.set(true);          // Google chooser Activity is in front
  harness.clock.advance(10 * 60_000);    // user takes ten minutes choosing
  assert.equal(harness.events.filter((event) => event.name === "lopyra:google-signin-timeout").length, 0);
  assert.equal(harness.storage.getItem(GOOGLE_SIGN_IN_DISABLED_KEY), null);

  // Back in Lopyra with no delivered result: a short grace detects the lost result
  // instead of waiting out the remaining foreground time.
  harness.visibility.set(false);
  harness.clock.advance(4_000);
  assert.equal(harness.events.filter((event) => event.name === "lopyra:google-signin-timeout").length, 0);
  harness.clock.advance(1_000);
  assert.equal(harness.events.filter((event) => event.name === "lopyra:google-signin-timeout").length, 1);

  await pendingRejected;
  assert.equal(harness.storage.getItem(GOOGLE_SIGN_IN_DISABLED_KEY), null);
});

test("a result delivered after returning settles the attempt before the grace expires", async () => {
  const harness = createHarness();
  const pending = harness.service.signIn(harness.storage);
  await flush();

  harness.visibility.set(true);
  harness.clock.advance(5 * 60_000);
  harness.visibility.set(false);
  settleCall(harness.fake, 0, PROFILE_RESULT);

  const profile = await pending;
  assert.equal(profile.id, "google-subject-1");
  harness.clock.advance(60_000);
  assert.equal(harness.events.filter((event) => event.name === "lopyra:google-signin-timeout").length, 0);
  assert.equal(harness.storage.getItem(GOOGLE_SIGN_IN_DISABLED_KEY), null);
});

test("a late success after a timeout is discarded and cannot overwrite the abandoned attempt", async () => {
  const harness = createHarness({ rejectOnAbandon: false });
  const pending = harness.service.signIn(harness.storage);
  await flush();
  harness.clock.advance(60_000);

  settleCall(harness.fake, 0, PROFILE_RESULT);
  await assert.rejects(pending, (received) => received.code === GOOGLE_SIGN_IN_ABANDONED);
  assert.equal(harness.storage.getItem(GOOGLE_PROFILE_KEY), null);
  assert.ok(stages().includes("sign-in-late-result-ignored"));
});

test("a second tap after a cancel starts cleanly once the native call is released", async () => {
  const harness = createHarness();
  const first = harness.service.signIn(harness.storage);
  const firstRejected = assert.rejects(first, (received) => received.code === GOOGLE_SIGN_IN_ABANDONED);
  await flush();
  const abandoned = await harness.service.abandon();
  assert.equal(abandoned.abandoned, true);
  assert.equal(harness.fake.state.abandonCalls.length, 1);
  await firstRejected;
  assert.equal(harness.service.isPending(), false);

  const second = harness.service.signIn(harness.storage);
  await flush();
  assert.equal(harness.fake.state.signInCalls.length, 2);
  settleCall(harness.fake, 1, PROFILE_RESULT);
  const profile = await second;
  assert.equal(profile.id, "google-subject-1");
});

test("a second tap while a stale native attempt hangs abandons it and retries", async () => {
  const harness = createHarness();
  const first = harness.service.signIn(harness.storage);
  const firstRejected = assert.rejects(first, (received) => received.code === GOOGLE_SIGN_IN_ABANDONED);
  await flush();
  assert.equal(harness.fake.state.signInCalls.length, 1);

  // The user taps again after returning to the app; the first chooser is gone.
  const second = harness.service.signIn(harness.storage);
  await flush();
  assert.equal(harness.fake.state.abandonCalls.length, 1);
  await firstRejected;

  await flush();
  assert.equal(harness.fake.state.signInCalls.length, 2);
  settleCall(harness.fake, 1, PROFILE_RESULT);
  const profile = await second;
  assert.equal(profile.id, "google-subject-1");
});

test("a rapid double tap before the native call starts is coalesced into one attempt", async () => {
  let releaseLoad;
  const loadGate = new Promise((resolve) => { releaseLoad = resolve; });
  const harness = createHarness({
    loadModule: async () => { await loadGate; return harness.fake.module; }
  });
  const first = harness.service.signIn(harness.storage);
  const second = harness.service.signIn(harness.storage);
  releaseLoad();
  await flush();
  assert.equal(harness.fake.state.signInCalls.length, 1);
  settleCall(harness.fake, 0, PROFILE_RESULT);
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a.id, "google-subject-1");
  assert.equal(b.id, "google-subject-1");
  assert.equal(harness.fake.state.signInCalls.length, 1);
});

test("a retry reports busy when the native call never releases", async () => {
  const harness = createHarness({ rejectOnAbandon: false });
  const first = harness.service.signIn(harness.storage);
  await flush();
  const second = harness.service.signIn(harness.storage);
  // The retry waits the bounded native release window, then reports busy instead of hanging.
  await flush();
  harness.clock.advance(5_000);
  await assert.rejects(second, (received) => received.code === GOOGLE_SIGN_IN_BUSY);
  settleCall(harness.fake, 0, PROFILE_RESULT);
  await assert.rejects(first, (received) => received.code === GOOGLE_SIGN_IN_ABANDONED);
  assert.equal(harness.storage.getItem(GOOGLE_PROFILE_KEY), null);
});

test("a missing native abandon acknowledgement cannot hang the cancel action", async () => {
  const fake = createFakeAuth({ rejectOnAbandon: false });
  fake.module.CapacitorAuthManager.abandonSignIn = () => new Promise(() => {});
  const harness = createHarness({ fake });
  const first = harness.service.signIn(harness.storage);
  const firstRejected = assert.rejects(first, (received) => received.code === GOOGLE_SIGN_IN_ABANDONED);
  await flush();

  const abandonPromise = harness.service.abandon();
  await flush();
  harness.clock.advance(2_000);
  const result = await abandonPromise;
  assert.equal(result.abandoned, true);
  assert.equal(result.native.requested, false);
  assert.equal(result.native.timedOut, true);

  settleCall(fake, 0, PROFILE_RESULT);
  await firstRejected;
  assert.equal(harness.storage.getItem(GOOGLE_PROFILE_KEY), null);
});

test("sign-out clears the local profile and calls the native provider", async () => {
  const harness = createHarness();
  harness.storage.setItem(GOOGLE_PROFILE_KEY, JSON.stringify({ id: "google-subject-1" }));
  await harness.service.signOut(harness.storage);
  assert.equal(harness.storage.getItem(GOOGLE_PROFILE_KEY), null);
  assert.equal(harness.fake.state.signOutCalls, 1);
  assert.ok(stages().includes("sign-out-complete"));
});

test("the local disabled flag still blocks a direct call without touching the native bridge", async () => {
  const harness = createHarness();
  harness.storage.setItem(GOOGLE_SIGN_IN_DISABLED_KEY, "1");
  await assert.rejects(
    harness.service.signIn(harness.storage),
    (received) => received.code === "GOOGLE_SIGN_IN_LOCALLY_DISABLED");
  assert.equal(harness.fake.state.signInCalls.length, 0);
});
