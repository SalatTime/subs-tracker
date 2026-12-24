# AI tool orchestration for Lopyra

This file defines how AI tools cooperate on the Lopyra codebase. It is the execution
protocol for the current workstream: integrating PR #24 (customer simplification) and
PR #25 (Google-auth diagnosis/fix) into `integration/lopyra-ui-auth`.

## Roles

- **ChatGPT — coordinator.** Owns planning, task decomposition, and the input/output
  contract below. Does not write overlapping application code or tests. Reviews evidence
  and decides when a branch is ready for a Draft PR.
- **OpenHands — sole implementer.** The only writer of overlapping application code and
  tests (`src/app.mjs`, `src/i18n/messages.mjs`, and their test files). Resolves merge
  overlap deliberately, preserving both feature sets. Runs the full verification suite and
  produces evidence.
- **GitHub — source of truth and handoff.** Branches, PRs, reviews, CI, and evidence are
  the canonical record. Handoff between tools happens through commits, PR descriptions,
  and CI results, never through out-of-band edits.
- **Copilot — independent review only.** Used only when a real, free, safe,
  branch-targeted agent invocation exists. Never claimed or simulated. If no such
  invocation is available, review is performed by a human maintainer or omitted.
- **Hugging Face — prototype and reference assets only.** May host non-shipped prototypes
  or reference material. No paid jobs, no remote runtime app assets, no runtime HF API
  calls from the shipped app, and no secrets. The shipped PWA stays offline-first with no
  CDNs, remote fonts, analytics, or trackers.
- **Android Harness — device QA only.** Used for adb/device checks only when the tool/CLI
  and an authorized physical device are present. It is not a substitute for a real
  on-device Google sign-in test.

## Task input/output contract

Inputs each task must state:

- Target branch and base SHA.
- Source branches and exact heads.
- Files owned by the task (no overlap with other in-flight tasks).
- Required behaviors to preserve.
- Acceptance checks and the exact commands that define "pass."

Outputs each task must return:

- Final head SHA.
- Changed-file summary.
- Exact command outputs and counts (not inferred PASS).
- Evidence paths (screenshots, reports).
- Environment availability (toolchain, devices, emulators).
- Blockers stated explicitly.

## Branch and ownership rules

- Work on isolated branches; never commit directly to `main`.
- One owner per file. `src/app.mjs` and `src/i18n/messages.mjs` are owned by OpenHands
  while a merge is in flight; other tools must coordinate through a PR instead of editing
  the same files in parallel.
- Integration branches target the integration base, not `main`.
- No tool merges a PR, deploys, or changes release signing, OAuth secrets/IDs, or
  production data.

## Evidence gates

A change is ready for a Draft PR only after all gates pass on the combined tree:

- `npm test`
- Python `unittest` suite (`python3 -m unittest discover -s tests -p 'test_*.py'`)
- `npm run build:web`
- `node scripts/a11y-audit.mjs`
- `npm audit --package-lock-only --audit-level=high`
- `node scripts/verify-auth-plugin-patch.mjs`
- `node scripts/visual-qa.mjs` with fresh screenshots at 360x800 and 390x844, English and
  Arabic RTL, light and dark, covering Home (with and without subscriptions),
  Subscriptions, Calendar agenda and Month view, Add/Edit with the keyboard viewport,
  Settings, and Activity.
- Screenshots are inspected visually, not only asserted.

## Known blockers in this workstream

- **Android OAuth registration.** Android sign-in requires the app package
  `com.salattime.lopyra` plus the exact APK signing-certificate SHA-1 to be registered as
  an Android OAuth client in the Google Cloud project. Debug signing is ephemeral, so its
  SHA-1 rotates per environment. The Google Cloud Console registration state is not
  verified here (Console access unavailable), so registration is treated as the most
  likely blocker pending verification and an on-device test.
- **No Android toolchain or device.** No `java`, `gradle`, Android SDK, `android/` project,
  `adb`, `android-harness`, or `/dev/kvm` is available, so no Debug APK, signature, SHA-1,
  or physical-device sign-in can be produced. Physical Google Android sign-in remains
  NOT VERIFIED until a stable test/release signer is registered and a real device test
  succeeds.
