# Lopyra 1.0.84 — completion roadmap

Status: **release blocked on device and Play Console evidence.** This roadmap is derived from the repository's own gates (`docs/1.0.84-release-gates.md`, `docs/release-acceptance-checklist-1.0.84.md`, `docs/engineering-audit-1.0.84-hardening.md`) and from the state verified on `integration/lopyra-1.0.84-candidate`.

Evidence key: **CR** code-reviewed · **UT** unit-tested · **CI** CI-verified on the exact head SHA · **DV** device-verified · **PV** Play-verified.

**Source of truth:** [Issue #11 — Canonical Autonomous Engineering Workflow](https://github.com/SalatTime/subs-tracker/issues/11). Where this document and Issue #11 differ, Issue #11 wins; update this document to match.

## Verified starting point

- Branch: `integration/lopyra-1.0.84-candidate`, base `hardening/1.0.84-release-gates`.
- Draft PR: [#9](https://github.com/SalatTime/subs-tracker/pull/9), open, not merged.
- Baseline head before this cycle: `7da2c7f3550c2c654abbd79f65eb55d48f883f6f`.
- Current head at the start of this cycle: `3338977e7772f598c2cb0c7956a3f1185d1f6b9c` (adds the local delete flow on top of the locale-scope commit `8b37ee0`). Verify with `git rev-parse HEAD`; PR metadata and long PR bodies can lag.
- CI green on `8b37ee0`: Core tests PR [48318270125](https://github.com/SalatTime/subs-tracker/actions/runs/48318270125) and push [48318255057](https://github.com/SalatTime/subs-tracker/actions/runs/48318255057); Android auth-patch PR [48318269964](https://github.com/SalatTime/subs-tracker/actions/runs/48318269964).
- **Owner-reported device PASS (2026-12-09, not CI evidence):** the owner installed the QA APK and reports Google Sign-In, process-death/recovery, backup/restore, reminders and the 1.0.80 → 1.0.84 upgrade all pass on the target phone. See [PR #9 comment](https://github.com/SalatTime/subs-tracker/pull/9#issuecomment-7535690419). This is owner confirmation, not machine-generated evidence; no logcat, archive or artifact is attached.
- Product invariants that must not change: app name `Lopyra`, application ID `com.salattime.lopyra`, Capacitor `7.6.11`, `webDir` `www`, existing signing identity, offline/local-first storage, no analytics/trackers/external fonts/CDNs, no cloud sync, no new OAuth scopes.

## Evidence ledger (GitHub is the source of truth)

| Evidence | Type | Status | Link |
| --- | --- | --- | --- |
| Core tests on `8b37ee0` (PR) | CI | success | [48318270125](https://github.com/SalatTime/subs-tracker/actions/runs/48318270125) |
| Core tests on `8b37ee0` (push) | CI | success | [48318255057](https://github.com/SalatTime/subs-tracker/actions/runs/48318255057) |
| Android native auth patch + debug compile on `8b37ee0` | CI | success | [48318269964](https://github.com/SalatTime/subs-tracker/actions/runs/48318269964) |
| Physical-device matrix (sign-in, process death, backup/restore, reminders, upgrade) | OWNER-REPORTED | PASS (no artifacts attached) | [PR #9 comment](https://github.com/SalatTime/subs-tracker/pull/9#issuecomment-7535690419) |
| Independent AndroidHarness read-only QA | DELEGATED | awaiting report (OpenHands does not run it) | [Issue #13](https://github.com/SalatTime/subs-tracker/issues/13) |
| Highest Play `versionCode` | PV | OPEN — owner must confirm | — |
| Play upload-key certificate match | PV | OPEN — owner must confirm | — |

Rule: never present an OWNER-REPORTED result as CI or device-verified evidence. Keep machine evidence and owner confirmation in separate rows.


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

Also closed this cycle: the missing **delete-subscription** flow. Before this cycle the app could add and edit subscriptions but had no way to remove one, so a tracker could not reflect a cancelled service. Added `deleteSubscription(storage, id)` in `src/storage/subscriptions.mjs` (removes only the matching record, leaves the rest, returns `{removed:false}` for an unknown id without mutating data), a confirmed destructive button in the editor dialog (`index.html` + `.danger` style), the `deleteSubscription`/`deleteConfirm`/`deleteSuccess`/`deleteError` strings in all six locales, reminder re-synchronisation after deletion, and unit tests in `tests/storage.test.mjs` and `tests/i18n.test.mjs`. This is local-only and adds no dependency, network call, or analytics.

### M2 — Native Google Sign-In (OWNER-REPORTED PASS; formal DV artifacts open)

Status: the owner reports sign-in, process-death/recovery and retry pass on the target phone (2026-12-09, not CI). No logcat or artifact is attached, so the P0-A1…A8 evidence row stays open for release sign-off.


The native patch (`patches/capacitor-auth-manager+3.2.2.patch`) adds an exactly-once request registry, `abandonSignIn`, Credential Manager cancellation and lifecycle quarantine. Unit tests are in the patch and verified by `scripts/verify-auth-plugin-patch.mjs`; the JUnit suite needs the Android toolchain.

Acceptance (all **DV**, dedicated QA device/emulator, synthetic account): P0-A1…A8 in `docs/1.0.84-release-gates.md` §1 — success, chooser cancel, no account, network loss, Back/close, rotation, 60-second timeout, exactly-once settlement, privacy of diagnostics, process death with chooser open then retry.

### M3 — Backup, device transfer and in-place upgrade (OWNER-REPORTED PASS; formal DV artifacts open)

Status: the owner reports backup/restore and the 1.0.80 → 1.0.84 upgrade pass on the target phone (2026-12-09, not CI). Archive/D2D inspection and storage-key diffs are not attached, so this row stays open.


Acceptance (**DV**): real 1.0.80 export import; legacy wrapper import; invalid/oversized/duplicate rejection leaves data unchanged; storage-quota rollback; in-place `1.0.80 → 1.0.84` upgrade preserves every subscription field, budget, locale, reminder settings and storage keys; no Lopyra data appears in cloud/device-transfer backups (`allowBackup=false` + exclusion XML verified on the built artifact).

### M4 — Reminders (OWNER-REPORTED PASS; formal DV artifacts open)

Status: the owner reports reminder delivery passes on the target phone (2026-12-09, not CI). Reboot/force-stop/DST/OEM-battery variants are not individually evidenced.


Acceptance (**DV**): permission granted delivery; permission denied is graceful; exact-alarm granted/denied (inexact fallback still delivers); deny→grant and grant→deny reconcile without duplicates; reboot restores once; force-stop restart; timezone/DST; OEM battery managers.

### M5 — RTL, accessibility and visual QA (open, device-gated)

Acceptance (**DV**): 360 px Arabic RTL and English, light and dark, empty and one-item states, no horizontal scrolling; visible focus; touch targets; progressbar semantics; contrast.

Automated code-side portion added: `scripts/a11y-audit.mjs` plus `tests/accessibility.test.mjs` statically assert six-locale scope, Arabic-only RTL, reduced motion, visible focus, 360 px narrow-viewport media, labelled form controls, progressbar semantics and runtime names, opener-safe new-tab links, and no external asset/font/CDN/tracker requests, and they compute WCAG contrast from the theme tokens. This runs headlessly in `npm test`. See `docs/accessibility-contract-1.0.84.md`. Tracked (not hard-failing) findings: the editor `<dialog id="editor">` lacks `aria-labelledby`, and two light-mode soft-background pairs sit at 4.47:1. `index.html`/`src/app.mjs` were left untouched to avoid conflicting with the Orbit Finance branch (PR #10/#12), so those findings are deferred to that redesign. The device/visual acceptance above stays **NOT TESTED** and owner-gated.

### M6 — Google Play console gates (open, owner-gated)

Acceptance (**PV**, owner): highest existing `versionCode` confirmed; uploaded AAB reports `versionName=1.0.84`; AAB signer matches the Play upload key; exact-alarm declaration/justification; data-safety form and privacy policy match shipped behaviour; internal-testing track install/upgrade from 1.0.80; no external payment links.

### M7 — Release decision (open, owner-authorized)

Acceptance: every applicable gate above has openable evidence; PR #9 reviewed and explicitly approved; the owner authorizes publication. No merge to `main`, no Play upload and no customer release artifact until then.

## Connected-tools inventory and Lopyra policy

Connectors are used for evidence, review and design reference only. **No connector adds an SDK, secret, credential, subscription, analytics, external backend or media-generation dependency to the shipped app.** Lopyra stays offline/local-first with no remote font/CDN/image requests.

| Connector | Verified state (owner-supplied) | Lopyra use | Decision |
| --- | --- | --- | --- |
| GitHub | Repo read, PR #9, issues, exact-SHA Actions, review threads, artifacts | Evidence ledger and CI | ALLOWED: read, comment on PR #9, update Draft PR; **no merge to `main`** |
| OpenHands | This agent | Implementation on the candidate branch | ALLOWED: **sole writer**; no overlapping edit agents on this branch |
| AndroidHarness / Kilo | User-operated local worker; not a connector here | Separate clone/branch implementation of a disjoint component, or read-only QA | ALLOWED per Issue #11: isolated clone/branch with **disjoint file ownership**; never share the worktree or write the candidate branch/files concurrently; return a report or isolated patch/branch for review |
| Figma | Identity connected; team seat **View**; `code_layers_enabled` true (not proof of write) | Read-only design reference if a file is accessible | NO writes, NO new files, **NO paid Figma AI image generation** |
| Canva | No Lopyra design and no Brand Kit found | None now | NO-GO: do not invent assets or call metered generation/export |
| Higgsfield | Free plan, 10 credits, trial pending; narrow unrelated free generators | None needed for a subscription tracker | NO-GO: do not start trial or spend credits |
| MagicPath | Component/canvas tools exist; quota lookup itself consumes an API call | None | NO-GO until free quota/cost is verified |
| Product Design toolkit | Research/audit/design-QA guidance | UI/accessibility review of current screens | GUIDANCE ONLY; no redesign without evidence and permission |
| Cloudflare | Identity only; no Lopyra app/resource | None | NO-GO: no Workers/CDN/R2/Turnstile; preserve no-CDN |
| Appwrite | Only an **AI Council Staging** project | None | DO NOT TOUCH (wrong project; out of Lopyra scope) |
| Replit | No Lopyra app found | None | NO-GO: GitHub/Capacitor app is the source of truth |
| Vercel | Hobby identity; trial available | None | NO-GO: do not start trial, deploy or create a project |
| Render | No workspace selected | None | NO-GO: do not select a workspace or create services |
| Neon | No Lopyra database requirement/project verified | None | NO-GO: local-first model stays authoritative |
| PostHog | Analytics | None | FORBIDDEN: conflicts with the no-analytics/no-tracking policy |
| Gmail, Automations, API Status Check, Plugin Management | Support/admin tools | None | NOT RUNTIME: do not email, schedule, change permissions or install plugins |

## Parallel work lanes

Aligned to [Issue #11](https://github.com/SalatTime/subs-tracker/issues/11). Parallelize independent read-only audits and independent CI; parallel code changes only in separate clones/branches with disjoint file ownership. One writer per branch.

1. **Implementation — OpenHands (this agent):** active writer on `integration/lopyra-1.0.84-candidate` until it reports a checkpoint. Safe bounded fixes, tests, docs, commits, Draft PR #9. No merge, deploy, publish or Play upload.
2. **Independent implementation/QA — AndroidHarness/Kilo (user-run):** separate clone and branch. The current assignment is the READ-ONLY audit in [Issue #13](https://github.com/SalatTime/subs-tracker/issues/13) (pin it to one exact SHA). Issue #11 also permits it to implement an explicitly disjoint component on its own isolated branch, but only as a follow-up after the read-only report is reviewed. Never edit the same files or branch concurrently. Return a report/isolated patch/branch for review before integration.
3. **Automated CI — GitHub Actions:** independent Core tests (PR + push), Python/security/workflow guards and Android auth-patch debug build run in parallel against the exact SHA. Store run URLs and artifact IDs in PR #9 / Issue #11.
4. **UI/design audit — Figma/Product Design:** inspect actual screens for hierarchy, responsiveness, Arabic RTL, accessibility and consistency. No redesign by assumption; no Figma writes without verified edit access.
5. **Brand/media assets — Canva/Higgsfield/ImageGen:** only when a concrete app asset is needed, a $0 generation/export path is verified, and the source/license is recorded. Bundle optimized assets locally in `www/assets`; never hotlink generated/hosted media, remote fonts, CDNs or third-party image endpoints. If no no-cost entitlement is verified, skip generation.
6. **Offline/privacy audit:** independently inspect outbound requests, SDKs, trackers, analytics, persistent identifiers and runtime dependence on remote infrastructure. Any network dependence is a blocker to document and remove unless it is an already-authorized user-triggered function.
7. **Backend/hosting integrations:** Cloudflare, Appwrite, Neon, Vercel and Render stay out of the runtime architecture unless a documented product requirement changes and the owner explicitly approves the privacy, online-dependence and cost implications.

Coordination rules: one writer per branch; no shared worktree or simultaneous edits to the same files; GitHub is the shared evidence ledger; every report states SHA, paths, exact commands, output and unresolved risks; owner-reported results and machine evidence are logged in separate rows.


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
