# Lopyra 1.0.84 — completion roadmap

Status: **release blocked on device and Play Console evidence.** This roadmap is derived from the repository's own gates (`docs/1.0.84-release-gates.md`, `docs/release-acceptance-checklist-1.0.84.md`, `docs/engineering-audit-1.0.84-hardening.md`) and from the state verified on `integration/lopyra-1.0.84-candidate`.

Evidence key: **CR** code-reviewed · **UT** unit-tested · **CI** CI-verified on the exact head SHA · **DV** device-verified · **PV** Play-verified.

## Verified starting point

- Branch: `integration/lopyra-1.0.84-candidate`, base `hardening/1.0.84-release-gates`.
- Draft PR: [#9](https://github.com/SalatTime/subs-tracker/pull/9), open, not merged.
- Baseline head before this cycle: `7da2c7f3550c2c654abbd79f65eb55d48f883f6f`. CI green on that SHA: Core tests PR [48302223758](https://github.com/SalatTime/subs-tracker/actions/runs/48302223758) and push [48302209386](https://github.com/SalatTime/subs-tracker/actions/runs/48302209386), Android auth-patch PR [48302223680](https://github.com/SalatTime/subs-tracker/actions/runs/48302223680).
- Product invariants that must not change: app name `Lopyra`, application ID `com.salattime.lopyra`, Capacitor `7.6.11`, `webDir` `www`, existing signing identity, offline/local-first storage, no analytics/trackers/external fonts/CDNs, no cloud sync, no new OAuth scopes.

## Milestones

### M0 — Repository and CI integrity (closed, automated)

Acceptance: every workflow uses `npm ci`; the native auth patch verifies; `npm test`, the Python suite and the blocking high/critical `npm audit` pass on the head.

Evidence: CI on `7da2c7f` (above). Any new head must repeat this.

### M1 — Automated product hardening (largely closed; this cycle closes locale scope)

Acceptance tests:
- `npm test` — calendar/date, billing/finance, storage import/export, backup validation/rollback, reminders, sign-in session, i18n, privacy, provider links.
- `python3 -m unittest discover -s tests -p 'test_*.py'` — release versioning, workflow guards, manifest/MainActivity checks, OAuth setup.
- `node --check` on every `src/**/*.mjs`.
- Privacy scan rejects `fetch`/`XHR`/`sendBeacon`/`WebSocket` in shipped source.
- Locale scope is exactly `en, ar, fr, es, de, pt` with full key parity.

Closed this cycle: Turkish (`tr`) removed from user-facing scope (issue #11 + task requirement); tests assert the six-locale set and English fallback for a stored/imported `tr`. See `docs/engineering-audit-1.0.84-hardening.md` §15.

### M2 — Native Google Sign-In (open, device-gated)

The native patch (`patches/capacitor-auth-manager+3.2.2.patch`) adds an exactly-once request registry, `abandonSignIn`, Credential Manager cancellation and lifecycle quarantine. Unit tests are in the patch and verified by `scripts/verify-auth-plugin-patch.mjs`; the JUnit suite needs the Android toolchain.

Acceptance (all **DV**, dedicated QA device/emulator, synthetic account): P0-A1…A8 in `docs/1.0.84-release-gates.md` §1 — success, chooser cancel, no account, network loss, Back/close, rotation, 60-second timeout, exactly-once settlement, privacy of diagnostics, process death with chooser open then retry.

### M3 — Backup, device transfer and in-place upgrade (open, device-gated)

Acceptance (**DV**): real 1.0.80 export import; legacy wrapper import; invalid/oversized/duplicate rejection leaves data unchanged; storage-quota rollback; in-place `1.0.80 → 1.0.84` upgrade preserves every subscription field, budget, locale, reminder settings and storage keys; no Lopyra data appears in cloud/device-transfer backups (`allowBackup=false` + exclusion XML verified on the built artifact).

### M4 — Reminders (open, device-gated)

Acceptance (**DV**): permission granted delivery; permission denied is graceful; exact-alarm granted/denied (inexact fallback still delivers); deny→grant and grant→deny reconcile without duplicates; reboot restores once; force-stop restart; timezone/DST; OEM battery managers.

### M5 — RTL, accessibility and visual QA (open, device-gated)

Acceptance (**DV**): 360 px Arabic RTL and English, light and dark, empty and one-item states, no horizontal scrolling; visible focus; touch targets; progressbar semantics; contrast.

### M6 — Google Play console gates (open, owner-gated)

Acceptance (**PV**, owner): highest existing `versionCode` confirmed; uploaded AAB reports `versionName=1.0.84`; AAB signer matches the Play upload key; exact-alarm declaration/justification; data-safety form and privacy policy match shipped behaviour; internal-testing track install/upgrade from 1.0.80; no external payment links.

### M7 — Release decision (open, owner-authorized)

Acceptance: every applicable gate above has openable evidence; PR #9 reviewed and explicitly approved; the owner authorizes publication. No merge to `main`, no Play upload and no customer release artifact until then.

## Out of scope for 1.0.84

No Billing SDK/paywall, no new features, no new dependency, no cloud sync, no analytics, no provider-link expansion. The 1.1 planner features in `docs/product-strategy-roadmap.md` are separate.

## Verification commands (no paid services)

```bash
git rev-parse HEAD && git status --short --branch
npm test
python3 -m unittest discover -s tests -p 'test_*.py'
for f in $(find src -name '*.mjs'); do node --check "$f"; done
```

`npm ci` is only needed for the two tests that import `@capacitor/*`; CI runs the full set on the head. Device and Play gates cannot be closed from CI.
