#!/usr/bin/env node
/**
 * Runs one Google sign-in scenario in an isolated process against the real
 * `src/platform/google-auth.mjs` plus the real `capacitor-auth-manager@3.2.2` JavaScript,
 * with `@capacitor/core` wired to a stub bridge.
 *
 * The stub mirrors the parts of the installed Android plugin that decide the reported failure:
 * - `CapacitorAuthManagerPlugin.initialize()` reads `call.getObject("options")`, falling back to
 *   `call.getData()` (the method call payload), then `CapacitorAuthManager.initialize()` creates
 *   providers through `ProviderFactory` from `providers[]` / keyed `providers{}` entries.
 * - `ProviderFactory` copies each `options` object onto `GoogleAuthProvider`; `serverClientId`
 *   falls back to `clientId`, and the legacy path calls `GoogleSignInOptions.requestIdToken(...)`.
 * - `GoogleLegacySignIn.mapApiException()` maps Google status 10 (DEVELOPER_ERROR) to
 *   `auth/missing-configuration`, the same code as `GoogleAuthProvider.missingClientId()`.
 *
 * Usage: node google-auth-native-bridge.mjs <scenario> [device-json]
 */
import { pathToFileURL } from "node:url";

export const WEB_CLIENT_ID = "232393832492-qnmcljec03spp72inphuu9l986n84kp5.apps.googleusercontent.com";

const PLUGIN_METHODS = [
  "initialize", "signIn", "signOut", "getCurrentUser", "refreshToken", "addAuthStateListener",
  "removeAllListeners", "isSupported", "configure", "linkAccount", "unlinkAccount", "updateProfile",
  "deleteAccount", "getIdToken", "setCustomParameters", "revokeAccess"
].map((name) => ({ name, rtype: "promise" }));

const GOOGLE_PROFILE = {
  user: {
    uid: "google-subject-1",
    email: "person@example.com",
    emailVerified: true,
    displayName: "Example Person",
    photoURL: "https://example.com/avatar.png",
    providerData: [{ providerId: "google.com", uid: "google-subject-1", email: "person@example.com" }]
  },
  credential: { idToken: "id-token" },
  additionalUserInfo: { isNewUser: false, providerId: "google.com" },
  operationType: "signIn"
};

function rejection(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

/** `CapacitorAuthManagerPlugin.initialize()` + `ProviderFactory` option extraction. */
export function parseProviderConfiguration(methodData) {
  const payload = methodData && typeof methodData === "object" ? (methodData.options ?? methodData) : null;
  if (!payload) {
    return { error: rejection("auth/missing-configuration", "Options are required") };
  }
  const providers = new Map();
  const raw = payload.providers;
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!entry || typeof entry !== "object") continue;
      if (typeof entry.provider !== "string" || !entry.provider) continue;
      const options = entry.options && typeof entry.options === "object" ? entry.options : {};
      providers.set(entry.provider, { ...options });
    }
  } else if (raw && typeof raw === "object") {
    for (const [name, value] of Object.entries(raw)) {
      providers.set(name, value && typeof value === "object" ? { ...value } : {});
    }
  }
  return { providers, persistence: payload.persistence, enableLogging: payload.enableLogging };
}

const firstText = (value) => (typeof value === "string" && value.length > 0 ? value : null);

/** `GoogleAuthProvider.resolvedServerClientId()` plus the per-call option override. */
export function resolveServerClientId(config = {}, perCall = {}) {
  return firstText(perCall.serverClientId)
    ?? firstText(config.serverClientId)
    ?? firstText(perCall.clientId)
    ?? firstText(config.clientId);
}

/** `GoogleAuthProvider.signIn()` flow selection: per-call `androidFlow`, else provider config. */
export function resolveAndroidFlow(config = {}, perCall = {}) {
  return firstText(perCall.androidFlow) ?? firstText(config.androidFlow) ?? "auto";
}

/** The native Google SDK option the legacy flow builds for the resolved client id. */
export function googleSignInSdkOptions(config = {}, perCall = {}) {
  const serverClientId = resolveServerClientId(config, perCall);
  return {
    requestIdToken: serverClientId,
    scopes: ["email", "profile"],
    valid: serverClientId !== null
  };
}

