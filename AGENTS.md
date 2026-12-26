# Repository instructions for coding agents

## First: establish the real state
1. Read `README.md`, `docs/ENGINEERING_MAP.md`, `docs/AI_TOOLS_PLAYBOOK.md`, `package.json`, the relevant source files, and relevant tests before editing.
2. State the exact branch and commit SHA inspected. Never infer that an open/closed PR's contents are in `main`.
3. Treat `main` as the release source of truth. The selected Red Orbit implementation is PR #37 / branch `ui-one-page`; it is not merged into `main`.
4. Use one task, one branch, and one PR. Create branches from `main` unless the task explicitly belongs on an existing approved work branch. Do not create stacked PR chains.

## Product constraints
- Keep the app local-first and offline-capable. Do not add cloud sync, a Lopyra backend, analytics, trackers, remote fonts, CDNs, or network-dependent runtime UI.
- Preserve the existing subscription storage format and keys, import/export compatibility, billing calculations, reminder behavior, Google identity boundaries, and all seven locales: `en`, `ar`, `fr`, `es`, `de`, `pt`, `tr`.
- Preserve Arabic RTL and test both LTR and RTL. Never merge currencies or invent exchange rates.
- Keep UI changes focused. The current implementation is vanilla HTML/CSS/ES modules + Capacitor; do not add a new framework or dependency without showing why it is needed.
- Never commit generated `android/`, `www/`, `node_modules/`, keystores, signing bundles, client secrets, tokens, or device logs.
- Repository Agent Skills in `.agents/skills/` are developer-time resources only. Never copy their scripts, databases, fonts, or dependencies into the Lopyra APK or its runtime bundle.

## Required workflow
1. Inspect the current state and make a short change plan before edits.
2. Create an isolated branch. Keep it independent of unrelated design experiments.
3. Make the smallest coherent change; do not rewrite unrelated files.
4. Add or update regression tests for every bug fix.
5. Run the relevant checks:
   - `npm install` (there is no committed package-lock; do not use `npm ci` until a lockfile is deliberately added).
   - `npm test`
   - `npm run build:web` (the canonical complete PWA build; it generates and stages offline icons).
   - `node --check src/app.mjs`
   - Python unit tests for changed release/OAuth scripts when relevant.
   - The UI UX Pro Max local catalog smoke search in Core CI.
   - GitHub Actions workflows on the exact final commit; report the run IDs.
6. Open one draft PR with accurate summary, exact tested SHA, evidence, and untested items. Do not claim physical-device testing unless it happened.
7. Do not merge, publish, upload to Google Play, change signing identity/secrets, or alter Google Cloud OAuth settings without explicit user approval.

## Agent Skill routing
Read `.agents/skills/README.md` once for the inventory, then load only the matching `SKILL.md` and its references:
- **Interface work:** use `.agents/skills/ui-ux-pro-max/SKILL.md` and its `references/quick-reference.md`; use the local CSV search by UX/style/product domain. Also use `.agents/skills/impeccable/SKILL.md` and the relevant playbook for a second critique. Keep the user's existing palette, RTL, no-remote-font, offline and reduced-motion constraints above generic examples.
- **Frontend craft:** use `.agents/skills/frontend-design/SKILL.md` for visual implementation principles.
- **Browser QA:** use `.agents/skills/webapp-testing/SKILL.md` for rendered browser checks when Playwright and a browser are already available in the task runner. Do not add Playwright to the customer app.
- **Public video / web research:** use built-in web and GitHub tools first. Consult `.agents/skills/agent-reach/SKILL.md` only for a missing public source, transcript, or platform result. Use its local edition only; no Cloud, paid API, private login, social-account connection, or write action.
- **Marketing tasks:** use `.agents/skills/copywriting`, `.agents/skills/app-store-optimization`, `.agents/skills/product-onboarding`, `.agents/skills/product-launch`, or `.agents/skills/marketing-video` only when that deliverable is requested.
- **Specialist review:** use the selected role files in `docs/agency-agents/` as checklists for a genuinely complex task. Do not launch a multi-agent swarm for ordinary changes.

## Connected workspace tools
- GitHub connector: repository reads/writes, branches, PRs and Actions.
- OpenHands: code task delegation only when the run is confirmed $0/free; require exact diff and test evidence.
- App Design: design systems, user-flow planning, and accessibility checks.
- Figma / Product Design / MagicPath: use only for tasks that benefit from design files or prototypes.
- vidIQ: optional YouTube creator research/analysis; check the connected account's available free allowance before any action that consumes credits or publishes content.
- Plugin Creator: not connected unless the user completes the Connect action. Do not claim it is connected.

## Hard stop conditions
- Never bypass failing tests, security findings, OAuth errors, or signing checks to obtain a green badge.
- Never introduce paid APIs, premium model requests, metered cloud tools, GPU jobs, trials, or billing fallbacks.
- Never put credentials or private user data in prompts, commits, PR descriptions, screenshots, or logs.
- If a connector lacks a needed permission or action, state the limitation instead of claiming it was completed.
