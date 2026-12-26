import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { WEB_CLIENT_ID } from "./fixtures/google-auth-bridge-stub.mjs";

const fixture = fileURLToPath(new URL("./fixtures/google-auth-bridge-stub.mjs", import.meta.url));
const pluginRoot = new URL("../node_modules/capacitor-auth-manager/", import.meta.url);
const providerSource = new URL("android/src/main/java/com/aoneahsan/capacitor_auth_manager/GoogleAuthProvider.java", pluginRoot);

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

test("configures Google once with the Web client ID and no forced Android flow", () => {
  const result = scenario("configure");
  assert.equal(result.ok, true, JSON.stringify(result.error));
  assert.equal(result.calls.filter((call) => call.method === "initialize").length, 1);
  const provider = result.initialize.providers[0];
  assert.equal(provider.provider, "google");
  assert.equal(provider.options.clientId, WEB_CLIENT_ID);
  assert.equal(provider.options.serverClientId, WEB_CLIENT_ID);
  assert.deepEqual(provider.options.scopes, ["openid", "email", "profile"]);
  assert.equal(Object.hasOwn(provider.options, "androidFlow"), false);
  assert.equal(result.initialize.persistence, "none");
});

test("calls native sign-in exactly once and defers flow order to the plugin default", () => {
  const result = scenario("success");
  assert.equal(result.ok, true, JSON.stringify(result.error));
  assert.equal(result.signInCalls.length, 1);
  const payload = result.signInCalls[0];
  assert.equal(payload.provider, "google");
  assert.deepEqual(payload.options, {});
  assert.equal(Object.hasOwn(payload.options ?? {}, "androidFlow"), false);
  assert.doesNotMatch(JSON.stringify(result.calls), /androidFlow/);
  assert.equal(JSON.parse(result.storedProfile).id, "google-subject-1");
});

test("a native cancellation is surfaced once and never retried with another flow", () => {
  const result = scenario("cancel", {
    signInError: { name: "AuthError", code: "auth/user-cancelled", message: "User cancelled Google sign-in" }
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "auth/user-cancelled");
  assert.equal(result.signInCalls.length, 1);
  assert.equal(result.storedProfile, null);
  assert.match(result.report, /stage: native-sign-in/);
  assert.match(result.report, /name: AuthError/);
  assert.match(result.report, /code: auth\/user-cancelled/);
  assert.match(result.report, /User cancelled Google sign-in/);
});

test("a native failure is reported as-is; the plugin, not the app, owns fallback", () => {
  // Both native paths failing is a single rejection from the plugin. The app must not open a
  // second picker or remap the code; this test cannot prove the Android SDK succeeds on a phone.
  const nativeMessage = "Legacy Google Sign-In status 10 (DEVELOPER_ERROR): no Android OAuth client "
    + "for this package + signing certificate | Credential Manager: No Google account was offered "
    + "(NoCredentialException: [28444]; package=com.salattime.lopyra, signing SHA-1="
    + "09:D3:E4:EF:44:67:4C:94:03:B4:BA:E8:6F:E1:1C:A9:B4:F4:11:56)";
  const result = scenario("native-failure", {
    signInError: { name: "AuthError", code: "auth/missing-configuration", message: nativeMessage }
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "auth/missing-configuration");
  assert.equal(result.signInCalls.length, 1);
  assert.equal(result.storedProfile, null);
  assert.match(result.report, /stage: native-sign-in/);
  assert.match(result.report, /DEVELOPER_ERROR/);
  assert.match(result.report, /Credential Manager/);
  assert.match(result.report, /package=com\.salattime\.lopyra/);
  assert.match(result.report, /09:D3:E4:EF:44:67:4C:94:03:B4:BA:E8:6F:E1:1C:A9:B4:F4:11:56/);
});

test("a prepare failure is tagged at the setup stage before any sign-in attempt", () => {
  const result = scenario("prepare-failure", {
    initializeError: {
      name: "AuthError",
      code: "auth/provider-init-failed",
      message: "Failed to initialize Google auth provider: bridge unavailable"
    }
  });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "auth/provider-init-failed");
  assert.equal(result.signInCalls.length, 0);
  assert.match(result.report, /stage: setup/);
  assert.match(result.report, /auth\/provider-init-failed/);
});

test("installed 3.2.2 Android source keeps 'auto' as the default flow (contract check, not device proof)", async () => {
  const source = await readFile(providerSource, "utf8");
  assert.match(source, /private String androidFlow = "auto";/);
  // A per-call option may override the provider config, so Lopyra must not send one.
  assert.match(source, /options != null && options\.has\("androidFlow"\)/);
  const autoBody = source.slice(source.indexOf("private void runAuto"), source.indexOf("private void runLegacy"));
  assert.ok(autoBody.indexOf("runLegacy(") < autoBody.indexOf("runCredentialManager("));
  assert.match(autoBody, /isCancellation\(legacyError\)/);
});

test("installed 3.2.2 already routes the legacy chooser through Capacitor's ActivityCallback", async () => {
  // The prior root-cause branch patched a different plugin generation that called
  // Activity.startActivityForResult directly. 3.2.2 already uses the Capacitor bridge, so a
  // missing ActivityResult callback cannot explain an immediate auth/missing-configuration.
  const [plugin, legacy] = await Promise.all([
    readFile(new URL("android/src/main/java/com/aoneahsan/capacitor_auth_manager/CapacitorAuthManagerPlugin.java", pluginRoot), "utf8"),
    readFile(new URL("android/src/main/java/com/aoneahsan/capacitor_auth_manager/GoogleLegacySignIn.java", pluginRoot), "utf8")
  ]);
  assert.match(plugin, /@ActivityCallback[\s\S]{0,200}onProviderActivityResult/);
  assert.match(plugin, /startActivityForResult\(call, intent, "onProviderActivityResult"\)/);
  assert.match(plugin, /activeSignInCall = call;[\s\S]{0,200}implementation\.signIn\(/);
  assert.doesNotMatch(plugin, /\bactivity\.startActivityForResult\(/);
  assert.match(legacy, /GoogleSignIn\.getSignedInAccountFromIntent\(data\)/);
});

test("the lockfile keeps the documented Capacitor 7 compatible 3.x plugin", async () => {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  const lock = JSON.parse(await readFile(new URL("../package-lock.json", import.meta.url), "utf8"));
  const installed = JSON.parse(await readFile(new URL("package.json", pluginRoot), "utf8"));
  assert.equal(pkg.dependencies["capacitor-auth-manager"], "3.2.2");
  assert.equal(lock.packages["node_modules/capacitor-auth-manager"].version, "3.2.2");
  assert.equal(installed.version, "3.2.2");
  assert.equal(pkg.dependencies["@capacitor/core"], "7.6.11");
  assert.equal(pkg.dependencies["@capacitor/android"], "7.6.11");
});
