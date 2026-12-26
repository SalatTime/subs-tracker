#!/usr/bin/env node
/**
 * Runs `signInWithGoogle()` from the real `src/platform/google-auth.mjs` against the real
 * `capacitor-auth-manager@3.2.2` JavaScript, with `@capacitor/core` wired to a native bridge stub.
 *
 * The stub stands in for the Android native plugin only. It records the exact `initialize` and
 * `signIn` payloads Lopyra sends and returns either a canned Google profile or a canned native
 * rejection. It deliberately does NOT model the plugin's legacy/Credential-Manager fallback:
 * that logic lives in the plugin's Android code, which this process cannot execute. Proving the
 * device flow works requires a real Android retest.
 *
 * Usage: node google-auth-bridge-stub.mjs <scenario> [device-json]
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

function rejection(spec) {
  const error = new Error(typeof spec?.message === "string" ? spec.message : "Native Google sign-in failed");
  error.name = typeof spec?.name === "string" ? spec.name : "Error";
  error.code = typeof spec?.code === "string" ? spec.code : "auth/sign-in-failed";
  return error;
}

export function createNativeBridgeStub(device = {}) {
  const calls = [];
  const handlers = {
    async initialize() {
      if (device.initializeError) throw rejection(device.initializeError);
    },
    async signIn() {
      if (device.signInError) throw rejection(device.signInError);
      return JSON.parse(JSON.stringify(GOOGLE_PROFILE));
    },
    async getCurrentUser() {
      return null;
    },
    async signOut() {}
  };

  const nativePromise = async (plugin, method, payload) => {
    calls.push({ plugin, method, payload });
    const handler = handlers[method];
    if (!handler) throw rejection({ code: "auth/internal-error", message: `${method} is not stubbed` });
    return handler(payload);
  };

  return { calls, nativePromise };
}

async function runScenario(scenario, device) {
  globalThis.window = globalThis;
  globalThis.androidBridge = {}; // @capacitor/core reports the Android platform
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
  const bridge = createNativeBridgeStub(device);
  Capacitor.PluginHeaders = [{ name: "CapacitorAuthManager", methods: PLUGIN_METHODS }];
  Capacitor.nativePromise = bridge.nativePromise;
  Capacitor.nativeCallback = (plugin, method, payload, callback) => {
    bridge.nativePromise(plugin, method, payload).then(callback, () => callback(null));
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
  try {
    result.profile = await googleAuth.signInWithGoogle(storage);
    result.ok = true;
  } catch (error) {
    result.error = {
      name: error?.name ?? null,
      code: error?.code ?? null,
      message: error?.message ?? String(error)
    };
    result.report = googleAuth.googleAuthErrorReport(error);
  }
  result.storedProfile = storage.value;
  result.initialize = bridge.calls.find((call) => call.method === "initialize")?.payload ?? null;
  result.signInCalls = bridge.calls
    .filter((call) => call.method === "signIn")
    .map((call) => call.payload);
  result.calls = bridge.calls.map((call) => ({ method: call.method, payload: call.payload }));
  return result;
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) {
  const scenario = process.argv[2] ?? "default";
  const device = process.argv[3] ? JSON.parse(process.argv[3]) : {};
  runScenario(scenario, device).then(
    (result) => process.stdout.write(JSON.stringify(result)),
    (error) => process.stdout.write(JSON.stringify({ scenario, crashed: String(error?.stack ?? error) }))
  );
}
