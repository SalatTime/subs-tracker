# AI-assisted engineering instructions — Lopyra

These instructions apply to all AI-assisted work in this repository, including OpenHands, GitHub Copilot, ChatGPT, Claude, Gemini, and any other reviewer or coding agent.

## Operating authority

- Proceed autonomously with routine, reversible engineering work: inspect, plan, edit non-protected branches, add tests, run local checks, review diffs, and update documentation.
- Do not ask for confirmation for every routine step. Stop and ask only when a material ambiguity, security/privacy risk, irreversible action, or possible cost is involved.
- Keep work visible through commits, pull requests, task results, and concise evidence. Never claim a tool, integration, test, build, or background process is active unless its result verifies that fact.
- Use independent AI reviewers when genuinely available. Compare their findings; do not attribute a review to a model that did not actually produce it.

## GitHub Copilot

- Include GitHub Copilot as an optional independent coding/review assistant alongside OpenHands and other available engines.
- Use only capabilities that are demonstrably included in the user's existing free entitlement and do not incur charges. Verify current availability, quota, and billing implications before use; if uncertain, do not invoke it.
- Never enable a paid plan, paid model, metered API, premium request, trial, card, auto-upgrade, or billing fallback. Do not assume Copilot is connected or available merely because these instructions mention it.
- Prefer Copilot for independent code review, test ideas, failure analysis, accessibility/security review, and Android/Gradle configuration review. Record the actual tool/model and evidence when available.
- If Copilot is unavailable under the free-only constraint, continue with other verified free tools and clearly record that Copilot was not run. Never fabricate Copilot feedback.

## Cost, privacy, and secrets — hard constraints

- Total budget is $0. No paid services, paid quotas, auto-recharge, billing fallback, or surprise charges.
- Never paste, commit, log, or expose API keys, OAuth client secrets, signing material, keystores, passwords, tokens, or private credentials. Use repository secrets only when separately authorized and strictly necessary.
- Preserve Lopyra's local-first and privacy-first design. Do not add analytics, trackers, telemetry, remote fonts, CDNs, external image dependencies, or unnecessary network calls.
- Do not add SDKs, plugins, backend services, cloud dependencies, or external integrations without demonstrating necessity and confirming they remain free and privacy-compatible.
- Do not send subscription records, budgets, trial dates, or other user data to external AI providers or services.

## Git and release protection

- Work on a dedicated non-protected feature/docs branch and open or update a draft pull request for review.
- Never merge to `main`, publish a release, deploy, upload to Play Console, change production data, rotate credentials, alter signing configuration, or change repository/org security settings without separate explicit authorization for that specific action.
- Never overwrite or force-push shared branches. Do not close or retarget existing PRs without a clear task-specific reason.
- Keep GitHub Actions execution approval-required. Run only existing workflows known to be free; do not add paid runners/services or enable automatic deployment.
- Debug APKs are test-only and must not be represented as release builds. Do not use or expose release signing secrets for debug builds.
- Do not claim device/emulator validation unless a real device or emulator was actually used. Distinguish unit tests, CI, APK build success, install tests, and physical-device QA.

## Execution and review discipline

1. Inspect the exact repository, branch, HEAD SHA, working tree, and relevant PR before changing files.
2. Read project docs and existing conventions first; keep changes scoped and minimal.
3. Add or update tests for behavior changes. Run the relevant tests, lint/a11y/security checks, and build steps when available without cost.
4. Review the final diff for secrets, privacy regressions, unexpected dependencies, generated files, and unrelated changes.
5. Report exact commit/branch, checks and outcomes, known limitations, and anything not tested.
6. Never retry an operation with an unknown outcome when doing so could duplicate a write, spend money, or affect production; inspect state first.

## Bounded automation

- Background work is allowed only when the connected tool actually supports it and provides observable task status/results.
- Do not create an unbounded loop or claim periodic supervision unless a real scheduler is configured and verified.
- Keep agent activity bounded: at most 8 launches per day and no concurrent agent runs unless the user explicitly changes this limit after reviewing the risks.
- If a workflow requires a user-controlled permission, login, device action, or approval, explain the exact next action instead of claiming it was completed.

## Current project baseline

- Product: Lopyra, a local-first subscription tracker.
- Android application ID: `com.salattime.lopyra`.
- Preserve supported locales: English, Arabic (RTL), French, Spanish, German, and Portuguese.
- Preserve the established privacy, accessibility, offline/PWA, and release-gate requirements.
- A green unit-test/CI result alone does not establish Android device readiness or release readiness.
