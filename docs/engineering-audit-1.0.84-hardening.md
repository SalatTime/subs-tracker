# Lopyra 1.0.84 hardening — engineering audit

**Branch:** `hardening/1.0.84-release-gates` (PR #5, draft, base `main`)
**Stack:** PR #6 `hardening/auth-native-registry`, PR #7 `feature/ui-spending-snapshot`, PR #8 `feature/provider-management-links` (all base: this branch)
**Base commit at audit start:** `0fce2dc` (`Use committed npm lockfile and harden dependency caches`)
**Current verification:** section 12 records the latest heads, CI runs, merge tests and browser evidence.
**Release status:** BLOCKED. Nothing was merged, published, uploaded to Google Play, deployed, or device-tested.

## Evidence labels

- **CODE-REVIEWED** — source inspected and diff reviewed; no execution proof.
- **UNIT-TESTED** — executed in Node/Python tests in this environment.
- **CI-VERIFIED** — executed by GitHub Actions on the exact head SHA.
- **DEVICE-VERIFIED** — executed on a physical Android device with captured evidence.
- **PLAY-VERIFIED** — confirmed in Google Play Console with captured evidence.

CI success is not device QA. No item below is DEVICE-VERIFIED or PLAY-VERIFIED.

## Summary

| Area | Finding | Evidence |
| --- | --- | --- |
| PR stack | #5, #6, #7 and #8 are separate open drafts. #6, #7 and #8 all base on #5, not on each other. Local merge tests: #6→#5 clean, #7→#5 clean, #7+#8 conflict only in `index.html` CSS insertion. | CODE-REVIEWED |
| PR5 docs | Stale "lockfile generated in CI / not tracked" comments were replaced in all four workflows. PR5 body now says the root lockfile is committed and every workflow uses `npm ci`; the stale 2026-12-03 comment was corrected in a follow-up comment. | CODE-REVIEWED |
| Google sign-in lifecycle | Added a JavaScript session controller, late-result guard, explicit abandon path, native `abandonSignIn({requestId})` call, and watchdog wiring. PR6 adds the native registry, but its legacy Activity path cannot truly cancel; abandonment remains requested, not confirmed. | UNIT-TESTED; native path CODE-REVIEWED; DEVICE-VERIFIED open |
| Backup safety | Import now parses and validates the full document (subscriptions, budget, locale, duplicates, 2 MiB, malformed JSON) before confirmation, then writes all keys atomically. Rejected imports do not mutate storage. Exported v1 backups still import. | UNIT-TESTED |
| Privacy | All release build paths apply `allowBackup=false`, legacy and Android 12+ cloud/device-transfer exclusions, and a post-patch verification step. Copy now states local/manual export and Google profile/avatar contact. | UNIT-TESTED (generated-manifest checks); CI-VERIFIED in runs 48160018104 and 48160965971 |
| Reminders | Exact-alarm permission is optional; denied access still schedules through the pinned plugin's inexact fallback. Permission ordering and adapter behaviour are tested. Reboot/force-stop/OEM delivery remain device-only. | UNIT-TESTED |
| Reproducible install | Root `package-lock.json` is committed; direct dependencies are exact; all four workflows use `npm ci` and verify the native patch. | UNIT-TESTED |
| Google Play build | Release workflow now builds and uploads a signed AAB alongside the APK, verifies the AAB with `jarsigner`/`keytool`, and compares its signer SHA-1 with the APK signer. No Play upload. | CI-VERIFIED in run 48160965971 |
| Versioning | The integration candidate reads `release-version.json`; `1.0.84` maps to `versionCode=1008401`. The workflow rejects a code outside the version's 100-code block and no longer derives `versionCode` from `github.run_number`. Highest Play `versionCode` still must be confirmed. | UNIT-TESTED; PLAY-VERIFIED open |
| Provider links | Optional billing channel and HTTPS manage/cancel links are stored without claiming Lopyra can cancel a provider subscription. Legacy channel/link aliases remain readable. PR #8 also pins the display name. | CODE-REVIEWED; UNIT-TESTED; CI-VERIFIED in runs 48177480280, 48177492474 |
| PR7 visual | Spending Snapshot was reviewed by source and with headless Chromium at 360 px in English/Arabic, light/dark, empty/one-item states. All seven locales have the snapshot copy. This is browser-only, not device evidence. A local merge-forward test of PR7 onto PR5 was clean; PR7 and PR8 together conflict only in `index.html` CSS insertion. | CODE-REVIEWED; browser screenshots reviewed; DEVICE-VERIFIED open |
| Design system | BRAND.md separates the indigo/plum icon gradient from Deep Teal/Mint/Warm Gold UI tokens; global CSS/theme-color still use the older Indigo/Lavender palette. PR7 scopes new tokens to the snapshot. Staged migration recommended. | CODE-REVIEWED |
| Monetization | No billing, paywall, price, or market claim was added to shipped source. | CODE-REVIEWED |

## 1. PR stack and documentation reconciliation

- `origin/main` at audit refresh is `c84357d` ("Explicitly exclude Lopyra data from cloud and device-transfer backups"). It already sets `allowBackup=false` and the two XML rule files, but it has no generated-manifest `--check` verifier and no AAB build. PR #5 adds both without changing the signing identity.
- PR #5 is the only draft based on `main`.
- PR #6, PR #7 and PR #8 all target `hardening/1.0.84-release-gates`. They are siblings, not a linear stack.
- PR #8 adds the billing channel and provider management links described in `docs/provider-management-links-1.0.84.md`. It also pins `LOPYRA_VERSION_NAME: '1.0.84'` in `android-release.yml`. It does not change applicationId, signing identity, `versionCode`, or upload to Play.
- PR #6 owns the native `SignInRequestRegistry` and `abandonSignIn` method. PR #5 now calls that method only when the installed plugin exposes it; it does not guess a bridge name.
- PR #6 must be reviewed and integrated before native cancellation can be treated as available in a shipped build.
- PR #6 head `fb9f30d` and PR #7 head `1296507` both have green Core Tests and, for #6, a green Android auth-patch build. A local `git merge --no-commit` of each branch onto current PR5 (`3be8181`) completed without conflicts or file deletions. PR #7 and PR #8 overlap in `index.html`, `src/app.mjs` and `src/i18n/messages.mjs`; a combined local merge conflicts only in `index.html` CSS insertion and needs a manual union of both style blocks. No rebase or force-push was performed.
- Workflow comments in `core-tests.yml`, `android.yml`, `android-auth-patch.yml`, and `android-release.yml` were corrected to describe the committed lockfile.
- The PR #5 body now states that root `package-lock.json` is committed and all four workflows use `npm ci`. A stale 2026-12-03 comment that said no lockfile was committed was corrected in a follow-up comment.

## 2. Google sign-in lifecycle

### What was implemented

`src/platform/google-signin-session.mjs` tracks one attempt with states `pending`, `abandoned`, and `settled`.

- A native success commits only once and only while the session is still pending and `isGoogleSignInLocallyEnabled(storage)` is true.
- A late native success after abandonment is discarded and throws `GOOGLE_SIGN_IN_ABANDONED`; no profile is written.
- A second attempt while a native request is still pending throws `GOOGLE_SIGN_IN_BUSY`.
- The 60-second watchdog marks the JavaScript attempt abandoned, disables local sign-in, and requests native abandonment. It does not fabricate a native settlement.
- The user can cancel from the account panel or leave first-run onboarding. Both call the same abandon path.
- `abandonNativeSignIn(plugin, requestId)` calls `plugin.abandonSignIn({ requestId })` only when that method exists. PR6 reads exactly `requestId`.
- `auth-diagnostics.mjs` allow-lists the new stages and local codes; error messages are not copied into diagnostics.
- Node tests cover the session guard, the watchdog, late results, and the fact that JavaScript abandonment does not fabricate native settlement. The native JUnit `LifecycleInterleavingTest` exists only in PR6; it cannot run on this branch because the PR5 patch has no `SignInRequestRegistry`.

### Exactly-once audit

| Path | JavaScript settlement | Native settlement | Evidence |
| --- | --- | --- | --- |
| Native success | `session.commitResult()` once; a second call returns false. | One ActivityResult -> one PluginCall resolve. | UNIT-TESTED; native path CODE-REVIEWED only |
| Native cancellation/error | `signInWithGoogle` catch calls `session.finishNative()`, then `session.settle()` once. | One ActivityResult -> one PluginCall reject. | UNIT-TESTED; native path CODE-REVIEWED only |
| Launch or preflight failure | Outer catch calls `session.settle()` once; no native result exists. | No request was accepted, or the request rejects once. | UNIT-TESTED |
| Activity recreation/destruction | No JavaScript lifecycle observer. PR6 restores a quarantined request natively. | PR6 registry owns the stale result; this branch cannot verify it. | CODE-REVIEWED; DEVICE-VERIFIED open |
| User abandonment | `session.abandon()` once; late success -> `commitResult()` false -> `GOOGLE_SIGN_IN_ABANDONED`; catch `settle()` is a no-op. | `abandonSignIn` requested only when the plugin exposes it. | UNIT-TESTED; native acceptance unconfirmed |

**Recovery blocker:** without PR6's native `abandonSignIn`, the JavaScript attempt is abandoned but the native promise can stay pending. `activeSignInSession.isAwaitingNative()` then blocks a retry with `GOOGLE_SIGN_IN_BUSY` until the native promise settles or the app restarts. Clearing the JavaScript session by force would allow a second native request while the first ActivityResult may still arrive, which risks a stale callback or duplicate settlement. This branch therefore does not force-clear it.

**Smallest correct follow-up (PR6):** make `abandonSignIn` reject the original PluginCall exactly once, remove the request from the registry, and resolve an explicit payload such as `{ accepted: boolean, quarantined: boolean }`. Then PR5 can report a confirmed cancellation, clear the active session only after that settlement, and allow a retry. Do not add a cosmetic `Promise.race` timeout as a substitute.

### Native result limitation

PR6's `abandonSignIn` currently calls `call.resolve()` both when it accepted the abandonment and when the diagnostic ID no longer matched. The JavaScript bridge therefore cannot distinguish "cancelled" from "request not found". The code reports `native.requested`, not `native.cancelled`. The JavaScript session guard is the safety boundary for late results; the PR6 follow-up above is required before claiming native cancellation.

### Restart and quarantine

- A process restart clears JavaScript module state, so a new attempt starts with a fresh session.
- PR6 restores a quarantined legacy Activity request natively after process death and refuses a new native `begin` until the stale result arrives or the registry is cleared.
- Therefore a restart can recover the JavaScript UI, but a still-quarantined native chooser may reject the next native attempt. This is a native/device path and was not executed here.
- **Open:** device test for process death with the chooser open, then relaunch and retry.

### Tests

`tests/google-signin-session.test.mjs` covers successful commit, late result after abandonment, locally disabled storage, resolve-before-abandon, abandon-before-resolve, watchdog-style abandonment, native method absence, successful native request, and native failure. `tests/google-auth.test.mjs` covers new diagnostic stages/codes.

## 3. Backup safety

`parseBackupDocument` now validates:

- bare arrays, `subscriptions`, `items`, `services`, `data`, `data.subscriptions`, `data.items`, and `data.services`;
- every subscription through the existing strict schema (price, cycle, date, category, duplicate IDs);
- an included budget at root or nested `data` level (`amount` finite and non-negative, currency in the supported list);
- locale metadata, ignoring unsupported values;
- the existing 2 MiB and malformed-JSON limits.

`applyBackupDocument` writes subscriptions, budget, and locale in one `writeStorageAtomically` transaction. The UI confirms only after parsing succeeds, so a rejected file never reaches a write. A backup without budget/locale keeps current values; an unsupported locale keeps the current locale.

`tests/storage.test.mjs` covers every wrapper, malformed/invalid/oversized/duplicate documents, invalid budget and currency, unsupported locale, exported v1 round-trip, and unchanged storage after every rejected import.

**Open:** device-level import of a real 1.0.80 export, confirmation dialog, and rollback behaviour under storage quota pressure.

## 4. Privacy and local-only data

- `scripts/patch-android-manifest.py` applies `allowBackup=false`, `fullBackupContent`, and `dataExtractionRules`, and writes legacy + Android 12+ exclusion files for `root`, `file`, `database`, `sharedpref`, and `external`.
- `verify_manifest()` re-parses the generated manifest and XML, checks every attribute, checks the exact-alarm permission appears once, and rejects reduced rules.
- `--check` runs without modifying files. `android.yml`, `android-auth-patch.yml`, and `android-release.yml` run patch then `--check`.
- Copy in all seven locales now says data stays on the device, exports are manual, and Google sign-in/profile/avatar may contact Google. The avatar keeps `referrerpolicy="no-referrer"`.
- `tests/privacy.test.mjs` rejects Firebase, Supabase, analytics, trackers, paid SDKs, and cloud endpoints in shipped source.

**Open:** confirm the merged release manifest in CI artifacts and on a device (`adb shell dumpsys package` / backup policy inspection). The source-level rules are not a substitute for inspecting the built APK/AAB.

## 5. Reminders and exact alarms

- The manifest requests user-grantable `SCHEDULE_EXACT_ALARM`; it does not use restricted `USE_EXACT_ALARM`.
- The pinned `@capacitor/local-notifications@7.0.7` checks `canScheduleExactAlarms()` and falls back to `setAndAllowWhileIdle` when access is denied.
- `synchronizeRemindersWithAdapter` schedules whenever notification display permission is granted. Exact-alarm access only changes timing precision; it never blocks reminders.
- `requestReminderPermission` asks for notification display permission first, then exact-alarm settings, and survives an exact-alarm settings failure.
- Tests cover denied display permission, denied/granted exact alarm, inexact fallback, cancellation of previous IDs, disabled reminders, non-native environments, and settings failures.
- **Device-only gaps:** reboot restore, force-stop/restart, OEM battery managers, timezone change, DST transition, and actual delivery timing. These are not claimed.

**Play policy note:** `SCHEDULE_EXACT_ALARM` is a special app access and may require a Play Console declaration/justification. The app must remain usable when it is denied. That declaration and review are manual Play Console work, not code.

## 6. Reproducible release and dependencies

- `package-lock.json` is tracked at the repository root.
- All direct dependencies and devDependencies are exact versions; `tar` is overridden to `8.1.0`.
- All four workflows run `npm ci`, `npm audit --package-lock-only --audit-level=high`, and `node scripts/verify-auth-plugin-patch.mjs`.
- No workflow runs `npm install` or claims the lockfile is untracked.
- `tests/test_release_workflows.py` enforces these properties.

No dependency was upgraded in this change.

## 7. Google Play AAB readiness

- `android-release.yml` still builds the signed APK for direct QA.
- It now also runs `./gradlew bundleRelease`, verifies the AAB with `jarsigner -verify` and `keytool -printcert -jarfile`, and compares the AAB signer SHA-1 with the APK signer SHA-1.
- Both artifacts are uploaded as workflow artifacts. Nothing is uploaded to Play.
- The existing keystore secret path is unchanged; no secret is printed.
- **Historical PR #5 behavior:** it used `github.run_number` for `versionCode` and a branch-conditional `LOPYRA_VERSION_NAME`. The integration branch replaces both with the committed `release-version.json` source described in section 13.

**Open Play gate:** confirm the highest `versionCode` already present in Play Console. The committed semantic scheme cannot be compared with Play without owner-supplied Console evidence; Play remains the authority.

**Version source (code fixed on integration branch):** `android-release.yml` reads `release-version.json` for every ref. `prepare-android-release.py` rejects a `versionCode` outside the `versionName` block, so a missing or stale override cannot produce `1.0.<run_number>` or a lower code. Bump the file deliberately for the next release. The artifact-level check remains open until a real Play upload.

## 8. PR7 visual validation and design-system drift

- PR7 adds `src/ui/spending-snapshot.mjs`, copy, and snapshot styles. Source review found no billing or network calls.
- Headless Chromium at 360 x 800 was used against the built `www/` output. English light/dark, Arabic RTL light/dark, empty and one-item states were reviewed. The snapshot, subscription card and bottom navigation fit without horizontal scrolling.
- This is browser-only evidence. It is not DEVICE-VERIFIED and does not replace a physical Android check for font fallback, system bars, keyboard overlap or touch targets.
- A narrow-editor rule was added for the PR #8 form (`@media(max-width:380px){#editor .grid{grid-template-columns:1fr}`). It fixes truncated English category/cycle labels at 360 px and does not recolor or restyle unrelated components.
- BRAND.md treats the icon indigo/plum gradient as separate from the interface Deep Teal/Mint/Warm Gold tokens. The global CSS root and `theme-color` still use the older Indigo/Lavender palette; PR7 scopes its tokens to the snapshot.
- Recommendation: staged migration, not a global recolor in this hardening task. See `docs/design-system-drift-spending-snapshot.md`.

## 9. Manual gates still requiring the user

1. Review of PR #5, #6, #7 and #8 after this branch advances; PR #6 must be rebased/reviewed before native cancellation can be claimed.
2. Physical Samsung A15 (or dedicated QA device) sign-in matrix, including process death with the chooser open.
3. In-place upgrade 1.0.80 → 1.0.84 and JSON export/import restore, including legacy channel/link aliases.
4. Reboot, force-stop, timezone/DST, permission-denied reminder delivery.
5. Play Console highest `versionCode`, exact-alarm declaration/justification, data-safety form, and AAB/APK signer comparison.
6. Final visual review of PR7 and PR #8 at 360 px on a real device in Arabic RTL and English, light and dark, empty and one-item.
7. Any Play upload, release publication, or production deployment.

## 10. Final commit and CI evidence

**Base commit at audit start:** `0fce2dc` (previous head).

**Hardening commits:**

- `5274bdd18c0dab0743b6cddeab8a435a4901aa5e` — primary hardening changes and docs.
- `6097d8c6ea19a4fa069ead1ea7e341ad2c69463e` — tolerate indented keytool SHA-1 output.
- `c1b9f0610025c3a2b41f07953e1da9b99716f558` — normalize AAB and APK SHA-1 comparison to 40 hex characters.

**Hardening code head:** `c1b9f0610025c3a2b41f07953e1da9b99716f558`. Documentation-only commits after this SHA do not change the tested code or the release artifact.

**PR #8 child branch code head:** `092f938ec5f02c8d32aab68702f1d0d6ebf88af2` (`feature/provider-management-links`). It adds the billing-channel and provider-management-link feature, tests, the narrow-editor CSS rule, and a `LOPYRA_VERSION_NAME: '1.0.84'` pin in `android-release.yml`. It does not change application ID, signing identity, `versionCode`, or upload to Play. The integration branch supersedes that display-name pin with `release-version.json`, which controls both values.

**CI on PR #8 code head `092f938` (2026-12-08):**

- [Core Tests push run 48177480280](https://github.com/SalatTime/subs-tracker/actions/runs/48177480280) — success.
- [Core Tests PR run 48177492474](https://github.com/SalatTime/subs-tracker/actions/runs/48177492474) — success.
- Earlier feature-code run on `337c6b7`: Core Tests push [48165988862](https://github.com/SalatTime/subs-tracker/actions/runs/48165988862), PR [48166162560](https://github.com/SalatTime/subs-tracker/actions/runs/48166162560), and Android auth-patch [48166080179](https://github.com/SalatTime/subs-tracker/actions/runs/48166080179) — all success. The auth-patch run verified the manifest/backup patch and compiled a debug APK with no release key.

**CI on the final code head (2026-12-08):**

- [Core Tests PR run 48160017991](https://github.com/SalatTime/subs-tracker/actions/runs/48160017991) — success.
- [Core Tests push run 48160008778](https://github.com/SalatTime/subs-tracker/actions/runs/48160008778) — success.
- [Android auth-patch PR run 48160018104](https://github.com/SalatTime/subs-tracker/actions/runs/48160018104) — success.
- [Android auth-patch push run 48160008750](https://github.com/SalatTime/subs-tracker/actions/runs/48160008750) — success.
- [Android release APK+AAB run 48160965971](https://github.com/SalatTime/subs-tracker/actions/runs/48160965971) — success.

**Release artifact evidence from run 48160965971:**

- Historical run-number scheme: `versionCode=10401`, `versionName=1.0.84`, `run_number=104`, `run_attempt=1`. Superseded by `release-version.json` on the integration branch (`versionCode=1008401`).
- APK artifact `lopyra-qa-update-1.0.84`, 4,457,658 bytes.
- AAB artifact `lopyra-qa-update-1.0.84-aab`, 4,497,492 bytes.
- APK and AAB signer SHA-1 both `ED8FB6942918DD455A77239E299CE386F75A92F3`.
- `jarsigner` reported the AAB verified; `keytool` reported one signer certificate.
- Artifacts are QA workflow artifacts only. Nothing was uploaded to Google Play or published as a release.

**Failed attempts retained for audit:** release runs 48158556854 and 48159350094 failed on AAB verification parsing bugs, now fixed; run 48160013504 failed on an external Maven Central 429 rate limit, and the retry succeeded.

**Still not evidenced:** physical-device sign-in, process-death/quarantine recovery, backup/D2D restore, reminder delivery, in-place 1.0.80→1.0.84 upgrade, highest Play `versionCode`, Play signer match, exact-alarm declaration, and PR7 visual acceptance.

## 11. Follow-up audit — 2026-12-08 (current heads)

**Heads reviewed:** PR #5 `3be8181c2d38fed3befe43503913fa83b2422cb9`; PR #6 `dc5e80a` (new test commit); PR #7 `1296507` (new test commit); PR #8 `092f938ec5f02c8d32aab68702f1d0d6ebf88af2`.

### 11.1 PR #6 native sign-in lifecycle

`SignInRequestRegistry` is process-scoped and every public method is `synchronized`. The audit found these exactly-once properties:

- `begin()` admits one request and rejects a second while `current` is non-null. A quarantined external operation keeps `current` non-null until a matching late result or `finishAbandonedFlow()` clears it.
- `consumeLegacyActivityResultWithReceipt()` accepts a result only in `LEGACY_ACTIVITY_PENDING`. A duplicate or wrong attempt token returns `DROP`; an abandoned/settled request returns `DROP_AND_RELEASE` and clears the registry. Only one caller can receive `ACCEPT`.
- `trySettle()` sets `settled` and clears `current`; a second settlement returns false. `settleSignInOnMainThread()` resolves/rejects and releases the `PluginCall` only after `trySettle()` succeeds.
- `abandon()` rejects the original `PluginCall` once, nulls its token/handler, and keeps a quarantine only when an external operation is pending.
- `destroy()` rejects only an unsettled original call, and retains a quarantine for a pending external operation.

New JUnit tests were added to PR #6 in `SignInRequestRegistryTest`:

- `restoredLegacyQuarantineRejectsRepeatedAbandonAndStaysBlocked`
- `concurrentAbandonAndLegacyResultReleaseExactlyOnce`
- `destroyAfterLegacyResultButBeforeSettlementRejectsOnceAndClearsState`

These tests are CI-VERIFIED on PR #6 head `fb9f30d`: Core Tests run 48179971893 and Android auth-patch run 48179971817 both succeeded.

**Precise blockers:**

1. **Legacy Activity cancellation is not implemented.** `GoogleAuthProvider.cancelPendingSignIn()` only calls `credentialManager.cancelPendingRequest()`. It does not cancel the legacy GoogleSignIn `startActivityForResult` chooser. `abandonSignIn` rejects the original call and quarantines, but the Google UI can stay open and its result may never arrive. In that case every later native `begin()` returns `auth/busy` until process restart.
2. **A repeated abandon after process recreation is not accepted.** `restoreState()` calls `restoreLegacyQuarantine()`, which marks the request `abandoned` and `settled`. A later `abandon()` for the same diagnostic ID returns `accepted=false` and leaves the quarantine in place. The new test codifies this. There is no native or JavaScript recovery path except a late matching result or app restart.
3. **The JS bridge cannot see acceptance.** `abandonSignInOnMainThread()` resolves with no payload in both the accepted and not-found cases. PR #5 therefore reports `native.requested`, not `native.cancelled`.
4. **PR #6 must be integrated before native cancellation is claimable.** The two-dot diff omits files added to PR #5 after the merge base, so it is not a merge preview. A local `git merge --no-commit` of `origin/hardening/auth-native-registry` into current PR5 completed with no conflicts and no deleted files; `src/platform/google-signin-session.mjs`, PR5 docs/tests and the manifest `--check` step were preserved. Review and CI on the merged result are still required.

**Smallest correct follow-up:** merge PR #5 into PR #6 and re-run CI, then choose one of these two documented options:

- Keep the quarantine and return `{ accepted, quarantined, canRetry: false }`; the UI must tell the user to return to the Google window or restart. This is honest but not a recovery.
- Add an explicit `releaseQuarantine({ requestId })` that clears only the matching abandoned request. The attempt-token check already drops a late result, so a late chooser result cannot settle a newer request. This still needs a device test with the chooser open, then process death, then retry.

A `Promise.race` timeout was **not** added: it would only abandon the JavaScript promise and would not cancel the native request.

**`app.mjs connectGoogleAccount`:** both sign-in and Continue are disabled while the native promise is pending. There is no app-level recovery if the native promise never settles. The PR #5 session guard throws `GOOGLE_SIGN_IN_BUSY` and the 60-second watchdog abandons the JavaScript attempt, but the legacy native promise can remain pending. That is the blocker above, not something a cosmetic timeout fixes.

### 11.2 PR #7 visual and locale validation

- All seven locales contain all six spending-snapshot keys. A new Node test enforces this.
- Headless Chromium at 360 px was used for English light, English dark, and Arabic RTL light with one item. The empty state is covered by the model test and an earlier browser check.
- The snapshot, subscription card and bottom navigation fit without horizontal scrolling. The fixed bottom navigation overlays scrollable content, as designed.
- Arabic uses `margin-inline-end:auto` on the fill, which anchors the bar to the right in RTL. The screenshot is visually consistent with the CSS.
- This is browser-only. Device font fallback, system bars, keyboard overlap and touch targets remain DEVICE-VERIFIED open.
- **PR #7 merges cleanly onto current PR #5** in a local no-commit test, with no file deletions. It overlaps PR #8 in `index.html`, `src/app.mjs` and `src/i18n/messages.mjs`; the combined #7+#8 merge conflicts only in `index.html` CSS insertion. Resolve by keeping both style blocks, then re-run CI. Do not merge the stale two-dot diff as a substitute for a merge commit.

### 11.3 Release workflow and versionCode

- `android-release.yml` has `permissions: contents: read` and only uses `actions/upload-artifact`. There is no Play upload, GitHub Release, external publish or deploy step. CODE-REVIEWED.
- Release run 104 succeeded with `versionCode=10401`, `versionName=1.0.84`, `run_number=104`, `run_attempt=1`. `jarsigner` verified the AAB, `keytool` reported one signer, and the APK/AAB signer SHA-1 matched. CI-VERIFIED. This is historical evidence for the superseded run-number scheme.
- **Historical risk:** the `run_number * 100 + run_attempt` formula depended on one workflow's counter and could reset or fall below an externally produced code. The integration branch replaces it with a committed semantic block and rejects mismatches. Neither scheme proves the highest Play `versionCode`; no Play Console access was used, so PLAY-VERIFIED remains open and no guarantee is claimed.
- The release workflow uses the existing `LOPYRA_SIGNING_JSON` secret and writes the keystore only to `RUNNER_TEMP`. No signing material was read, printed or changed during this audit.

### 11.4 Backup, privacy and reminder test additions

- `tests/privacy.test.mjs` now recursively scans every `src/**/*.mjs` file instead of only the top level, and rejects direct `fetch`, `XMLHttpRequest`, `sendBeacon` and `WebSocket` in application source. The service worker is excluded from that primitive check because it legitimately handles local cache fetches.
- `tests/storage.test.mjs` now includes an oversized rejected document in the “rejected import leaves storage unchanged” matrix.
- `tests/notification-manager.test.mjs` now covers a scheduler failure: the previous notification IDs remain in storage so the next sync can retry. The old notifications were already cancelled, so this is a retry guarantee, not a delivery guarantee.
- `docs/backup-policy-user-impact-1.0.84.md` records the user-visible consequences of `allowBackup=false`: no Android cloud backup, no D2D transfer, local data survives an update, uninstall/reinstall loses data unless manually exported, and pre-existing Google snapshots are not deleted by this change.

### 11.5 Evidence classification for this follow-up

| Item | Classification |
| --- | --- |
| PR #6 registry exactly-once logic | CODE-REVIEWED; UNIT-TESTED; CI-VERIFIED on `fb9f30d` |
| PR #6 legacy cancellation / quarantine recovery | CODE-REVIEWED; blocker open; DEVICE-VERIFIED open |
| PR #7 locale coverage | UNIT-TESTED; CI-VERIFIED on `1296507` |
| PR #7 360 px visual | CODE-REVIEWED + browser screenshots; DEVICE-VERIFIED open |
| Release workflow no-publish | CODE-REVIEWED; CI-VERIFIED by run 104 |
| versionCode vs Play | UNIT-TESTED for the committed version block; PLAY-VERIFIED open |
| Backup policy user impact | CODE-REVIEWED; UNIT-TESTED; DEVICE-VERIFIED open |
| Privacy recursive scan / no-network | UNIT-TESTED |
| Reminder scheduler failure | UNIT-TESTED; delivery DEVICE-VERIFIED open |

## 12. Independent verification — 2026-12-08 current heads

This section records the checks run after the follow-up audit. It does not replace device or Play evidence.

### 12.1 Heads and CI

| PR | Branch | Head | CI evidence |
| --- | --- | --- | --- |
| #5 | `hardening/1.0.84-release-gates` | `3be8181c2d38fed3befe43503913fa83b2422cb9` | Core Tests PR 48163511046, push 48163494278; Android auth-patch PR 48163511136, push 48163494191 — all success |
| #6 | `hardening/auth-native-registry` | `fb9f30d4a54f917f98c2b614e9ba916b6d25c9d2` | Core Tests 48179971893; Android auth-patch 48179971817 — success |
| #7 | `feature/ui-spending-snapshot` | `12965079f086600ffc3d76eb790f928ba92ce591` | Core Tests PR 48178804026, push 48178793760 — success |
| #8 | `feature/provider-management-links` | code `092f938ec5f02c8d32aab68702f1d0d6ebf88af2`; evidence commit `9b4664d` | code head: Core Tests PR 48177492474, push 48177480280; evidence commit: PR 48181809511, push 48181800722 — success |

All four PRs remain open drafts. PR #5 remains based on `main`; #6, #7 and #8 target `hardening/1.0.84-release-gates`. No merge, force-push, release, Play upload or deployment was performed.

### 12.2 Ancestry and conflict checks

A local `git worktree` test merged each child branch into current PR #5 with `git merge --no-commit --no-ff`:

- PR #6 into PR #5: clean, no conflicts, no deleted files. `src/platform/google-signin-session.mjs`, PR5 docs/tests and the generated-manifest `--check` step remain present.
- PR #7 into PR #5: clean, no conflicts, no deleted files.
- PR #7 + PR #8 into PR #5: one conflict in `index.html` at the `</style>` insertion point. The resolution is to keep both CSS blocks (Spending Snapshot and provider-management styles). `src/app.mjs` and `src/i18n/messages.mjs` auto-merged.

The two-dot `git diff PR5..PR6` is not a merge preview: it omits files added to PR5 after the merge base and therefore looks like a deletion. The merge test above is the relevant evidence. A merge commit still needs review and CI on the merged tree.

### 12.3 PR #8 code review and tests

- Schema adds optional `channel`, `manageUrl`, `cancelUrl`; old records and v1 exports load with `channel: "unknown"` and `null` links. No storage key was renamed or deleted.
- Import rejects invalid links through `validateSubscription`; the form rejects them before building the record.
- Directory URLs are validated against each entry's origin allow-list at module load. Custom links are marked unverified and never described as a completed cancellation.
- `npm test`: 153 tests pass, including all storage wrapper/malformed/oversized/duplicate/budget cases and the provider-link suite.
- `python3 -m unittest discover -s tests -p 'test_*.py'`: 33 tests pass.
- `npm run build:web`: success.
- Headless Chromium at 360 x 800: English and Arabic RTL editor, management panel, empty and one-item overview. No horizontal overflow. The service picker still truncates long provider names in the 3-column grid at 360 px; that is a pre-existing layout issue outside PR #8's management-panel scope and remains a visual follow-up.

### 12.4 Provider URL reachability

Reachability checks were attempted from the CI environment. Google Play, Netflix, YouTube, Spotify, Disney+ and `help.max.com` responded with HTTPS 200 or a normal redirect. `apps.apple.com/account/subscriptions` and `www.hbomax.com/subscription` returned HTTP 403 to the automated client, and `account.microsoft.com/services` timed out. These are likely bot/edge protections, not proof that the URLs are wrong, but they are not VERIFIED. A browser/device check remains open for Apple, Microsoft 365 and Max.

### 12.5 Release-workflow scope correction

PR #8 changed `LOPYRA_VERSION_NAME` from a branch-conditional value to a literal `'1.0.84'`. This is a release-workflow change. It did not alter `applicationId`, signing identity, the keystore secret or `versionCode`. The integration branch replaces that pin with `release-version.json`, which is the single source for both `versionName` and `versionCode`; the generator rejects any code outside the version's 100-code block. This is a code-review finding, not a Play-verified release.

### 12.6 Remaining blockers

- Physical-device sign-in matrix, including process death with the chooser open and retry after quarantine.
- Real 1.0.80 → 1.0.84 upgrade and legacy backup import on a device.
- Android backup/D2D exclusion inspection on the built artifact.
- Reminder delivery after reboot, force-stop, permission denial and DST/timezone change.
- Play Console highest `versionCode`, upload-key certificate match, exact-alarm declaration and data-safety form.
- Release dispatch may use any ref; `release-version.json` controls both values. Play Console highest `versionCode` is still unknown and must be compared before upload.
- Final 360 px Arabic RTL and English visual review on a real device.
- Review and CI of the merged PR #6/#7/#8 result; PR #7/#8 `index.html` conflict resolution.


## 13. Integration candidate version source — 2026-12-08

The integration branch replaces PR #5's `github.run_number`-derived `versionCode` and branch-conditional direct override with a committed, validated source.

- `release-version.json` contains `versionName=1.0.84` and `versionCode=1008401`.
- `scripts/prepare-android-release.py` rejects a `versionCode` outside `1008401..1008499` for `1.0.84`. The same rule applies to every future version: the code must stay inside the version's 100-code block, so `1.0.85` cannot be built with a code below `1008501`, and a workflow run-number reset cannot lower the code.
- `android-release.yml` passes only `LOPYRA_RELEASE_VERSION_FILE` and the signing secret to the generator. It no longer passes `LOPYRA_RUN_NUMBER`, `LOPYRA_RUN_ATTEMPT` or `LOPYRA_VERSION_NAME`.
- The observed historical CI codes were `100` (main run 100) and `10401` (hardening run 104). The candidate code `1008401` is higher than both.
- **Play gate remains open:** no Play Console access was available, so the highest code already registered for `com.salattime.lopyra` is unknown. This document does not claim that `1008401` is above the Play value; the owner must confirm that before any upload.
- The application ID, signing identity, keystore and Play upload path are unchanged.

## 14. Integration improvement sweep — 2026-12-08

Implemented on `integration/lopyra-1.0.84-candidate` after the four PRs were merged:

- At widths up to 380px, the service picker uses two columns instead of three. The previous three-column layout wrapped brand names into unreadable fragments. The form already used one column.
- Service names in the picker, list and upcoming rows use `dir="auto"`, so `Disney+` and `Apple TV+` keep Latin order in an Arabic UI while Arabic names stay RTL. The service-name input also uses `dir="auto"`; the two URL inputs use `dir="ltr"`.
- Keyboard focus is now visible on links and `<summary>` elements, not only buttons, inputs and selects.
- Both budget bars expose `role="progressbar"`, `aria-valuemin`, `aria-valuemax` and a live `aria-valuenow`.
- The release workflow now reads the APK with `aapt2 dump badging` and fails unless the embedded code and name match `release-version.json`.

Deferred, with reasons:

1. **Play Console comparison** — blocked on owner-supplied highest `versionCode`; no Play access is available.
2. **Physical-device RTL and 360px acceptance** — headless Chromium screenshots at 360px in Arabic were checked, but the device gates in `docs/1.0.84-release-gates.md` remain open.
3. **AAB embedded-version check** — `aapt2` reads APKs, not AAB protobuf manifests. Adding bundletool would add a CI dependency; the signed AAB is already verified by `jarsigner`/`keytool`.
4. **Single-pass spending summaries** — `summarizeSpending` and `getBudgetStatus` run once for the snapshot and once for insights. The lists are small; refactoring before release adds risk for little gain.
5. **Live-region announcements for management notes** — the panel updates as the user types. Announcing every change could be noisy; leave it for a focused accessibility pass.
6. **Larger service directory** — adding providers needs source and URL review. Not a release-blocking change.


### 14.1 Exact-SHA verification evidence — `b94f232`

- Core tests: [run 48191064180](https://github.com/SalatTime/subs-tracker/actions/runs/48191064180) — success.
- Signed release APK/AAB: [run 48191070576](https://github.com/SalatTime/subs-tracker/actions/runs/48191070576) — success.
- Debug APK: [run 48191074111](https://github.com/SalatTime/subs-tracker/actions/runs/48191074111) — success.
- Native auth patch: [run 48191077167](https://github.com/SalatTime/subs-tracker/actions/runs/48191077167) — success.
- The release log reports `versionCode=1008401`, `versionName=1.0.84`, the generated manifest backup-policy check, an APK badging check, and matching APK/AAB signer SHA-1 `ED8FB6942918DD455A77239E299CE386F75A92F3`.
- Draft integration PR: [#9](https://github.com/SalatTime/subs-tracker/pull/9), targeting `hardening/1.0.84-release-gates`. No merge was performed.

## 15. Locale scope correction — Turkish removed (2026-12-09)

The owner workflow mandate (issue #11) and the current task both specify exactly six user-facing locales: `en, ar, fr, es, de, pt`. The codebase previously shipped Turkish (`tr`) as an unintended seventh locale. It is now removed from user-facing scope.

Changes on `integration/lopyra-1.0.84-candidate`:

- `src/i18n/messages.mjs`: `SUPPORTED_LOCALES` is now the six agreed locales; the `tr` message block and its `getIntlLocale` mapping were removed. `MESSAGE_KEYS` is unchanged at 157 keys, and every remaining locale still contains every key.
- `src/storage/subscriptions.mjs`: `SUPPORTED_LOCALES` now matches the six-locale set, so an imported backup carrying `locale: "tr"` keeps the current locale instead of applying Turkish.
- `index.html`: the `Türkçe` language option was removed.
- `README.md` and the provider-management/acceptance docs now state six languages.
- `tests/i18n.test.mjs` asserts the six-locale set and that `tr-TR` resolves to English with English fallback copy. `tests/storage.test.mjs` asserts `normalizeBackupLocale("tr", "en") === "en"`.

Compatibility and data-safety notes:

- This is a UI-scope change only. Subscription records, budget and storage keys are untouched; no user data is deleted.
- A device that previously stored `lopyra.locale.v1 = "tr"` now resolves to English on load. Arabic RTL and the other five locales are unaffected.
- Local evidence in this environment: `npm test` 159 passing (2 failures are only the missing-`node_modules` `@capacitor/*` imports, which pass in CI), `python3 -m unittest` 36 passing. CI on the exact resulting head is required before this is treated as release evidence.

Status: CODE-REVIEWED; UNIT-TESTED locally; CI pending on the new head. Not DEVICE-VERIFIED.

## 16. Connected-tools policy and work lanes (2026-12-09)

The connector inventory, Lopyra policy and parallel work-lane plan now live in `docs/lopyra-1.0.84-completion-roadmap.md` (sections "Connected-tools inventory and Lopyra policy" and "Parallel work lanes"). Summary: GitHub is the evidence ledger and CI source; OpenHands is the sole writer on the candidate branch; AndroidHarness is a user-operated read-only auditor via `docs/androidharness-audit-pack-1.0.84.md`; design/media connectors are reference-only with no paid generation; cloud/data connectors are not used and PostHog is forbidden. No connector adds an SDK, secret, analytics or external backend to the shipped app.

The owner-reported physical-device PASS of 2026-12-09 is recorded as OWNER-REPORTED in the roadmap evidence ledger and in `docs/release-acceptance-checklist-1.0.84.md`; it is not CI or independently verified evidence, and the formal DV rows stay open. Remaining release blockers are the two owner Play Console checks: highest existing `versionCode` and upload-key certificate match.
