import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  WEB_CLIENT_ID,
  googleSignInSdkOptions,
  parseProviderConfiguration,
  resolveAndroidFlow
} from "./fixtures/google-auth-native-bridge.mjs";

const fixture = fileURLToPath(new URL("./fixtures/google-auth-native-bridge.mjs", import.meta.url));
const pluginAndroid = new URL("../node_modules/capacitor-auth-manager/android/src/main/java/com/aoneahsan/capacitor_auth_manager/", import.meta.url);

function scenario(name, device = {}) {
  const stdout = execFileSync(process.execPath, [fixture, name, JSON.stringify(device)], {
    cwd: fileURLToPath(new URL("..", import.meta.url)),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"]
  });
  const result = JSON.parse(stdout);
  assert.equal(result.crashed, undefined, `scenario ${name} crashed: ${result.crashed}`);
  return result;
}

async function androidSource(file) {
  return readFile(new URL(file, pluginAndroid), "utf8");
}

test("the released APK configuration reproduces auth/missing-configuration on the legacy flow", async () => {
  // PR #42 pinned androidFlow=legacy. capacitor-auth-manager@3.2.2 maps Google's legacy
  // DEVELOPER_ERROR (status 10) onto auth/missing-configuration, so the device failure is
  // reproduced from the exact shipped payload even though serverClientId is present.
  const result = scenario("legacy-pinned", { legacy: "missing-configuration" });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "auth/missing-configuration");
  assert.equal(result.sdkOptions.requestIdToken, WEB_CLIENT_ID);
  assert.match(result.error.message, /DEVELOPER_ERROR/);
});

test("the same shipped payload still resolves the Web client ID for the Google SDK", () => {
  // Guards the bridge contract: a renamed/dropped key would make requestIdToken null, which is
  // the other native source of auth/missing-configuration (GoogleAuthProvider.missingClientId).
  const payload = {
    persistence: "none",
    providers: [{
      provider: "google",
      options: { clientId: WEB_CLIENT_ID, serverClientId: WEB_CLIENT_ID, androidFlow: "legacy" }
    }]
  };
  const parsed = parseProviderConfiguration(payload);
  assert.equal(parsed.error, undefined);
  const config = parsed.providers.get("google");
  assert.equal(googleSignInSdkOptions(config).requestIdToken, WEB_CLIENT_ID);
  assert.equal(googleSignInSdkOptions(config).valid, true);
  assert.equal(resolveAndroidFlow(config), "legacy");
});

test("the keyed-map provider shape 3.2.2 also accepts resolves the same SDK options", () => {
  const keyed = parseProviderConfiguration({
    providers: { google: { clientId: WEB_CLIENT_ID, serverClientId: WEB_CLIENT_ID, androidFlow: "legacy" } }
  });
  const listed = parseProviderConfiguration({
    providers: [{ provider: "google", options: { clientId: WEB_CLIENT_ID, serverClientId: WEB_CLIENT_ID, androidFlow: "legacy" } }]
  });
  assert.deepEqual(googleSignInSdkOptions(keyed.providers.get("google")), googleSignInSdkOptions(listed.providers.get("google")));
});

test("a client id configured without serverClientId is still reported as missing configuration", () => {
  const parsed = parseProviderConfiguration({ providers: [{ provider: "google", options: { clientId: "" } }] });
  const options = googleSignInSdkOptions(parsed.providers.get("google"));
  assert.equal(options.valid, false);
  assert.equal(options.requestIdToken, null);
});

test("Google rejecting the legacy flow no longer blocks Android sign-in", () => {
  const result = scenario("credential-manager-first", { legacy: "missing-configuration" });
  assert.equal(result.ok, true, JSON.stringify(result.error));
  assert.equal(result.profile.id, "google-subject-1");
  assert.deepEqual(result.flows, ["credential-manager"]);
  assert.equal(result.sdkOptions.requestIdToken, WEB_CLIENT_ID);
});

test("Credential Manager authenticates first and carries serverClientId on every attempt", () => {
  const result = scenario("credential-manager-first", { legacy: "success" });
  assert.equal(result.ok, true);
  const initialize = result.initialize.providers[0];
  assert.equal(initialize.provider, "google");
  assert.equal(initialize.options.clientId, WEB_CLIENT_ID);
  assert.equal(initialize.options.serverClientId, WEB_CLIENT_ID);
  assert.equal(initialize.options.androidFlow, "credential-manager");
  assert.deepEqual(result.flows, ["credential-manager"]);
  const signIn = result.calls.filter((call) => call.method === "signIn");
  assert.equal(signIn.length, 1);
  assert.equal(signIn[0].options.provider, "google");
  assert.equal(signIn[0].options.options.androidFlow, "credential-manager");
});

test("Credential Manager failing falls back to exactly one legacy attempt", () => {
  const result = scenario("credential-manager-first", {
    credentialManager: "sign-in-failed",
    legacy: "success"
  });
  assert.equal(result.ok, true, JSON.stringify(result.error));
  assert.deepEqual(result.flows, ["credential-manager", "legacy"]);
  assert.equal(result.sdkOptions.requestIdToken, WEB_CLIENT_ID);
});

test("a dismissed Google sheet never opens a second picker", () => {
  const result = scenario("credential-manager-first", {
    credentialManager: "cancelled",
    legacy: "success"
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "auth/user-cancelled");
  assert.deepEqual(result.flows, ["credential-manager"]);
});

test("both native flows failing stays bounded and reports the native code", () => {
  const result = scenario("credential-manager-first", {
    credentialManager: "sign-in-failed",
    legacy: "missing-configuration"
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "auth/missing-configuration");
  assert.deepEqual(result.flows, ["credential-manager", "legacy"]);
});

test("the bridge model matches the installed capacitor-auth-manager 3.2.2 Android source", async () => {
  const [plugin, orchestrator, factory, provider, legacyFlow] = await Promise.all([
    androidSource("CapacitorAuthManagerPlugin.java"),
    androidSource("CapacitorAuthManager.java"),
    androidSource("ProviderFactory.java"),
    androidSource("GoogleAuthProvider.java"),
    androidSource("GoogleLegacySignIn.java")
  ]);
  // initialize() reads the nested "options" key, else the method payload itself.
  assert.match(plugin, /JSObject options = call\.getObject\("options"\)/);
  assert.match(plugin, /options = call\.getData\(\)/);
  // providers[] entries carry { provider, options }; a keyed map is also accepted.
  assert.match(orchestrator, /providersArray\.optJSONObject\(i\)/);
  assert.match(orchestrator, /entry\.optJSONObject\("options"\)/);
  assert.match(orchestrator, /providersRaw instanceof org\.json\.JSONObject/);
  // The factory copies serverClientId (and androidFlow) onto the Google provider.
  assert.match(factory, /config\.getString\("serverClientId"\)/);
  assert.match(factory, /config\.getString\("androidFlow"\)/);
  // serverClientId falls back to clientId and each flow is dispatched by name.
  assert.match(provider, /private String resolvedServerClientId\(\)/);
  assert.match(provider, /case "legacy":/);
  assert.match(provider, /case "credential-manager":/);
  assert.match(legacyFlow, /requestIdToken\(serverClientId\)/);
  // DEVELOPER_ERROR is reported as auth/missing-configuration: the same code as a missing
  // serverClientId, which is why the device message pointed at the OAuth client.
  assert.match(legacyFlow, /CommonStatusCodes\.DEVELOPER_ERROR/);
  assert.match(legacyFlow, /AuthErrorCodes\.MISSING_CONFIGURATION/);
});
