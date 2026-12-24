import { Capacitor } from "@capacitor/core";
import { normalizeGoogleProfile } from "./google-profile.mjs";
import {
  appendAuthDiagnosticEvent, AUTH_SIGN_IN_TIMEOUT_MS, buildAuthDiagnosticReport, createAuthCorrelationId,
  getAuthDiagnosticEvents, inspectGoogleAuthPreflight, isGoogleSignInLocallyEnabled,
  setGoogleSignInLocallyEnabled
} from "./auth-diagnostics.mjs";
import {
  abandonNativeSignIn, abandonedSignInError, busySignInError, createSignInSession,
  GOOGLE_SIGN_IN_ABANDONED, GOOGLE_SIGN_IN_BUSY
} from "./google-signin-session.mjs";
export { normalizeGoogleProfile } from "./google-profile.mjs";
export { GOOGLE_SIGN_IN_ABANDONED, GOOGLE_SIGN_IN_BUSY } from "./google-signin-session.mjs";
export { GOOGLE_SIGN_IN_DISABLED_KEY } from "./auth-diagnostics.mjs";

export const GOOGLE_PROFILE_KEY = "lopyra.google.profile.v1";
const META = 'meta[name="lopyra-google-web-client-id"]';
const CLIENT_ID = /^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;
// How long a retry waits for an abandoned native call to release the vendor's
// in-progress state and the native single-flight slot before it reports busy.
const NATIVE_RELEASE_TIMEOUT_MS = 5000;
// The bridge acknowledgement must never keep a Cancel/dialog action waiting.
const NATIVE_ABANDON_ACK_TIMEOUT_MS = 2000;
// After the chooser closes, a real result crosses the bridge within moments. If the
// native promise is still pending after this grace, the result was lost and the
// attempt is abandoned so the button becomes usable again.
const RESUME_GRACE_MS = 5000;

function authDiagnostic(stage, correlationId, error = null, elapsedMs = undefined) {
  try {
    const event = appendAuthDiagnosticEvent({
      stage,
      correlation_id: correlationId,
      timestamp: new Date().toISOString(),
      elapsed_ms: elapsedMs,
      error_name: error && typeof error.name === "string" ? error.name : undefined,
      error_code: error && typeof error.code === "string" ? error.code : undefined
    });
    console.info("[Lopyra Google Auth]", event);
    return event;
  } catch {
    // Diagnostics must never affect authentication.
    return null;
  }
}

function webClientId() {
  return typeof document === "undefined" ? "" : document.querySelector(META)?.content?.trim() || "";
}
// A sign-in failure becomes one localized message key. Only the stable error code is
// inspected, plus two fixed sentences from our own pinned native patch; the raw native
// message can contain package names, fingerprints or account text and is never shown.
const SIGN_IN_MESSAGE_KEYS = Object.freeze({
  [GOOGLE_SIGN_IN_ABANDONED]: "googleSignInAbandoned",
  [GOOGLE_SIGN_IN_BUSY]: "googleSignInBusy",
  "auth/user-cancelled": "googleSignInCancelled",
  "auth/popup-closed-by-user": "googleSignInCancelled",
  "auth/missing-configuration": "googleSignInConfigError",
  "auth/app-not-authorized": "googleSignInConfigError",
  "auth/invalid-api-key": "googleSignInConfigError",
  "auth/network-error": "googleSignInNetworkError",
  "auth/provider-not-initialized": "googleSignInPlayServicesError",
  "auth/operation-not-allowed": "googleSignInBusy"
});
// A native DEVELOPER_ERROR means no Android OAuth client matches this package + signing
// certificate. Credential Manager's empty chooser is different: it usually means no eligible
// account/credential is on the device, which is recoverable without touching OAuth config.
// The no-credential producer appends a sentence that recommends checking for an Android OAuth
// client, so DEVELOPER_ERROR and the no-credential sentence are matched before that mention.
const DEVELOPER_ERROR_MESSAGE = /developer_error/i;
const NO_CREDENTIAL_MESSAGE = /no google account was offered/i;
const OAUTH_CLIENT_MESSAGE = /android oauth client/i;

