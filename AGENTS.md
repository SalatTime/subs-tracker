# Repository instructions for coding agents

## First: establish the real state
1. Read `README.md`, `docs/ENGINEERING_MAP.md`, `package.json`, the relevant source files, and the tests before editing.
2. State the exact branch and commit SHA you inspected. Never infer that an open/closed PR's contents are in `main`.
3. Treat `main` as the release source of truth. The selected Red Orbit implementation is in PR #37 / branch `ui-one-page`; it is not merged into `main`.
4. Use one task, one branch, and one PR. Create branches from `main` unless the task explicitly belongs on an existing approved work branch. Do not create stacked PR chains.

## Product constraints
- Keep the app local-first and offline-capable. Do not add cloud sync, a Lopyra backend, analytics, trackers, remote fonts, CDNs, or network-dependent runtime UI.
- Preserve the existing subscription storage format and keys, import/export compatibility, billing calculations, reminder behavior, Google identity boundaries, and all seven locales: `en`, `ar`, `fr`, `es`, `de`, `pt`, `tr`.
- Preserve Arabic RTL and test both LTR and RTL. Never merge currencies or invent exchange rates.
- Keep UI changes focused. The current implementation is vanilla HTML/CSS/ES modules + Capacitor; do not add a new framework or dependency without showing why it is needed.
- Never commit generated `android/`, `www/`, `node_modules/`, keystores, signing bundles, client secrets, tokens, or device logs.

## Required workflow
1. Inspect current state and make a short change plan before edits.
2. Create an isolated branch. Keep it independent of unrelated design experiments.
3. Make the smallest coherent change; do not rewrite unrelated files.
4. Add or update regression tests for every bug fix.
5. Run the relevant checks:
   - `npm test`
   - `node --check src/app.mjs`
   - `node scripts/build-web.mjs` (or `npm run build:web`)
   - Python unit tests for changed release/OAuth scripts when relevant.
   - Run the GitHub Actions workflows on the exact final commit and report the run IDs.
6. Open one draft PR with an accurate summary, exact tested SHA, evidence, and untested items. Do not claim physical-device testing unless it happened.
7. Do not merge, publish, upload to Google Play, change signing identity/secrets, or alter Google Cloud OAuth settings without explicit user approval.

## Tool routing (use only what is relevant)
- Research / source verification: use ChatGPT web search and the GitHub connector first. Use Agent-Reach only for a missing public transcript, repository, or community source; do not use its paid hosted cloud or enable account-login channels without an explicit task need.
- Product/UI decisions: use the connected App Design service for design systems, user flows, and accessibility checks. Consult UI UX Pro Max for relevant UX patterns, and Impeccable `detect` / `audit` / `critique` for a second review when its CLI is available.
- Implementation: use the connected OpenHands coding agent only after confirming the selected run is $0/free. Keep it on the current isolated branch and require a diff and test evidence.
- Repository actions: use the GitHub connector for reads, branches, PRs, and Actions. Re-check the current SHA before writes.
- Marketing work only: use marketingskills for store descriptions, launch copy, SEO, and landing pages. Do not turn on analytics or ad-account integrations.
- Use agency-agents as role checklists only when a task genuinely needs specialist review. Avoid spawning a swarm for ordinary changes.

## Hard stop conditions
- Never bypass failing tests, security findings, OAuth errors, or signing checks to obtain a green badge.
- Never introduce paid APIs, premium model requests, metered cloud tools, GPU jobs, trials, or billing fallbacks.
- Never put credentials or private user data in prompts, commits, PR descriptions, screenshots, or logs.
- If a connector lacks a needed permission or action, state the limitation instead of claiming it was completed.
