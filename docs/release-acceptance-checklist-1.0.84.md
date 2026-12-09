# Lopyra 1.0.84 — release acceptance checklist

Status: **BLOCKED**. Check an item only with the stated evidence. CI success is not device QA. No item is DEVICE-VERIFIED or PLAY-VERIFIED yet.

Evidence key: **CR** code-reviewed · **UT** unit-tested · **CI** CI-verified on the exact head SHA · **DV** device-verified · **PV** Play-verified.

## A. Automated gates

- [x] **CR** Application ID remains `com.salattime.lopyra`; no signing identity or secret changed. The release workflow uses the existing `LOPYRA_SIGNING_JSON` secret without printing it.
- [x] **CR** No merge to `main`, no release publication, no Play upload, no deployment. The signed APK/AAB are workflow artifacts only.
- [x] **UT** Node suite passes: `npm test` (162 tests at 2026-12-09; 159 pass locally, 2 env-only failures where `@capacitor/*` is absent, 1 skipped; CI runs the full set).
- [x] **UT** Python suite passes: `python3 -m unittest discover -s tests -p 'test_*.py'` (36 tests).
- [x] **CR/UT** Locale scope is exactly `en, ar, fr, es, de, pt`; Turkish (`tr`) was removed from `SUPPORTED_LOCALES`, the language selector and `getIntlLocale`, and a stored/imported `tr` locale falls back to English. All six locales keep full key parity (157 keys).
- [x] **UT** Provider links: HTTPS-only custom links, channel aliases, Google/Apple/carrier/unknown routing, provider directory, stale-link flag, and legacy backup aliases are covered.
- [x] **UT** A rejected custom link shows a localized notice and does not save the record.
- [x] **UT** `npm audit --package-lock-only --audit-level=high` reports 0 vulnerabilities.
- [x] **UT** Backup parser accepts every supported wrapper and rejects malformed, invalid, oversized, duplicate, and invalid-budget documents without mutating storage. Unsupported envelope metadata is ignored, not applied. The rejected-import matrix includes an oversized document.
- [x] **UT** Exported v1 backup round-trips subscriptions, budget, and locale.
- [x] **UT** Sign-in session commits once, drops late results, blocks a second concurrent attempt, and requests native abandonment only when the method exists.
- [x] **UT** Reminders schedule through the inexact fallback when exact-alarm access is denied; a scheduler failure keeps the previous IDs for retry.
- [x] **UT** Privacy scan now recurses through every `src/**/*.mjs` file and rejects direct `fetch`, `XMLHttpRequest`, `sendBeacon` and `WebSocket` in application source. The service worker is excluded from the primitive check because it handles local cache fetches.
- [x] **UT** Generated-manifest verifier rejects `allowBackup=true`, missing/reduced backup rules, and missing exact-alarm permission.
- [x] **UT** Workflow guards require `npm ci`, the patch verifier, APK+AAB builds, `jarsigner`/`keytool` AAB verification, and no Play upload.
- [x] **CI** Core Tests green on PR #5 current head `3be8181`: PR [48163511046](https://github.com/SalatTime/subs-tracker/actions/runs/48163511046), push [48163494278](https://github.com/SalatTime/subs-tracker/actions/runs/48163494278). Earlier code head `c1b9f06`: PR [48160017991](https://github.com/SalatTime/subs-tracker/actions/runs/48160017991), push [48160008778](https://github.com/SalatTime/subs-tracker/actions/runs/48160008778).
- [x] **CI** Android debug compilation green via the auth-patch workflow on PR #5 current head `3be8181`: PR [48163511136](https://github.com/SalatTime/subs-tracker/actions/runs/48163511136), push [48163494191](https://github.com/SalatTime/subs-tracker/actions/runs/48163494191). Earlier code head `c1b9f06`: PR [48160018104](https://github.com/SalatTime/subs-tracker/actions/runs/48160018104), push [48160008750](https://github.com/SalatTime/subs-tracker/actions/runs/48160008750).
- [x] **CI** Android release workflow produced signed APK and AAB artifacts and both signature checks passed: [run 48160965971](https://github.com/SalatTime/subs-tracker/actions/runs/48160965971).
- [x] **CI** AAB signer SHA-1 equals APK signer SHA-1: `ED8FB6942918DD455A77239E299CE386F75A92F3` in run 48160965971.
- [x] **CI** No CI job uploaded to Google Play; only GitHub Actions artifacts were produced.
- [x] **CI** PR #6 head `fb9f30d`: Core Tests [48179971893](https://github.com/SalatTime/subs-tracker/actions/runs/48179971893) and Android auth-patch [48179971817](https://github.com/SalatTime/subs-tracker/actions/runs/48179971817) passed, including the new registry tests.
- [x] **CI** PR #7 head `1296507`: Core Tests PR [48178804026](https://github.com/SalatTime/subs-tracker/actions/runs/48178804026) and push [48178793760](https://github.com/SalatTime/subs-tracker/actions/runs/48178793760) passed.
- [x] **CI** PR #8 code head `092f938`: Core Tests push [48177480280](https://github.com/SalatTime/subs-tracker/actions/runs/48177480280) and PR [48177492474](https://github.com/SalatTime/subs-tracker/actions/runs/48177492474) passed.
- [x] **CI** PR #8 docs/test head `629f589`: Core Tests push [48182147186](https://github.com/SalatTime/subs-tracker/actions/runs/48182147186) and PR [48182156559](https://github.com/SalatTime/subs-tracker/actions/runs/48182156559) passed.
- [x] **CI** PR #8 earlier feature-code head `337c6b7`: Core Tests push [48165988862](https://github.com/SalatTime/subs-tracker/actions/runs/48165988862), PR [48166162560](https://github.com/SalatTime/subs-tracker/actions/runs/48166162560), and Android auth-patch [48166080179](https://github.com/SalatTime/subs-tracker/actions/runs/48166080179) passed; manifest/backup patch verified and debug APK compiled with no release key.
- [x] **CR** PR #8 changes schema/UI/i18n/tests, one narrow-editor CSS rule, and the `LOPYRA_VERSION_NAME: '1.0.84'` release pin. It does not change applicationId, signing identity, `versionCode`, or data keys. The integration branch supersedes this pin with `release-version.json`.
- [ ] **CR** The PR #8 display-name pin is a literal; it must be updated deliberately for the next release. Review before any future release workflow run.
- [x] **CR** The integration branch resolves PR #5's branch-conditional override. `release-version.json` is the single source for `versionName=1.0.84` and `versionCode=1008401`; the generator rejects any code outside the version's 100-code block.

## B. Sign-in lifecycle — device gates

> **OWNER-REPORTED PASS (2026-12-09, not CI):** the owner installed the QA APK and reports Google Sign-In, process-death/recovery, backup/restore, reminders and the 1.0.80 → 1.0.84 upgrade pass on the target phone ([PR #9 comment](https://github.com/SalatTime/subs-tracker/pull/9#issuecomment-7535690419)). No logcat, archive or artifact is attached, so the **DV** items below remain formally open until evidence is attached; do not relabel them as CI-verified.


Use a dedicated QA Google account and synthetic data.

- [ ] **DV** Successful sign-in: exactly one native resolve, one JS resolve, profile saved once.
- [ ] **DV** Chooser cancel: one cancellation settlement, spinner clears, retry works.
- [ ] **DV** Back/close during sign-in: one settlement, no permanent spinner.
- [ ] **DV** No Google account: bounded recoverable error, no profile.
- [ ] **DV** Network loss: bounded failure, no profile, retry after reconnect.
- [ ] **DV** 60-second timeout: JS attempt abandoned, native abandon requested, UI recoverable.
- [ ] **DV** Rotation during sign-in: same attempt, no duplicate settlement, timeout not reset.
- [ ] **DV** Process death with chooser open, then relaunch: new attempt either succeeds or reports a bounded native quarantine/busy state; no stale profile.
- [ ] **DV** Late native success after abandon: no profile is written.
- [ ] **DV** After native abandonment, a retry either starts a new native request or reports a bounded busy/quarantine state; no stale ActivityResult settles the new attempt.
- [ ] **CR/PR6** `abandonSignIn` rejects the original PluginCall exactly once and returns an acceptance payload. PR #6 does reject once and quarantine, but it still resolves with no payload; legacy `startActivityForResult` cannot be cancelled; and a repeated abandon after `restoreLegacyQuarantine` is not accepted. The JavaScript guard prevents a stale profile but cannot confirm native cancellation or unblock a quarantined chooser. PR #6 also needs to be merged forward before review. Device test required.

## C. Backup and data safety — device gates

- [ ] **DV** Import a real 1.0.80 export; subscriptions, budget, and locale restore.
- [ ] **DV** Import a legacy bare-array/`items`/`services` export.
- [ ] **DV** Invalid/oversized/duplicate import is rejected before confirmation and existing data is unchanged.
- [ ] **DV** Confirmation cancel leaves existing data unchanged.
- [ ] **DV** Storage quota/write failure rolls back all keys.
- [ ] **DV** In-place upgrade 1.0.80 → 1.0.84 preserves existing data without a reset or key rename.
- [ ] **DV** No cloud backup/device-transfer restore contains Lopyra subscription data (`allowBackup=false` + exclusions verified on the built artifact).

## C2. Provider management links — device gates

- [ ] **DV** Save a Google Play record; the management action opens Play and Lopyra does not claim it cancels the subscription.
- [ ] **DV** Save an Apple record; the management action opens Apple.
- [ ] **DV** Save a provider-website record with no custom link; only a verified directory route or a manual note is shown.
- [ ] **DV** Enter an invalid or non-HTTPS custom link; a localized notice appears and the record is not saved.
- [ ] **DV** Open and return from an external link without losing the unsaved editor state.
- [ ] **DV** 360 px Arabic RTL and English, light and dark: channel select, management panel and editor rows fit without horizontal scrolling.

## D. Privacy — release gates

- [ ] **CR** Privacy copy states local-only data, manual export, and Google profile/avatar contact in all supported locales.
- [ ] **DV** Avatar loads with no referrer; no analytics/tracker/cloud request appears in a network capture beyond Google profile/avatar.
- [ ] **DV** Exported JSON stays on the device unless the user shares it.
- [ ] **CR** No Firebase, cloud sync, bank linking, analytics, external fonts/CDNs, remote AI APIs, paid dependencies, or billing services in shipped source.

## E. Reminders — device gates

- [ ] **DV** Notification permission granted: reminder scheduled and delivered.
- [ ] **DV** Notification permission denied: no crash, clear state, app usable.
- [ ] **DV** Exact-alarm access granted: precise delivery.
- [ ] **DV** Exact-alarm access denied: inexact fallback still delivers, timing may drift; no crash.
- [ ] **DV** Deny → grant and grant → deny: schedules reconcile without duplicates.
- [ ] **DV** Reboot: reminders restored and delivered once.
- [ ] **DV** Force-stop/restart: reminders recover as documented by the OS behaviour.
- [ ] **DV** Timezone change and DST transition: expected local time or documented drift.
- [ ] **DV** OEM battery manager/doze: no permanent loss without a documented user action.

## F. Google Play — console gates

- [ ] **PV** Highest existing `versionCode` confirmed by the owner; Play remains the authority. The integration candidate uses `versionCode=1008401`, above the observed CI codes.
- [x] **CI** Integration candidate build `b94f232` reported `versionName=1.0.84` and `versionCode=1008401`; `aapt2 dump badging` verified the APK. Historical run 104 reported `10401` under the superseded run-number scheme. [Release run 48191070576](https://github.com/SalatTime/subs-tracker/actions/runs/48191070576) · [historical run 48160965971](https://github.com/SalatTime/subs-tracker/actions/runs/48160965971).
- [ ] **PV** Confirm the uploaded AAB reports `versionName=1.0.84` after Play processing. CI artifact evidence is not Play evidence.
- [x] **CI** Integration release run verified the generated manifest disables Android backup and declares both local-only backup-rule files plus the exact-alarm permission. The same check must remain green for any later rebuild.
- [ ] **PV** AAB signer certificate matches the Play upload key.
- [ ] **PV** Exact-alarm (`SCHEDULE_EXACT_ALARM`) declaration and store justification reviewed against current Play policy; app remains usable if denied.
- [ ] **PV** Data safety form matches local-only storage, manual export, and Google sign-in/profile/avatar contact.
- [ ] **PV** Privacy policy URL and store listing copy match the shipped behaviour.
- [ ] **PV** No external payment links or billing implementation added.
- [ ] **PV** Internal testing track install/upgrade from 1.0.80 succeeds.
- [ ] **PV** Production release is a separate, explicit user action after every gate above.

## G. Visual validation — PR7

- [x] **CR** Spending Snapshot uses documented tokens and does not redesign unrelated components.
- [x] **CR (browser-only)** Headless Chromium at 360 x 800 reviewed PR #7 English light one-item and empty states, Arabic RTL light one-item, and Arabic RTL dark one-item. Snapshot, card and bottom navigation fit without horizontal scrolling. The budget fill is anchored to the right in RTL by `margin-inline-end:auto`.
- [x] **UT** All six locales contain all six spending-snapshot copy keys.
- [x] **CR (browser-only)** PR #8 management editor reviewed at 360 px in English light and Arabic RTL light after adding `#editor .grid{grid-template-columns:1fr}` under 380 px. No horizontal overflow. The service picker still truncates long provider names in its 3-column grid; documented as a pre-existing follow-up.
- [ ] **DV** 360 px Arabic RTL on a physical device: empty and one-item states, light and dark.
- [ ] **DV** 360 px English on a physical device: empty and one-item states, light and dark.
- [ ] **DV** Contrast check for snapshot text/background pairs on the device.
- [ ] **CR** Staged design-token migration proposal approved before any global recolor.
- [x] **CR** A local merge of PR #7 onto current PR #5 was clean, with no deleted files. PR #7 and PR #8 conflict only in the `index.html` style insertion; keep both CSS blocks, then re-run CI.
- [ ] **CR** Review and CI the merged PR #7/#8 tree; the combined `index.html` conflict resolution is not yet committed or CI-verified.

## H. Release decision

- [ ] All P0 automated gates green on the final SHA.
- [ ] All applicable device gates evidenced.
- [ ] All applicable Play gates evidenced.
- [ ] PR #5 reviewed and explicitly approved; PRs #6/#7/#8 integrated or explicitly deferred.
- [ ] Release remains blocked until the user authorizes publication.
