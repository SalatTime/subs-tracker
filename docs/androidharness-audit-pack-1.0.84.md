# AndroidHarness independent audit pack — Lopyra 1.0.84 candidate

This is a self-contained assignment for a local AndroidHarness/Kilo worker. It is produced by the OpenHands implementation agent for the user to run locally. **It has not been run by AndroidHarness yet; no AndroidHarness result is claimed.** The governing mandate is [Issue #11](https://github.com/SalatTime/subs-tracker/issues/11).

## 0. Hard boundaries (read first)

OpenHands is the active writer on `integration/lopyra-1.0.84-candidate`. **For the dedicated QA work item [Issue #13](https://github.com/SalatTime/subs-tracker/issues/13) this run is READ-ONLY**: use a separate clone/worktree, do not edit, commit or push to this repository, and return a report. Broader Issue #11 permits AndroidHarness to implement an explicitly disjoint component in its own isolated clone and feature branch, but only as a separate follow-up after this read-only report is reviewed. Never share the worktree or write the candidate branch or the same files concurrently. Integration happens only after tests and diff review.

Do **not**:

- edit, create, delete or reformat any file in **this shared workspace or on the candidate branch**, or change **this** repository's git state (`commit`, `push`, `merge`, `rebase`, `reset`, `checkout -b`). Issue #13 is read-only: do not commit or push anywhere in this repository;
- touch secrets, keystores, signing files, `.env`, tokens, Play Console or Google Cloud;
- install paid tooling, spend money, or trigger billing;
- upload, publish, deploy, sign a customer release, or install over the owner's primary device;
- run destructive device commands on any device holding data that must be preserved (`pm clear`, `bmgr wipe`, uninstall, factory reset, `bmgr restore` over real data);
- edit the same branch concurrently. If you find a fix, return it as a **report or an isolated patch/branch** for review; do not apply it here.

Allowed: read files, run the local read-only test/build commands below, and produce a report. If a command would modify the tree (e.g. `npm ci`, `npx cap sync`, Gradle build), state that it writes only to ignored build output (`node_modules/`, `www/`, `android/`) and get the owner's explicit OK before running it.

## 1. Exact target

- Repository: `SalatTime/subs-tracker`
- Branch: `integration/lopyra-1.0.84-candidate`
- Commit to audit: pin to one exact SHA with `git rev-parse HEAD` at audit start. At handoff the latest code commit adds a local, offline subscription **delete** flow (`deleteSubscription` in `src/storage/subscriptions.mjs`, a confirmed destructive button in the editor, six-locale strings, and unit tests) on top of the locale-scope commit `8b37ee0a59fe9dd9eabb786ddd19415a502ec85e` (descendant of baseline `7da2c7f3550c2c654abbd79f65eb55d48f883f6f`). Verify the actual head with `git rev-parse HEAD`; never trust PR metadata or long PR bodies.
- Draft PR: [#9](https://github.com/SalatTime/subs-tracker/pull/9) (do not merge).
- Dedicated QA work item: [Issue #13](https://github.com/SalatTime/subs-tracker/issues/13) (READ-ONLY; post the report there or return it to the owner).

**Device status you must not mistake for your own result:** the owner reports the physical-device matrix (Google Sign-In, process-death/recovery, backup/restore, reminders, 1.0.80 → 1.0.84 upgrade) **passes** on the target phone as of 2026-12-09 ([PR #9 comment](https://github.com/SalatTime/subs-tracker/pull/9#issuecomment-7535690419)). That is OWNER-REPORTED, not CI and not your audit. Do not use the owner's primary phone. If you have a dedicated QA device/emulator, §4 asks you to independently re-check; otherwise report those items as "owner-reported, not independently re-verified".


Confirm first:

```bash
git rev-parse --abbrev-ref HEAD
git rev-parse HEAD
git status --short --branch
git log --oneline -5
```

Record the exact SHA in every result. Do not audit a dirty tree.

## 2. Read-only audit scope (no device)

Run and record exact output:

```bash
# Node tests (2 cases need node_modules; without it they fail only on @capacitor/* imports)
npm test

# Python tests (stdlib only)
python3 -m unittest discover -s tests -p 'test_*.py'

# Syntax of every application module
for f in $(find src -name '*.mjs'); do node --check "$f"; done

# Locale scope: exactly en, ar, fr, es, de, pt; no Turkish; full key parity
node -e "import('./src/i18n/messages.mjs').then(m=>{console.log(m.SUPPORTED_LOCALES);for(const l of m.SUPPORTED_LOCALES){const miss=m.MESSAGE_KEYS.filter(k=>!m.hasTranslation(k,l));console.log(l,miss.length?'MISSING '+miss:'ok')};console.log('tr ->',m.resolveLocale('tr'))})"

# Privacy: no network primitives in shipped source (service worker excluded)
grep -rnE "\b(fetch|XMLHttpRequest|sendBeacon|WebSocket)\b" src --include=*.mjs || echo "no primitives"

# No analytics/tracker/CDN/font references
grep -rniE "firebase|supabase|google-analytics|gtag|mixpanel|segment|amplitude|cdn\.|fonts\.googleapis|@import url\(" src index.html manifest.webmanifest sw.js || echo "none"

# Product invariants
cat capacitor.config.json release-version.json
grep -n "appId\|appName\|webDir" capacitor.config.json

# Backup policy source rules
grep -n "allowBackup\|fullBackupContent\|dataExtractionRules\|SCHEDULE_EXACT_ALARM" scripts/patch-android-manifest.py

# Delete flow is local-only and persists correctly (no network, no reminder leaks)
node -e "import('./src/storage/subscriptions.mjs').then(m=>{const s={v:null,getItem(){return this.v},setItem(k,x){this.v=x}};m.saveSubscriptions(s,[{id:'a',name:'A',price:5,currency:'USD',cycle:'month',date:'2027-01-01'}]);const r=m.deleteSubscription(s,'a');console.log('removed',r.removed,'remaining',r.subscriptions.length)})"
grep -n "deleteSubscription" src/app.mjs src/storage/subscriptions.mjs index.html
```

Then, **only with owner OK because it writes ignored build output**:

```bash
npm ci            # installs from committed lockfile; runs patch-package postinstall
node scripts/verify-auth-plugin-patch.mjs
node scripts/build-web.mjs
node scripts/make-icons.mjs
npm test          # now the two @capacitor/* tests run too
```

Report the full pass/fail counts, the patch verifier line (it prints patch blob SHA-1 and Java SHA-256), and any deviation.

## 3. Questions to answer in the report

1. Does `git rev-parse HEAD` match the SHA the owner expects, and is the tree clean?
2. Do `npm test` and the Python suite pass on this SHA? If the two `@capacitor/*` tests were skipped, say so and re-run after `npm ci`.
3. Is the user-facing locale set exactly six (`en, ar, fr, es, de, pt`), with no Turkish option in `index.html`, no `tr` message block, and English fallback for a stored/imported `tr`?
4. Does any shipped source reference analytics, trackers, external fonts, CDNs, or network primitives (`fetch`/`XHR`/`sendBeacon`/`WebSocket`) outside the service worker? Quote exact matches.
5. Does the manifest patcher still enforce `allowBackup=false`, both backup-rule files, and `SCHEDULE_EXACT_ALARM`?
6. Does `release-version.json` still say `1.0.84` / `1008401`, and does the generator reject codes outside the 100-code block?
7. Any test that is flaky, skipped without reason, or asserting stale "seven locale" assumptions?
8. Diff review: does the locale-scope change touch only locale declarations, the selector, docs and tests, and leave storage keys, subscription schema and data untouched?
9. Does deleting a subscription remove only that record, keep the rest, re-sync device reminders, and avoid any network call? Confirm `deleteSubscription` returns `{removed:false}` for an unknown id without mutating stored data.

## 4. Real-device QA questions (only if the owner provides a dedicated QA device/emulator)

These are **DV** gates. Never use the owner's primary phone.

- Google Sign-In: success, chooser cancel, no-account, network loss, Back/close, rotation, 60-second timeout, exactly-once settlement, process death with chooser open then retry. Capture Logcat for `LopyraAuthNative` and the WebView `chromium` tag, redacting account/device identifiers.
- Backup: import a real 1.0.80 export; import legacy wrappers; confirm invalid/oversized/duplicate import is rejected before confirmation and data is unchanged; confirm storage-quota rollback; confirm in-place `1.0.80 → 1.0.84` preserves all fields, budget, locale, reminder settings and storage keys.
- Backup exclusion: on Android 11 and Android 12+, confirm no Lopyra subscription/budget/locale/reminder/WebView data appears in cloud or device-transfer backup, or mark the archive **not proven** if it cannot be inspected.
- Reminders: granted/denied permission; exact-alarm granted/denied (inexact fallback delivers); deny↔grant reconciliation without duplicates; reboot; force-stop restart; timezone/DST; OEM battery manager.
- Visual: 360 px Arabic RTL and English, light and dark, empty and one-item; no horizontal scrolling; visible focus; touch targets.

Record for each: device model, Android version/API, build fingerprint, app `versionCode`/`versionName`, APK SHA-256 and signer SHA-1, start/end time, result, and redacted logs.

## 5. Evidence handoff format

Return a single report (or a read-only patch/branch for any proposed fix) containing:

- audited SHA and branch, tree-clean confirmation;
- exact commands run and their pass/fail counts;
- answers to §3 (and §4 if device testing was done), each labelled **CR/UT/CI/DV**;
- any proposed change as an isolated patch with rationale, not applied to the shared tree;
- an explicit list of what was **not** verified.

Do not claim a gate is closed without openable evidence. Do not merge, publish or upload anything.
