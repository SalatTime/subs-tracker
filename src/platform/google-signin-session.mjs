export const GOOGLE_SIGN_IN_ABANDONED = "GOOGLE_SIGN_IN_ABANDONED";
export const GOOGLE_SIGN_IN_BUSY = "GOOGLE_SIGN_IN_BUSY";

/**
 * Tracks one JavaScript-visible Google sign-in attempt.
 *
 * The native PluginCall can settle only once, but the JavaScript layer still needs
 * its own terminal state: a 60-second watchdog or an explicit user cancellation may
 * abandon the attempt while the native promise is still pending. A late native
 * success must never be committed after that point.
 */
export function createSignInSession(correlationId) {
  let state = "pending";
  let nativeSettled = false;

  const session = {
    correlationId,
    get state() { return state; },
    get nativeSettled() { return nativeSettled; },
    isPending() { return state === "pending"; },
    isAbandoned() { return state === "abandoned"; },
    isAwaitingNative() { return !nativeSettled; },
    abandon() {
      if (state !== "pending") return false;
      state = "abandoned";
      return true;
    },
    settle() {
      if (state !== "pending") return false;
      state = "settled";
      return true;
    },
    /**
     * Commits a resolved native result exactly once, and only while this attempt is
     * still active and local sign-in was not disabled by the watchdog meanwhile.
     */
    commitResult(isLocallyEnabled) {
      if (state !== "pending") return false;
      if (typeof isLocallyEnabled === "function" && isLocallyEnabled() !== true) return false;
      state = "settled";
      return true;
    },
    finishNative() { nativeSettled = true; }
  };
  return session;
}

export function abandonedSignInError() {
  const error = new Error("Google sign-in was abandoned before a result was committed.");
  error.name = "AuthAbandonedError";
  error.code = GOOGLE_SIGN_IN_ABANDONED;
  return error;
}

export function busySignInError() {
  const error = new Error("A previous Google sign-in is still finishing.");
  error.name = "AuthBusyError";
  error.code = GOOGLE_SIGN_IN_BUSY;
  return error;
}

/**
 * Asks the native plugin to abandon a request when the patched plugin exposes it.
 * PR6 adds a native `abandonSignIn` that rejects the original PluginCall exactly
 * once and cancels a pending Credential Manager request. The PR5 patch does not
 * expose that method, so callers must treat `supported: false` as "no native
 * cancellation available".
 *
 * The current native method resolves with no payload both when it accepted the
 * abandonment and when the request id no longer matched. Therefore a resolved call
 * means "abandon requested", not "cancellation confirmed". The JavaScript session
 * guard remains the safety boundary for late results.
 */
export async function abandonNativeSignIn(nativePlugin, requestId) {
  if (!nativePlugin || typeof nativePlugin.abandonSignIn !== "function") {
    return { supported: false, requested: false };
  }
  try {
    await nativePlugin.abandonSignIn({ requestId });
    return { supported: true, requested: true };
  } catch (error) {
    return { supported: true, requested: false, error };
  }
}
