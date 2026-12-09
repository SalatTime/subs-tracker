# Native plugin patch — Lopyra 1.0.84

The native diagnostics patch is committed in this folder:

- File: capacitor-auth-manager+3.2.2.patch
- Package pin: capacitor-auth-manager 3.2.2
- Upstream source commit: 2ea4a99f1e0f16257068d5faa90de7ffb9f691a1
- Upstream annotated tag object: 8cc0f49d27e48906fcd53cab5c9adaf4352ee947
- Patched Java sources: `CapacitorAuthManagerPlugin.java`, `ActivityLauncher.java`, `CapacitorAuthManager.java`, `ProviderFactory.java`, `GoogleAuthProvider.java`, `GoogleCredentialManagerSignIn.java`, `GoogleLegacySignIn.java`, `SignInRequestRegistry.java`, plus JUnit tests and the plugin's `build.gradle` test dependencies.

## Apply and verify

The root package.json contains:

- postinstall: patch-package
- devDependency patch-package: 8.0.1

A normal npm install downloads the pinned dependency and invokes the root postinstall lifecycle. patch-package then applies this committed patch to node_modules. Do not commit node_modules.

To reproduce locally:

~~~bash
npm install
node scripts/verify-auth-plugin-patch.mjs
~~~

If install lifecycle scripts were explicitly disabled, run:

~~~bash
npm run postinstall
node scripts/verify-auth-plugin-patch.mjs
~~~

Core Tests and Android release CI run the verifier directly after npm install. The PR-specific Android native patch workflow additionally runs Capacitor sync and ./gradlew assembleDebug without the release keystore.

## What the patch changes

- Reads the diagnosticCorrelationId UUID passed in the plugin signIn options and validates its shape.
- Carries that request ID from signIn through Activity launch, @ActivityCallback result delivery and final PluginCall settlement.
- Emits native-result-received with the Android result code.
- Emits native-plugin-call-resolve or native-plugin-call-reject at the actual settlement point.
- Adds a process-lifetime sign-in request registry so `abandonSignIn` can quarantine an in-flight native request without letting a stale Activity result settle a later attempt.
- Logs fixed stage names and allow-listed outcome/auth codes only; no email, account name, tokens, raw Intent, OAuth client ID or raw exception message.
- Uses Logcat tag LopyraAuthNative. It intentionally does not write a persistent log file; the QA operator collects logs using adb logcat.

The patch does not add permissions, change MainActivity, override onActivityResult, change the package ID, change signing, add cloud sync or request additional Google scopes.

## CI evidence and remaining gate

Core Tests run 47119662740 succeeded on commit 09bdab2240be302520f263f3919320dfaaf27457. Its patch verification step ran after npm install and passed. This proves patch-package applied the patch on that CI run.

The separate Android native patch workflow passed on commit b1ba2ffa274a8c6ad4c2b88202e29d7ccf3eba6d: patch verifier, Capacitor sync, generated MainActivity check, backup manifest generation and ./gradlew assembleDebug all succeeded (run 47120738022). Samsung A15 device behavior and exactly-once Activity/PluginCall acceptance remain manual release gates. See ../docs/1.0.84-release-gates.md.
