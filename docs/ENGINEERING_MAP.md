# Lopyra engineering map

**Audit date:** 2026-12-26  
**Repository:** `SalatTime/subs-tracker`  
**Default branch inspected:** `main` at `c84357d185e5e62bdffdc3fae58d6cbaf2822074`  
**Selected UI work:** PR #37, branch `ui-one-page`, head `985f51377063b0be75c53cd54b59fc953c9bfa12` (open Draft; not merged).  
**Engineering guide branch:** `engineering-cleanup` (documentation only; PR opened separately).

## The actual architecture

Lopyra is a small local-first web app packaged for Android with Capacitor. It does not use a backend, remote database, or frontend framework.

```mermaid
flowchart TD
  A[index.html: semantic UI + inline CSS] --> B[src/app.mjs: UI orchestration and events]
  B --> C[src/domain: billing, dates, calendar, finance, reminders, services]
  B --> D[src/storage/subscriptions.mjs: localStorage + JSON backup]
  B --> E[src/i18n/messages.mjs: 7 locales + RTL]
  B --> F[src/platform: Google identity + local notifications]
  C --> B
  D --> B
  E --> B
  F --> B
  B --> G[scripts/build-web.mjs + esbuild]
  G --> H[www/ generated PWA bundle]
  H --> I[Capacitor Android WebView]
  I --> J[GitHub Actions: Debug / signed Release APK]
```

### Runtime layers

| Layer | Responsibility | Main files |
|---|---|---|
| UI shell | HTML structure, responsive styles, dialogs, controls | `index.html` |
| App orchestration | DOM events, view rendering, state coordination | `src/app.mjs` |
| Domain rules | Billing equivalents, dates, calendars, finance, services, onboarding, reminders | `src/domain/*.mjs` |
| Persistence | Subscription schema, validation, JSON backup/import | `src/storage/subscriptions.mjs` |
| Localization | EN, AR, FR, ES, DE, PT, TR and RTL direction | `src/i18n/messages.mjs` |
| Native adapters | Google identity and Android local notifications | `src/platform/*.mjs` |
| Build / native patching | Bundle PWA, create icons, configure OAuth, prepare Android resources | `scripts/*.mjs`, `scripts/*.py` |
| Verification | Node and Python regression tests | `tests/*` |
| CI / delivery | Core tests, Debug APK, signed Release APK | `.github/workflows/*.yml` |

## Build path (keep it linear)

1. Edit source files in the repository root; do not edit generated output.
2. `npm run build:web` calls `scripts/build-web.mjs`, copies the source app and local assets into `www/`, and bundles `src/app.mjs` with esbuild.
3. The Android workflows create or reuse the Android project on the runner, run Capacitor sync, apply the small native patches, then build the APK.
4. The signed Release workflow uses the repository's protected signing secret. Never download, print, commit, or rotate the signing key.

`android/`, `www/`, and `node_modules/` are ignored. This is intentional: generated Android files should not become a second source of truth.

## Current state versus selected direction

- `main` remains the older Indigo/Lavender interface. It is the only release source of truth until a PR is approved and merged.
- PR #37 / `ui-one-page` contains the selected Red Orbit / donut-first interface and the latest tested fixes to the tools-sheet close handling and Google sign-in flow. It is the chosen candidate, not the production source.
- The latest PR #37 Core tests and Debug APK workflows completed successfully on commit `d4b64d0b8e89843dbe7ba06dd762f110b6531ac6`. Physical Android interaction and real Google-account sign-in still require device testing.
- The Google login failure is not considered closed just because CI passes. A valid Web OAuth client ID was injected and the Debug SHA-1 was printed; the Android OAuth client registration in Google Cloud still needs verification against package `com.salattime.lopyra` and the exact signing certificate used by the installed APK.

## Engineering friction found

1. `src/app.mjs` is the central orchestration module. Keep it as the single UI coordinator for now, but split only cohesive units (for example, dialog wiring or a view renderer) after the selected UI is stable and tests protect its DOM contracts.
2. Most markup and CSS live together in `index.html`. Do not add a second styling system or a framework experiment while the UI candidate is still under device validation.
3. Android native sources are generated during CI and ignored. Keep native modifications as small, reproducible scripts under `scripts/`; do not create hand-edited copies of the Android project in a feature branch.
4. The committed test suite is primarily Node unit/contract tests plus Python release/OAuth tests. Main does not yet have the broader Chromium visual suite or emulator launch smoke proposed by the closed CI experiment. Add one small quality gate at a time; avoid a large, branch-stacked CI workflow.
5. Google auth is a native Activity-result path. Treat it as a dedicated integration with explicit configuration and lifecycle tests, not as a general-purpose cloud account system.

## Simplification decisions

- Keep one vanilla HTML/CSS/JS + Capacitor application. No React migration, Framework7 experiment, app backend, state-management framework, n8n workflow engine, 3D canvas, or analytics package is justified by the current requirements.
- Keep one active UI candidate: PR #37. Close competing visual experiments instead of leaving multiple drafts that all look like current plans.
- Keep feature branches independent of other feature branches. A PR targeting a feature branch is a stacked PR; do not create more of them.
- Keep only relevant automated checks in GitHub Actions. No scheduled agents or account automation unless there is a concrete task and a $0 execution path.

## Canonical change path

`main` → one task branch → tests on the exact commit → one PR → user review → explicit merge approval.

Do not merge PR #37 or the documentation PR automatically.


## Persistent Agent Skill integration

The repository now includes selected developer-time Agent Skills under `.agents/skills/`: Agent-Reach, UI UX Pro Max (including its local data catalogue), Impeccable references/launcher, Anthropic frontend-design/webapp-testing, and selected marketingskills. Selected Agency Agents role prompts are archived in `docs/agency-agents/`. These are Codex repository skills and compatible Agent Skills resources only; they are not included in `www/`, package dependencies, or APK assets. Plugin Creator remains pending the user's Connect action for any future ChatGPT-mobile plugin packaging.