/**
 * Picks the user-facing message key for a failed Google sign-in. Never returns error text.
 */
export function googleSignInErrorMessageKey(error) {
  const code = typeof error?.code === "string" ? error.code : "";
  if (SIGN_IN_MESSAGE_KEYS[code]) return SIGN_IN_MESSAGE_KEYS[code];
  const message = typeof error?.message === "string" ? error.message : "";
  if (DEVELOPER_ERROR_MESSAGE.test(message)) return "googleSignInConfigError";
  if (NO_CREDENTIAL_MESSAGE.test(message)) return "googleSignInNoAccount";
  if (OAUTH_CLIENT_MESSAGE.test(message)) return "googleSignInConfigError";
  if (/cancel/i.test(message)) return "googleSignInCancelled";
  return "googleSignInError";
}

export function isGoogleSignInSupported() { return Capacitor.isNativePlatform(); }
export function isGoogleSignInConfigured() { return CLIENT_ID.test(webClientId()); }
export function isGoogleSignInEnabled(storage = localStorage) {
  return isGoogleSignInSupported() && isGoogleSignInConfigured() && isGoogleSignInLocallyEnabled(storage);
}
export function setGoogleSignInEnabled(enabled, storage = localStorage) {
  return setGoogleSignInLocallyEnabled(enabled, storage);
}
export function createGoogleAuthDiagnosticReport(options = {}) {
  return buildAuthDiagnosticReport({
    ...options,
    platform: Capacitor.getPlatform?.() || "unknown",
    oauthConfigured: isGoogleSignInConfigured(),
    events: options.events || getAuthDiagnosticEvents()
  });
}

export function getGoogleProfile(storage = localStorage) {
  try {
    const p = JSON.parse(storage.getItem(GOOGLE_PROFILE_KEY) || "null");
    if (!p || typeof p !== "object" || typeof p.id !== "string" || !p.id) return null;
    return {
      id: p.id,
      name: typeof p.name === "string" ? p.name : "",
      email: typeof p.email === "string" ? p.email : "",
      imageUrl: typeof p.imageUrl === "string" && /^https:\/\//i.test(p.imageUrl) ? p.imageUrl : null,
      connectedAt: typeof p.connectedAt === "string" ? p.connectedAt : ""
    };
  } catch { return null; }
}

function createDocumentVisibility() {
  if (typeof document === "undefined" || typeof document.addEventListener !== "function") return null;
  return {
    isHidden: () => document.visibilityState === "hidden",
    subscribe(listener) {
      const handler = () => listener(document.visibilityState === "hidden");
      document.addEventListener("visibilitychange", handler);
      return () => document.removeEventListener("visibilitychange", handler);
    }
  };
}

function dispatchWindowEvent(name, detail) {
  try {
    if (typeof CustomEvent !== "function") return;
    globalThis.window?.dispatchEvent(new CustomEvent(name, { detail }));
  } catch {}
}

async function loadAuthModule(correlationId, operationStartedAt = Date.now()) {
  authDiagnostic("manager-import-start", correlationId, null, Date.now() - operationStartedAt);
  return import("capacitor-auth-manager");
}

const DEFAULT_RUNTIME = {
  now: () => Date.now(),
  setTimer: (callback, delay) => setTimeout(callback, delay),
  clearTimer: (id) => clearTimeout(id),
  loadModule: (correlationId, operationStartedAt = Date.now()) =>
    loadAuthModule(correlationId, operationStartedAt),
  nativePlugin: async () => {
    try {
      return (await import("capacitor-auth-manager")).CapacitorAuthManager;
    } catch { return null; }
  },
  clientId: webClientId,
  isSupported: isGoogleSignInSupported,
  isLocallyEnabled: isGoogleSignInLocallyEnabled,
  diagnostic: authDiagnostic,
  dispatch: dispatchWindowEvent,
  visibility: createDocumentVisibility()
};

/**
 * Creates an isolated sign-in service. The app uses the module-level singleton below;
 * tests inject a fake runtime to exercise the real orchestration deterministically.
 */
