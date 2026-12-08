# Lopyra 1.0.84 hardening — engineering audit

**Branch:** `hardening/1.0.84-release-gates` (PR #5, draft, base `main`)
**Stack:** PR #6 `hardening/auth-native-registry` (base: this branch), PR #7 `feature/ui-spending-snapshot` (base: this branch)
**Base commit at audit start:** `0fce2dc` (`Use committed npm lockfile and harden dependency caches`)
**Code commit:** _recorded in the final section after commit_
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
| PR stack | #5, #6, #7 are separate open drafts. #6 and #7 both base on #5, not on each other. | CODE-REVIEWED |
| PR5 docs | Stale "lockfile generated in CI / not tracked" comments existed in all four workflows. Replaced. PR5 body still needs a manual refresh because it claims no lockfile/`npm ci`. | CODE-REVIEWED |
| Google sign-in lifecycle | Added a JavaScript session controller, late-result guard, explicit abandon path, native `abandonSignIn({requestId})` call, and watchdog wiring. Native abandonment is requested, not confirmed, because PR6 currently resolves without acceptance metadata. | UNIT-TESTED |
| Backup safety | Import now parses and validates the full document (subscriptions, budget, locale, duplicates, 2 MiB, malformed JSON) before confirmation, then writes all keys atomically. Rejected imports do not mutate storage. Exported v1 backups still import. | UNIT-TESTED |
| Privacy | All release build paths apply `allowBackup=false`, legacy and Android 12+ cloud/device-transfer exclusions, and a post-patch verification step. Copy now states local/manual export and Google profile/avatar contact. | UNIT-TESTED (generated-manifest checks); CI-VERIFIED in runs 48160018104 and 48160965971 |
| Reminders | Exact-alarm permission is optional; denied access still schedules through the pinned plugin's inexact fallback. Permission ordering and adapter behaviour are tested. Reboot/force-stop/OEM delivery remain device-only. | UNIT-TESTED |
| Reproducible install | Root `package-lock.json` is committed; direct dependencies are exact; all four workflows use `npm ci` and verify the native patch. | UNIT-TESTED |
| Google Play build | Release workflow now builds and uploads a signed AAB alongside the APK, verifies the AAB with `jarsigner`/`keytool`, and compares its signer SHA-1 with the APK signer. No Play upload. | CI-VERIFIED in run 48160965971 |
| Versioning | Hardening now uses `github.run_number` for monotonic `versionCode` and a `1.0.84` display-name override. The release run produced `versionCode=10401`. Highest Play `versionCode` still must be confirmed. | UNIT-TESTED; CI-VERIFIED; PLAY-VERIFIED open |
| Provider links | Optional billing channel and HTTPS manage/cancel links are stored without claiming Lopyra can cancel a provider subscription. Legacy channel/link aliases remain readable. | CODE-REVIEWED; UNIT-TESTED; CI-VERIFIED in runs 48165988862, 48166162560, 48166080179 |
| PR7 visual | Spending Snapshot was reviewed by source and with headless Chromium at 360 x 800 in English/Arabic, light/dark, empty/one-item states. This is browser-only, not device evidence. | CODE-REVIEWED; browser screenshots reviewed; DEVICE-VERIFIED open |
| Design system | BRAND.md separates the indigo/plum icon gradient from Deep Teal/Mint/Warm Gold UI tokens; global CSS/theme-color still use the older Indigo/Lavender palette. PR7 scopes new tokens to the snapshot. Staged migration recommended. | CODE-REVIEWED |
| Monetization | No billing, paywall, price, or market claim was added to shipped source. | CODE-REVIEWED |

## 1. PR stack and documentation reconciliation

- `origin/main` at audit refresh is `c84357d` ("Explicitly exclude Lopyra data from cloud and device-transfer backups"). It already sets `allowBackup=false` and the two XML rule files, but it has no generated-manifest `--check` verifier and no AAB build. PR #5 adds both without changing the signing identity.
- PR #5 is the only draft based on `main`.
- PR #6, PR #7 and PR #8 all target `hardening/1.0.84-release-gates`. They are siblings, not a linear stack.
- PR #8 adds the billing channel and provider management links described in `docs/provider-management-links-1.0.84.md`. It is draft-only and does not touch signing, versioning or release workflows.
- PR #6 owns the native `SignInRequestRegistry` and `abandonSignIn` method. PR #5 now calls that method only when the installed plugin exposes it; it does not guess a bridge name.
- PR #6 must be reviewed and integrated before native cancellation can be treated as available in a shipped build.
- PR #6 head `8eb6144` and PR #7 head `d6a4d13` both had green Core Tests and, for #6, a green Android auth-patch build at the time of this audit. Both are now behind the advanced hardening base (`3be8181`); review them against the new base before merge. PR #7 also overlaps PR #8 in `index.html`, `src/app.mjs` and `src/i18n/messages.mjs`, so one must be rebased after the other. No rebase or force-push was performed.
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
- Hardening now uses `github.run_number` for `versionCode` and `LOPYRA_VERSION_NAME=1.0.84` for the display name. This avoids the previous `84xx` artifact being lower than a main release built from run number `100xx`.

**Open Play gate:** confirm the highest `versionCode` already present in Play Console. The run-number scheme is monotonic for this workflow, but Play is the authority.

**Open version-name gate:** `android-release.yml` sets `LOPYRA_VERSION_NAME=1.0.84` only when the ref is `hardening/1.0.84-release-gates`. A dispatch or tag build from `main` leaves it empty, and `prepare-android-release.py` falls back to `1.0.<run_number>`. Before a real release from `main` or a tag, set the intended display name explicitly or change the workflow. This audit did not guess or change that value.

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

**PR #8 child branch code head:** `3441148ef23e01a57b84e34800d66e61d1d3efa6` (`feature/provider-management-links`). It adds only the billing-channel and provider-management-link feature plus tests and the narrow-editor CSS rule. It does not change signing, versioning, release workflows or application ID.

**CI on PR #8 code head (2026-12-08):**

- [Core Tests push run 48167287607](https://github.com/SalatTime/subs-tracker/actions/runs/48167287607) — success.
- [Core Tests PR run 48167302385](https://github.com/SalatTime/subs-tracker/actions/runs/48167302385) — success.
- Earlier feature-code run on `337c6b7`: Core Tests push [48165988862](https://github.com/SalatTime/subs-tracker/actions/runs/48165988862), PR [48166162560](https://github.com/SalatTime/subs-tracker/actions/runs/48166162560), and Android auth-patch [48166080179](https://github.com/SalatTime/subs-tracker/actions/runs/48166080179) — all success. The auth-patch run verified the manifest/backup patch and compiled a debug APK with no release key.

**CI on the final code head (2026-12-08):**

- [Core Tests PR run 48160017991](https://github.com/SalatTime/subs-tracker/actions/runs/48160017991) — success.
- [Core Tests push run 48160008778](https://github.com/SalatTime/subs-tracker/actions/runs/48160008778) — success.
- [Android auth-patch PR run 48160018104](https://github.com/SalatTime/subs-tracker/actions/runs/48160018104) — success.
- [Android auth-patch push run 48160008750](https://github.com/SalatTime/subs-tracker/actions/runs/48160008750) — success.
- [Android release APK+AAB run 48160965971](https://github.com/SalatTime/subs-tracker/actions/runs/48160965971) — success.

**Release artifact evidence from run 48160965971:**

- `versionCode=10401`, `versionName=1.0.84`, `run_number=104`, `run_attempt=1`.
- APK artifact `lopyra-qa-update-1.0.84`, 4,457,658 bytes.
- AAB artifact `lopyra-qa-update-1.0.84-aab`, 4,497,492 bytes.
- APK and AAB signer SHA-1 both `ED8FB6942918DD455A77239E299CE386F75A92F3`.
- `jarsigner` reported the AAB verified; `keytool` reported one signer certificate.
- Artifacts are QA workflow artifacts only. Nothing was uploaded to Google Play or published as a release.

**Failed attempts retained for audit:** release runs 48158556854 and 48159350094 failed on AAB verification parsing bugs, now fixed; run 48160013504 failed on an external Maven Central 429 rate limit, and the retry succeeded.

**Still not evidenced:** physical-device sign-in, process-death/quarantine recovery, backup/D2D restore, reminder delivery, in-place 1.0.80→1.0.84 upgrade, highest Play `versionCode`, Play signer match, exact-alarm declaration, and PR7 visual acceptance.