export function createNativeBridge(device = {}) {
  const calls = [];
  const state = { googleConfig: null, sdkOptions: null };
  const responses = {
    legacy: device.legacy ?? "missing-configuration",
    credentialManager: device.credentialManager ?? "success"
  };

  const signInSuccess = () => JSON.parse(JSON.stringify(GOOGLE_PROFILE));

  const runLegacy = () => {
    if (responses.legacy === "success") return signInSuccess();
    throw rejection(
      "auth/missing-configuration",
      "Legacy Google Sign-In status 10 (DEVELOPER_ERROR): Google has no Android OAuth client for "
        + "this app's package + signing certificate in the same Google Cloud project as serverClientId."
    );
  };

  const runCredentialManager = () => {
    if (responses.credentialManager === "success") return signInSuccess();
    if (responses.credentialManager === "cancelled") {
      throw rejection("auth/user-cancelled", "User cancelled Google sign-in");
    }
    throw rejection("auth/sign-in-failed", "Failed to start Google sign-in");
  };

  const dispatch = (flow) => {
    switch (flow) {
      case "legacy":
        return runLegacy();
      case "credential-manager":
      case "bottom-sheet":
      case "button":
        return runCredentialManager();
      default:
        try {
          return runLegacy();
        } catch (error) {
          if (error.code === "auth/user-cancelled") throw error;
          return runCredentialManager();
        }
    }
  };

  const handlers = {
    async initialize(payload) {
      const parsed = parseProviderConfiguration(payload);
      if (parsed.error) throw parsed.error;
      state.googleConfig = parsed.providers.get("google") ?? null;
      state.sdkOptions = state.googleConfig ? googleSignInSdkOptions(state.googleConfig) : null;
    },
    async signIn(payload) {
      const data = payload ?? {};
      if (typeof data.provider !== "string" || !data.provider) {
        throw rejection("auth/missing-configuration", "Provider is required");
      }
      if (!state.googleConfig) {
        throw rejection("auth/provider-not-enabled", "Provider 'google' is not enabled");
      }
      const perCall = data.options && typeof data.options === "object" ? data.options : {};
      const sdkOptions = googleSignInSdkOptions(state.googleConfig, perCall);
      if (!sdkOptions.valid) {
        throw rejection(
          "auth/missing-configuration",
          "Google sign-in requires a serverClientId (your Web OAuth client id). "
            + "Provide 'serverClientId' (or 'clientId') in the google provider options."
        );
      }
      return dispatch(resolveAndroidFlow(state.googleConfig, perCall));
    },
    async getCurrentUser() {
      return null;
    },
    async signOut() {
      return null;
    }
  };

  const nativePromise = async (plugin, method, options) => {
    calls.push({ plugin, method, options });
    const handler = handlers[method];
    if (!handler) throw rejection("auth/internal-error", `${method} is not implemented`);
    return handler(options);
  };

  return { calls, state, nativePromise };
}

async function runScenario(scenario, device) {
  globalThis.window = globalThis;
  globalThis.androidBridge = {}; // @capacitor/core reports "android" without a web view
  globalThis.document = {
    querySelector: (selector) => (selector.includes("lopyra-google-web-client-id")
      ? { content: device.webClientId ?? WEB_CLIENT_ID }
      : null)
  };
  Object.defineProperty(globalThis, "navigator", {
    value: { userAgent: "Android Lopyra test" },
    configurable: true
  });
  // Keep stdout for the JSON result only.
  console.info = (...args) => console.error(...args);

  const { Capacitor } = await import("@capacitor/core");
  const bridge = createNativeBridge(device);
  Capacitor.PluginHeaders = [{ name: "CapacitorAuthManager", methods: PLUGIN_METHODS }];
  Capacitor.nativePromise = bridge.nativePromise;
  Capacitor.nativeCallback = (plugin, method, options, callback) => {
    bridge.nativePromise(plugin, method, options).then(callback, () => callback(null));
  };

  const moduleUrl = new URL("../../src/platform/google-auth.mjs", import.meta.url);
  const googleAuth = await import(pathToFileURL(moduleUrl.pathname).href);
  const storage = {
    value: null,
    setItem(_key, value) { this.value = value; },
    getItem() { return this.value; },
    removeItem() { this.value = null; }
  };

  const result = { scenario, ok: false };
  if (scenario === "legacy-pinned") {
    // The configuration PR #42 shipped: provider pinned to the deprecated legacy flow and signed
    // in without per-call flow, which is what the released APK did on the device.
    const payload = {
      persistence: "none",
      providers: [{
        provider: "google",
        options: {
          clientId: WEB_CLIENT_ID,
          serverClientId: WEB_CLIENT_ID,
          scopes: ["openid", "email", "profile"],
          androidFlow: "legacy"
        }
      }]
    };
    await bridge.nativePromise("CapacitorAuthManager", "initialize", payload);
    try {
      await bridge.nativePromise("CapacitorAuthManager", "signIn", { provider: "google", options: {} });
      result.ok = true;
    } catch (error) {
      result.error = { code: error?.code ?? null, message: error?.message ?? String(error) };
    }
    result.flows = bridge.calls.filter((call) => call.method === "signIn").map(() => "legacy");
    result.sdkOptions = bridge.state.sdkOptions;
    return result;
  }

  try {
    result.profile = await googleAuth.signInWithGoogle(storage);
    result.ok = true;
  } catch (error) {
    result.error = { code: error?.code ?? null, message: error?.message ?? String(error) };
  }
  result.flows = bridge.calls
    .filter((call) => call.method === "signIn")
    .map((call) => call.options?.options?.androidFlow ?? null);
  result.initialize = bridge.calls.find((call) => call.method === "initialize")?.options ?? null;
  result.sdkOptions = bridge.state.sdkOptions;
  result.calls = bridge.calls.map((call) => ({ method: call.method, options: call.options }));
  return result;
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  const scenario = process.argv[2] ?? "payload";
  const device = process.argv[3] ? JSON.parse(process.argv[3]) : {};
  runScenario(scenario, device).then(
    (result) => process.stdout.write(JSON.stringify(result)),
    (error) => process.stdout.write(JSON.stringify({ scenario, crashed: String(error?.stack ?? error) }))
  );
}