export function createGoogleAuthService(overrides = {}) {
  const runtime = { ...DEFAULT_RUNTIME, ...overrides };
  const managerCache = new WeakMap();
  let active = null;

  function diagnostic(stage, correlationId, error = null, elapsedMs = undefined) {
    return runtime.diagnostic(stage, correlationId, error, elapsedMs);
  }

  async function prepareManager(correlationId, module, operationStartedAt) {
    const clientId = runtime.clientId();
    if (!CLIENT_ID.test(clientId)) throw new Error("Google Web OAuth client ID is not configured.");
    const cached = managerCache.get(module);
    if (cached && cached.clientId === clientId) return cached.promise;

    const entry = { clientId, promise: null };
    entry.promise = (async () => {
      const { auth, AuthProvider } = module;
      auth.configure({
        providers: {
          [AuthProvider.GOOGLE]: {
            clientId,
            serverClientId: clientId,
            scopes: ["openid", "email", "profile"],
            // Legacy GoogleSignIn account chooser first; Credential Manager is the fallback.
            androidFlow: "auto"
          }
        },
        // Only non-secret profile metadata is saved by Lopyra; native credentials stay in memory.
        persistence: "memory",
        enableLogging: false
      });
      diagnostic("prepare-start", correlationId, null, runtime.now() - operationStartedAt);
      await auth.prepare(AuthProvider.GOOGLE);
      diagnostic("prepare-complete", correlationId, null, runtime.now() - operationStartedAt);
      return { auth, AuthProvider, nativePlugin: module.CapacitorAuthManager };
    })().catch((error) => {
      diagnostic("prepare-failed", correlationId, error, runtime.now() - operationStartedAt);
      if (managerCache.get(module) === entry) managerCache.delete(module);
      throw error;
    });
    managerCache.set(module, entry);
    return entry.promise;
  }

  /** Bounds a bridge call so a missing native response cannot hang the UI action. */
  function withAckTimeout(promise) {
    return new Promise((resolve) => {
      let done = false;
      const timer = runtime.setTimer(() => {
        if (done) return;
        done = true;
        resolve({ supported: true, requested: false, timedOut: true });
      }, NATIVE_ABANDON_ACK_TIMEOUT_MS);
      promise.then((value) => {
        if (done) return;
        done = true;
        runtime.clearTimer(timer);
        resolve(value);
      }, (error) => {
        if (done) return;
        done = true;
        runtime.clearTimer(timer);
        resolve({ supported: true, requested: false, error });
      });
    });
  }

  function requestNativeAbandon(correlationId, nativePluginOverride = null) {
    return (async () => {
      const nativePlugin = nativePluginOverride || await runtime.nativePlugin(correlationId);
      const native = await withAckTimeout(abandonNativeSignIn(nativePlugin, correlationId));
      diagnostic(
        !native.supported ? "sign-in-abandon-unsupported"
          : native.requested ? "sign-in-abandoned" : "sign-in-abandon-failed",
        correlationId,
        native.error || null
      );
      return native;
    })().catch(() => ({ supported: false, requested: false }));
  }

  /** Sends at most one native abandon per attempt, even when watchdog and cancel race. */
  function abandonOnce(session, nativePluginOverride = null) {
    if (!session.nativeAbandonPromise) {
      session.nativeAbandonPromise = requestNativeAbandon(
        session.correlationId, nativePluginOverride);
    }
    return session.nativeAbandonPromise;
  }

  /**
   * Counts only foreground time. The Google chooser is a separate Activity, so the
   * WebView is hidden while the user is choosing an account; that time must not
   * consume the watchdog. Returning resumes with the time that was left, so a
   * rotation or a short background trip neither resets nor extends the timeout.
   */
  function startWatchdog(session, onTimeout) {
    let remaining = AUTH_SIGN_IN_TIMEOUT_MS;
    let armedAt = 0;
    let timer = null;

    const fire = () => {
      timer = null;
      if (!session.isPending()) return;
      session.abandon();
      onTimeout();
    };
    const arm = () => {
      armedAt = runtime.now();
      timer = runtime.setTimer(fire, remaining);
    };
    const pause = () => {
      if (timer === null) return;
      runtime.clearTimer(timer);
      timer = null;
      remaining = Math.max(0, remaining - (runtime.now() - armedAt));
    };
    const resume = () => {
      if (timer !== null || !session.isPending()) return;
      if (session.nativeStarted) remaining = Math.min(remaining, RESUME_GRACE_MS);
      if (remaining <= 0) fire();
      else arm();
    };

    const visibility = runtime.visibility;
    let unsubscribe = null;
    if (visibility && typeof visibility.subscribe === "function") {
      if (!visibility.isHidden()) arm();
      unsubscribe = visibility.subscribe((hidden) => (hidden ? pause() : resume()));
    } else {
      arm();
    }
    return () => {
      if (timer !== null) {
        runtime.clearTimer(timer);
        timer = null;
      }
      if (unsubscribe) unsubscribe();
    };
  }

  async function runAttempt(session, storage) {
    const operationStartedAt = runtime.now();
    const stopWatchdog = startWatchdog(session, () => {
      diagnostic("sign-in-timeout-possible-hang", session.correlationId, null,
        runtime.now() - operationStartedAt);
      void abandonOnce(session).catch(() => {});
      // Recoverable, not a permanent device-wide disable: the attempt is abandoned,
      // so a late native result still cannot be committed, and the UI may retry.
      runtime.dispatch("lopyra:google-signin-timeout", {
        correlation_id: session.correlationId
      });
    });

    try {
      let module;
      try {
        module = await runtime.loadModule(session.correlationId, operationStartedAt);
      } catch (error) {
        diagnostic("js-preflight-failed", session.correlationId, error);
        throw error;
      }
      const preflight = inspectGoogleAuthPreflight({
        auth: module.auth,
        nativePlugin: module.CapacitorAuthManager,
        googleProvider: module.AuthProvider?.GOOGLE
      });
      if (!preflight.ok) {
        const error = new Error("Google authentication bridge preflight failed.");
        error.name = "AuthPreflightError";
        error.code = "AUTH_PREFLIGHT_FAILED";
        diagnostic("js-preflight-failed", session.correlationId, error);
        throw error;
      }
      diagnostic("js-preflight", session.correlationId, null, runtime.now() - operationStartedAt);

      const { auth, AuthProvider } = await prepareManager(
        session.correlationId, module, operationStartedAt);
      // The watchdog may have abandoned the attempt while the module was loading.
      if (!session.isPending()) throw abandonedSignInError();

      session.markNativeStarted();
      diagnostic("sign-in-start", session.correlationId, null, runtime.now() - operationStartedAt);

      let result;
      try {
        result = await auth.signIn({
          provider: AuthProvider.GOOGLE,
          options: { diagnosticCorrelationId: session.correlationId }
        });
      } catch (error) {
        session.finishNative();
        if (session.isAbandoned()) {
          diagnostic("sign-in-abandoned", session.correlationId, error,
            runtime.now() - operationStartedAt);
          throw abandonedSignInError();
        }
        session.settle();
        diagnostic("js-promise-reject", session.correlationId, error,
          runtime.now() - operationStartedAt);
        throw error;
      }
      session.finishNative();
      // A late native success must not overwrite an abandoned attempt. The watchdog
      // no longer disables the whole feature, so the abandoned session is the guard.
      if (!session.commitResult(() => runtime.isLocallyEnabled(storage))) {
        diagnostic("sign-in-late-result-ignored", session.correlationId, null,
          runtime.now() - operationStartedAt);
        throw abandonedSignInError();
      }
      diagnostic("js-promise-resolve", session.correlationId, null,
        runtime.now() - operationStartedAt);
      const profile = normalizeGoogleProfile(result);
      storage.setItem(GOOGLE_PROFILE_KEY, JSON.stringify(profile));
      diagnostic("profile-saved", session.correlationId, null, runtime.now() - operationStartedAt);
      return profile;
    } catch (error) {
      session.settle();
      diagnostic("sign-in-failed", session.correlationId, error, runtime.now() - operationStartedAt);
      throw error;
    } finally {
      session.finishNative();
      stopWatchdog();
    }
  }

  /** Abandons a stale attempt and waits (bounded) for the native call to be released. */
  async function releaseAttempt(session) {
    if (session.isPending()) session.abandon();
    if (!session.isAbandoned()) return;
    diagnostic("sign-in-abandon-requested", session.correlationId);
    await abandonOnce(session);
    if (session.isAwaitingNative()) {
      const released = await session.whenNativeSettled(NATIVE_RELEASE_TIMEOUT_MS,
        { set: runtime.setTimer, clear: runtime.clearTimer });
      if (!released) throw busySignInError();
    }
  }

  async function signIn(storage = localStorage) {
    const correlationId = createAuthCorrelationId();
    if (!runtime.isLocallyEnabled(storage)) {
      const disabled = new Error("Google sign-in is disabled locally on this device.");
      disabled.code = "GOOGLE_SIGN_IN_LOCALLY_DISABLED";
      diagnostic("js-preflight-failed", correlationId, disabled);
      throw disabled;
    }
    if (active) {
      // A rapid double tap before the native call starts is the same attempt.
      if (!active.nativeStarted && active.isPending()) return active.promise;
      // The user can only tap while the chooser is gone, so an unresolved native
      // attempt is stale: abandon it and wait for the native release before retrying.
      await releaseAttempt(active);
    }

    const session = createSignInSession(correlationId);
    active = session;
    session.promise = runAttempt(session, storage);
    try {
      return await session.promise;
    } finally {
      if (active === session) active = null;
    }
  }

  async function abandon(nativePluginOverride = null) {
    const session = active;
    if (!session || !session.isAwaitingNative()) {
      return { abandoned: false, native: { supported: false, requested: false } };
    }
    const abandoned = session.abandon();
    if (!abandoned && !session.isAbandoned()) {
      return { abandoned: false, native: { supported: false, requested: false } };
    }
    diagnostic("sign-in-abandon-requested", session.correlationId);
    const native = await abandonOnce(session, nativePluginOverride);
    return { abandoned: true, native };
  }

  function isPending() {
    return Boolean(active && active.isPending());
  }

  async function signOut(storage = localStorage) {
    const correlationId = createAuthCorrelationId();
    try {
      if (active && active.isAwaitingNative()) await releaseAttempt(active).catch(() => {});
      const clientId = runtime.clientId();
      if (runtime.isSupported() && CLIENT_ID.test(clientId)) {
        const startedAt = runtime.now();
        const module = await runtime.loadModule(correlationId, startedAt);
        const { auth, AuthProvider } = await prepareManager(correlationId, module, startedAt);
        diagnostic("sign-out-start", correlationId);
        await auth.signOut({ provider: AuthProvider.GOOGLE });
        diagnostic("sign-out-complete", correlationId);
      }
    } catch (error) {
      diagnostic("sign-out-failed", correlationId, error);
      throw error;
    } finally {
      storage.removeItem(GOOGLE_PROFILE_KEY);
    }
  }

  return { signIn, abandon, isPending, signOut };
}

const defaultService = createGoogleAuthService();

export function signInWithGoogle(storage = localStorage) {
  return defaultService.signIn(storage);
}

export function isGoogleSignInPending() {
  return defaultService.isPending();
}

/**
 * App-level recovery for an in-flight sign-in. It always abandons the JavaScript
 * attempt so a late native success cannot save a profile. When the installed native
 * patch exposes `abandonSignIn`, it also asks the original PluginCall to be rejected
 * and a pending Credential Manager request to be cancelled. The call is awaited so
 * the caller knows whether the native bridge acknowledged the abandonment; a retry
 * then waits for that release instead of being rejected as busy.
 */
export function abandonGoogleSignIn(nativePluginOverride = null) {
  return defaultService.abandon(nativePluginOverride);
}

export function signOutWithGoogle(storage = localStorage) {
  return defaultService.signOut(storage);
}
