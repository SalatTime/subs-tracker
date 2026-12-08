import { Capacitor } from "@capacitor/core";
import { normalizeGoogleProfile } from "./google-profile.mjs";
import {
  appendAuthDiagnosticEvent, AUTH_SIGN_IN_TIMEOUT_MS, buildAuthDiagnosticReport, createAuthCorrelationId,
  getAuthDiagnosticEvents, inspectGoogleAuthPreflight, isGoogleSignInLocallyEnabled,
  setGoogleSignInLocallyEnabled
} from "./auth-diagnostics.mjs";
import {
  abandonNativeSignIn, abandonedSignInError, busySignInError, createSignInSession
} from "./google-signin-session.mjs";
export { normalizeGoogleProfile } from "./google-profile.mjs";
export { GOOGLE_SIGN_IN_ABANDONED, GOOGLE_SIGN_IN_BUSY } from "./google-signin-session.mjs";

export const GOOGLE_PROFILE_KEY = "lopyra.google.profile.v1";
const META = 'meta[name="lopyra-google-web-client-id"]';
const CLIENT_ID = /^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;
let configuredClientId = "";
let authManagerPromise = null;
let activeSignInSession = null;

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

async function loadAuthModule(correlationId, operationStartedAt = Date.now()) {
  authDiagnostic("manager-import-start", correlationId, null, Date.now() - operationStartedAt);
  return import("capacitor-auth-manager");
}

async function authManager(correlationId, loadedModule = null, operationStartedAt = Date.now()) {
  if (!isGoogleSignInSupported()) throw new Error("Google sign-in requires the Android app.");
  const clientId = webClientId();
  if (!CLIENT_ID.test(clientId)) throw new Error("Google Web OAuth client ID is not configured.");
  if (authManagerPromise && configuredClientId === clientId) return authManagerPromise;

  configuredClientId = clientId;
  authManagerPromise = (async () => {
    const module = loadedModule || await loadAuthModule(correlationId, operationStartedAt);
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
    authDiagnostic("prepare-start", correlationId, null, Date.now() - operationStartedAt);
    await auth.prepare(AuthProvider.GOOGLE);
    authDiagnostic("prepare-complete", correlationId, null, Date.now() - operationStartedAt);
    return { auth, AuthProvider, nativePlugin: module.CapacitorAuthManager };
  })().catch((error) => {
    authDiagnostic("prepare-failed", correlationId, error, Date.now() - operationStartedAt);
    if (configuredClientId === clientId) {
      configuredClientId = "";
      authManagerPromise = null;
    }
    throw error;
  });
  return authManagerPromise;
}

async function requestNativeSignInAbandon(correlationId, nativePluginOverride = null) {
  let nativePlugin = nativePluginOverride;
  if (!nativePlugin) {
    try {
      const module = await import("capacitor-auth-manager");
      nativePlugin = module.CapacitorAuthManager;
    } catch {}
  }
  const native = await abandonNativeSignIn(nativePlugin, correlationId);
  authDiagnostic(
    !native.supported ? "sign-in-abandon-unsupported"
      : native.requested ? "sign-in-abandoned" : "sign-in-abandon-failed",
    correlationId,
    native.error || null
  );
  return native;
}

