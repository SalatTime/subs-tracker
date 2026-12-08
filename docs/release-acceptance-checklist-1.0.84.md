# Lopyra 1.0.84 — release acceptance checklist

Status: **BLOCKED**. Check an item only with the stated evidence. CI success is not device QA. No item is DEVICE-VERIFIED or PLAY-VERIFIED yet.

Evidence key: **CR** code-reviewed · **UT** unit-tested · **CI** CI-verified on the exact head SHA · **DV** device-verified · **PV** Play-verified.

## A. Automated gates

- [x] **CR** Application ID remains `com.salattime.lopyra`; no signing identity or secret changed. The release workflow uses the existing `LOPYRA_SIGNING_JSON` secret without printing it.
- [x] **CR** No merge to `main`, no release publication, no Play upload, no deployment. The signed APK/AAB are workflow artifacts only.
- [x] **UT** Node suite passes: `npm test` (125 tests at audit time).
- [x] **UT** Python suite passes: `python3 -m unittest discover -s tests -p 'test_*.py'` (33 tests at audit time).
- [x] **UT** Backup parser accepts every supported wrapper and rejects malformed, invalid, oversized, duplicate, and invalid-budget documents without mutating storage.
- [x] **UT** Exported v1 backup round-trips subscriptions, budget, and locale.
- [x] **UT** Sign-in session commits once, drops late results, blocks a second concurrent attempt, and requests native abandonment only when the method exists.
- [x] **UT** Reminders schedule through the inexact fallback when exact-alarm access is denied.
- [x] **UT** Generated-manifest verifier rejects `allowBackup=true`, missing/reduced backup rules, and missing exact-alarm permission.
- [x] **UT** Workflow guards require `npm ci`, the patch verifier, APK+AAB builds, `jarsigner`/`keytool` AAB verification, and no Play upload.
- [x] **CI** Core Tests green on final head `c1b9f06`: PR [48160017991](https://github.com/SalatTime/subs-tracker/actions/runs/48160017991), push [48160008778](https://github.com/SalatTime/subs-tracker/actions/runs/48160008778).
- [x] **CI** Android debug compilation green via the auth-patch workflow on final head `c1b9f06`: PR [48160018104](https://github.com/SalatTime/subs-tracker/actions/runs/48160018104), push [48160008750](https://github.com/SalatTime/subs-tracker/actions/runs/48160008750).
- [x] **CI** Android release workflow produced signed APK and AAB artifacts and both signature checks passed: [run 48160965971](https://github.com/SalatTime/subs-tracker/actions/runs/48160965971).
- [x] **CI** AAB signer SHA-1 equals APK signer SHA-1: `ED8FB6942918DD455A77239E299CE386F75A92F3` in run 48160965971.
- [x] **CI** No CI job uploaded to Google Play; only GitHub Actions artifacts were produced.

## B. Sign-in lifecycle — device gates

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

## C. Backup and data safety — device gates

- [ ] **DV** Import a real 1.0.80 export; subscriptions, budget, and locale restore.
- [ ] **DV** Import a legacy bare-array/`items`/`services` export.
- [ ] **DV** Invalid/oversized/duplicate import is rejected before confirmation and existing data is unchanged.
- [ ] **DV** Confirmation cancel leaves existing data unchanged.
- [ ] **DV** Storage quota/write failure rolls back all keys.
- [ ] **DV** In-place upgrade 1.0.80 → 1.0.84 preserves existing data without a reset or key rename.
- [ ] **DV** No cloud backup/device-transfer restore contains Lopyra subscription data (`allowBackup=false` + exclusions verified on the built artifact).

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

- [ ] **PV** Highest existing `versionCode` confirmed; the new AAB `versionCode` is strictly greater.
- [ ] **PV** AAB signer certificate matches the Play upload key.
- [ ] **PV** Exact-alarm (`SCHEDULE_EXACT_ALARM`) declaration and store justification reviewed against current Play policy; app remains usable if denied.
- [ ] **PV** Data safety form matches local-only storage, manual export, and Google sign-in/profile/avatar contact.
- [ ] **PV** Privacy policy URL and store listing copy match the shipped behaviour.
- [ ] **PV** No external payment links or billing implementation added.
- [ ] **PV** Internal testing track install/upgrade from 1.0.80 succeeds.
- [ ] **PV** Production release is a separate, explicit user action after every gate above.

## G. Visual validation — PR7

- [ ] **CR** Spending Snapshot uses documented tokens and does not redesign unrelated components.
- [ ] **DV** 360 px Arabic RTL: empty and one-item states, light and dark.
- [ ] **DV** 360 px English: empty and one-item states, light and dark.
- [ ] **DV** Contrast check for snapshot text/background pairs.
- [ ] **CR** Staged design-token migration proposal approved before any global recolor.

## H. Release decision

- [ ] All P0 automated gates green on the final SHA.
- [ ] All applicable device gates evidenced.
- [ ] All applicable Play gates evidenced.
- [ ] PR #5 reviewed and explicitly approved; PRs #6/#7 integrated or explicitly deferred.
- [ ] Release remains blocked until the user authorizes publication.
