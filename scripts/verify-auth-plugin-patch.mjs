#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
const project=JSON.parse(await readFile(new URL("../package.json",import.meta.url),"utf8"));
assert.equal(project.dependencies?.["capacitor-auth-manager"],"3.2.2");
assert.equal(project.devDependencies?.["patch-package"],"8.0.1");
assert.equal(project.scripts?.postinstall,"patch-package");
assert.equal(project.overrides?.tar,"8.1.0","PR-B must not change the existing tar override.");
const root=new URL("../node_modules/capacitor-auth-manager/",import.meta.url);
const packageInfo=JSON.parse(await readFile(new URL("package.json",root),"utf8"));assert.equal(packageInfo.version,"3.2.2");
const read=path=>readFile(new URL(path,root),"utf8");
const plugin=await read("android/src/main/java/com/aoneahsan/capacitor_auth_manager/CapacitorAuthManagerPlugin.java");
const registry=await read("android/src/main/java/com/aoneahsan/capacitor_auth_manager/SignInRequestRegistry.java");
const launcher=await read("android/src/main/java/com/aoneahsan/capacitor_auth_manager/ActivityLauncher.java");
const google=await read("android/src/main/java/com/aoneahsan/capacitor_auth_manager/GoogleAuthProvider.java");
const cm=await read("android/src/main/java/com/aoneahsan/capacitor_auth_manager/GoogleCredentialManagerSignIn.java");
const legacy=await read("android/src/main/java/com/aoneahsan/capacitor_auth_manager/GoogleLegacySignIn.java");
const manager=await read("android/src/main/java/com/aoneahsan/capacitor_auth_manager/CapacitorAuthManager.java");
const factory=await read("android/src/main/java/com/aoneahsan/capacitor_auth_manager/ProviderFactory.java");
const tests=await read("android/src/test/java/com/aoneahsan/capacitor_auth_manager/SignInRequestRegistryTest.java");
const pluginTests=await read("android/src/test/java/com/aoneahsan/capacitor_auth_manager/CapacitorAuthManagerPluginThreadTest.java");
const abandonTests=await read("android/src/test/java/com/aoneahsan/capacitor_auth_manager/CapacitorAuthManagerPluginAbandonTest.java");
const fallbackTests=await read("android/src/test/java/com/aoneahsan/capacitor_auth_manager/GoogleAuthProviderAutoFallbackTest.java");
const lifecycleTests=await read("android/src/test/java/com/aoneahsan/capacitor_auth_manager/LifecycleInterleavingTest.java");
const pluginGradle=await read("android/build.gradle");
for(const m of ['private static final String DIAGNOSTIC_TAG = "LopyraAuthNative";',"private static final SignInRequestRegistry signInRegistry","nativeAttemptToken","runOnMainThread","consumeLegacyActivityResultWithReceipt","legacyResultConsumedTestHook","protected Bundle saveInstanceState()","protected void restoreState(Bundle state)","protected void handleOnDestroy()",'"auth/busy"','"auth/abandoned"','"auth/activity-destroyed"']) assert.ok(plugin.includes(m),"Plugin.java missing "+m);
for(const m of ["enum ActivityResultDisposition","DROP_AND_RELEASE","beginCredentialManagerPhase","finishAbandonedFlow","restoreLegacyQuarantine","synchronized boolean trySettle"]) assert.ok(registry.includes(m),"Registry missing "+m);
assert.ok(launcher.includes("launch(String attemptToken, Intent intent, ResultHandler handler)"));
assert.ok(google.includes("finishAbandonedFlow(attemptToken)")); assert.ok(google.includes("credentialManager.cancelPendingRequest(attemptToken)")); assert.ok(google.includes("shouldFallbackToCredentialManager(legacyError)"));
assert.ok(cm.includes("new CancellationSignal()"));assert.ok(cm.includes("signal.cancel()"));assert.ok(cm.includes("activityProvider.get()"));
assert.ok(legacy.includes("activityProvider.get()"));assert.ok(manager.includes("Supplier<Activity> activityProvider"));assert.ok(factory.includes("Supplier<Activity> activityProvider"));
assert.ok(!cm.includes("private final Activity activity;"));assert.ok(!legacy.includes("private final Activity activity;"));
const expectedTests = [
  "acceptsOneLegacyResultAndDropsDuplicateResults",
  "lateLegacyResultAfterAbandonmentIsDroppedAndCannotSettleAgain",
  "secondRequestIsBusyUntilAbandonedLegacyActivityReturns",
  "credentialManagerFallbackIsBlockedAfterAbandonment",
  "abandonSignInDuringCredentialManagerPhasePreventsCredentialManagerRestart",
  "staleLegacyResultCannotTouchNewerRequest",
  "settlementIsExactlyOnce",
  "destroyRejectsOnlyAnUnsettledRequest",
  "destroyKeepsLegacyExternalOperationQuarantinedUntilMatchingResult",
  "destroyKeepsCredentialManagerQuarantineUntilTerminalCallback",
  "restoreLegacyQuarantineDropsOnlyMatchingLateAttempt",
  "concurrentAdmissionAllowsExactlyOneWinner",
  "restoredLegacyQuarantineRejectsRepeatedAbandonAndStaysBlocked",
  "concurrentAbandonAndLegacyResultReleaseExactlyOnce",
  "destroyAfterLegacyResultButBeforeSettlementRejectsOnceAndClearsState"
];
assert.equal((tests.match(/@Test\b/g) || []).length, expectedTests.length, "Unexpected JUnit test count.");
for (const name of expectedTests) {
  assert.ok(tests.includes(name), "JUnit test missing " + name);
}
const patch=await readFile(new URL("../patches/capacitor-auth-manager+3.2.2.patch",import.meta.url),"utf8");
for(const m of ["SignInRequestRegistry.java","SignInRequestRegistryTest.java","LifecycleInterleavingTest.java","legacyResultConsumedTestHook","native-late-result-dropped","CancellationSignal"])assert.ok(patch.includes(m),"Patch file missing "+m);
const expectedPluginTests = [
  "signInEntryPointExecutesManagerOnMainThread",
  "settlementFromWorkerRunsOnMainThreadExactlyOnce",
  "rapidRepeatedSignInAttemptsAreSerializedOnMainThread"
];
assert.equal((pluginTests.match(/@Test\b/g) || []).length, expectedPluginTests.length, "Unexpected plugin thread test count.");
for (const name of expectedPluginTests) assert.ok(pluginTests.includes(name), "Plugin thread test missing " + name);
assert.ok(pluginGradle.includes('testImplementation "org.robolectric:robolectric:4.14.1"'));
assert.ok(pluginGradle.includes('testImplementation "org.mockito:mockito-core:5.14.2"'));
const lifecycleTestNames = [
  "staleR1CleanupCannotClearR2StateAfterR2Admission",
  "legacyCallbackFromR1NeverUsesR2HandlerAfterDeterministicInterleaving"
];
assert.equal((lifecycleTests.match(/@Test\b/g) || []).length, lifecycleTestNames.length, "Unexpected lifecycle interleaving test count.");
for (const name of lifecycleTestNames) assert.ok(lifecycleTests.includes(name), "Lifecycle test missing " + name);
const abandonTestNames = [
  "abandonmentCancelsCredentialManagerAndDropsLateNoCredentialCallback",
  "abandonWithoutCredentialManagerCallbackRemainsBusy",
  "duplicateOldCallbackAfterNewAttemptDoesNotAffectNewAttempt"
];
assert.equal((abandonTests.match(/@Test\b/g) || []).length, abandonTestNames.length, "Unexpected Plugin abandon test count.");
for (const name of abandonTestNames) assert.ok(abandonTests.includes(name), "Plugin abandon test missing " + name);
assert.ok(abandonTests.includes("plugin.abandonSignIn(abandonCall)"), "Tests must use the real abandonSignIn plugin entry point.");
assert.ok(abandonTests.includes("mockStatic(CredentialManager.class)"), "Tests must use a fake CredentialManager.");
assert.ok(abandonTests.includes("NoCredentialException.class"), "Tests must cover the no-credential callback fallback boundary.");
const fallbackTestNames = [
  "doesNotOpenAnotherPickerAfterAndroidOAuthConfigurationError",
  "keepsFallbackForRecoverableLegacyFailures",
  "neverRetriesAfterUserCancellation"
];
assert.equal((fallbackTests.match(/@Test\\b/g) || []).length, fallbackTestNames.length, "Unexpected Google auto-fallback test count.");
for (const name of fallbackTestNames) assert.ok(fallbackTests.includes(name), "Google auto-fallback test missing " + name);
assert.ok(patch.includes("GoogleAuthProviderAutoFallbackTest.java"), "Patch must include the native fallback policy tests.");
const bytes=Buffer.from(patch,"utf8");
const sha=createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex");
assert.equal(sha,"74b6db33d44951bd4b9608638a5d0afd7c69152f","The checked-in native auth patch differs from the reviewed patch.");
const ph=createHash("sha256").update(plugin,"utf8").digest("hex"),rh=createHash("sha256").update(registry,"utf8").digest("hex");
console.log(`Verified capacitor-auth-manager@3.2.2 native registry; patch_git_blob_sha1=${sha}; plugin_java_sha256=${ph}; registry_java_sha256=${rh}`);