export async function signInWithGoogle(storage = localStorage) {
  const correlationId = createAuthCorrelationId();
  const operationStartedAt = Date.now();
  if (!isGoogleSignInLocallyEnabled(storage)) {
    const disabled = new Error("Google sign-in is disabled locally on this device.");
    disabled.code = "GOOGLE_SIGN_IN_LOCALLY_DISABLED";
    authDiagnostic("js-preflight-failed", correlationId, disabled);
    throw disabled;
  }
  if (activeSignInSession && activeSignInSession.isAwaitingNative()) {
    const busy = busySignInError();
    authDiagnostic("js-preflight-failed", correlationId, busy);
    throw busy;
  }

  const session = createSignInSession(correlationId);
  activeSignInSession = session;
  // Start before module import and provider preparation so the complete operation is bounded.
  // The watchdog abandons the JavaScript attempt and asks the patched native plugin to
  // cancel; it never fabricates a native PluginCall settlement.
  const timeout = setTimeout(() => {
    if (!session.isPending()) return;
    session.abandon();
    authDiagnostic("sign-in-timeout-possible-hang", correlationId, null, Date.now() - operationStartedAt);
    setGoogleSignInLocallyEnabled(false, storage);
    void requestNativeSignInAbandon(correlationId).catch(() => {});
    try {
      globalThis.window?.dispatchEvent(new CustomEvent("lopyra:google-signin-disabled", {
        detail: { correlation_id: correlationId }
      }));
    } catch {}
  }, AUTH_SIGN_IN_TIMEOUT_MS);

  try {
    let authModule;
    try {
      authModule = await loadAuthModule(correlationId, operationStartedAt);
    } catch (error) {
      authDiagnostic("js-preflight-failed", correlationId, error);
      throw error;
    }
    const preflight = inspectGoogleAuthPreflight({
      auth: authModule.auth,
      nativePlugin: authModule.CapacitorAuthManager,
      googleProvider: authModule.AuthProvider?.GOOGLE
    });
    if (!preflight.ok) {
      const error = new Error("Google authentication bridge preflight failed.");
      error.name = "AuthPreflightError";
      error.code = "AUTH_PREFLIGHT_FAILED";
      authDiagnostic("js-preflight-failed", correlationId, error);
      throw error;
    }
    authDiagnostic("js-preflight", correlationId, null, Date.now() - operationStartedAt);

    const { auth, AuthProvider } = await authManager(correlationId, authModule, operationStartedAt);
    if (!isGoogleSignInLocallyEnabled(storage)) {
      const stopped = new Error("Google sign-in was disabled after a preparation timeout.");
      stopped.name = "AuthTimeoutError";
      stopped.code = "AUTH_PREFLIGHT_FAILED";
      throw stopped;
    }
    authDiagnostic("sign-in-start", correlationId, null, Date.now() - operationStartedAt);

    // Forward the trace ID through plugin options; the patch-package native instrumentation
    // reads it and correlates ActivityResult and PluginCall settlement in Logcat.
    let result;
    try {
      result = await auth.signIn({
        provider: AuthProvider.GOOGLE,
        options: { diagnosticCorrelationId: correlationId }
      });
    } catch (error) {
      session.finishNative();
      if (session.isAbandoned()) {
        authDiagnostic("sign-in-abandoned", correlationId, error, Date.now() - operationStartedAt);
        throw abandonedSignInError();
      }
      session.settle();
      authDiagnostic("js-promise-reject", correlationId, error, Date.now() - operationStartedAt);
      throw error;
    }
    session.finishNative();
    // A late native success must not overwrite an abandoned attempt or a locally
    // disabled sign-in. This is the app-level guard the 60-second watchdog relies on.
    if (!session.commitResult(() => isGoogleSignInLocallyEnabled(storage))) {
      authDiagnostic("sign-in-late-result-ignored", correlationId, null, Date.now() - operationStartedAt);
      throw abandonedSignInError();
    }
    authDiagnostic("js-promise-resolve", correlationId, null, Date.now() - operationStartedAt);
    const profile = normalizeGoogleProfile(result);
    storage.setItem(GOOGLE_PROFILE_KEY, JSON.stringify(profile));
    authDiagnostic("profile-saved", correlationId, null, Date.now() - operationStartedAt);
    return profile;
  } catch (error) {
    session.settle();
    authDiagnostic("sign-in-failed", correlationId, error, Date.now() - operationStartedAt);
    throw error;
  } finally {
    session.finishNative();
    clearTimeout(timeout);
    if (activeSignInSession === session) activeSignInSession = null;
  }
}

export function isGoogleSignInPending() {
  return Boolean(activeSignInSession && activeSignInSession.isAwaitingNative());
}

/**
 * App-level recovery for an in-flight sign-in. It always abandons the JavaScript
 * attempt so a late native success cannot save a profile. When the installed native
 * patch exposes `abandonSignIn`, it also asks the original PluginCall to be rejected
 * and a pending Credential Manager request to be cancelled. Without that native
 * method the JavaScript attempt is abandoned and a retry stays blocked until the
 * native promise settles; that limitation is recorded by the
 * `sign-in-abandon-unsupported` diagnostic.
 * The native method currently has no acceptance payload, so `native.requested` means
 * the call was sent, not that cancellation was confirmed. The native request is
 * dispatched without blocking the onboarding UI; the JavaScript session is already
 * abandoned before it starts.
 */
export function abandonGoogleSignIn(nativePluginOverride = null) {
  const session = activeSignInSession;
  if (!session || !session.isAwaitingNative()) {
    return { abandoned: false, native: { supported: false, requested: false } };
  }
  const abandoned = session.abandon();
  if (!abandoned && !session.isAbandoned()) {
    return { abandoned: false, native: { supported: false, requested: false } };
  }
  authDiagnostic("sign-in-abandon-requested", session.correlationId);
  void requestNativeSignInAbandon(session.correlationId, nativePluginOverride).catch(() => {});
  return { abandoned: true, native: { requested: true, confirmed: false } };
}

export async function signOutWithGoogle(storage = localStorage) {
  const correlationId = createAuthCorrelationId();
  try {
    if (isGoogleSignInSupported() && isGoogleSignInConfigured()) {
      const { auth, AuthProvider } = await authManager(correlationId);
      authDiagnostic("sign-out-start", correlationId);
      await auth.signOut({ provider: AuthProvider.GOOGLE });
      authDiagnostic("sign-out-complete", correlationId);
    }
  } catch (error) {
    authDiagnostic("sign-out-failed", correlationId, error);
    throw error;
  } finally {
    storage.removeItem(GOOGLE_PROFILE_KEY);
  }
}
