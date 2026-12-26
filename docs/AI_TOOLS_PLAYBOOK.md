# AI tools playbook — video-tool adoption

**Updated:** 2026-12-26  
**Scope:** future engineering, research, product design and marketing work. Nothing here is shipped in the Lopyra APK.

## What is now present in this repository

Selected open-source skill material is stored under `.agents/skills/`, with supporting references, data, scripts and applicable license notices. The inventory is in [`.agents/skills/README.md`](../.agents/skills/README.md). Adopted skills:

- Agent-Reach: `.agents/skills/agent-reach/`
- UI UX Pro Max: `.agents/skills/ui-ux-pro-max/` — includes its local search engine and complete CSV/JSON catalogue.
- Impeccable: `.agents/skills/impeccable/` — includes the skill, references, launcher and supporting data; its platform-specific engine binary is not bundled.
- Anthropic Skills: `frontend-design` and `webapp-testing`.
- marketingskills: `marketing-video`, `app-store-optimization`, `copywriting`, `product-onboarding`, and `product-launch`.
- Agency Agents: selected UX, frontend, code review, accessibility, test automation and AppSec role prompts in `docs/agency-agents/`. They are reusable checklists, not an autonomous agent swarm.

No skill files, databases, scripts or dependencies are imported by the app's runtime build.

## Actual connection status

### Available directly in this ChatGPT workspace
- GitHub connector.
- OpenHands task connector.
- App Design (design system, user-flow and accessibility services).
- Figma, Product Design and MagicPath.
- vidIQ and Creative Claw are available as connected apps for YouTube/creative work; check their live account state and free quota before any action that consumes credits or publishes content.
- Superpowers is available for TDD, systematic debugging, code review and verification discipline.

### Suggested, but not connected yet
- Plugin Creator was surfaced as an available app and a Connect card was shown. It is not connected until the user completes the Connect action. It could later package selected skills with a proper ChatGPT connector so ChatGPT Chat/Work/mobile can invoke them directly. Do not claim this package exists yet.

### Repository skills versus ChatGPT plugins
Codex scans repository `.agents/skills` folders and loads a skill's `SKILL.md` when the task matches. This is a persistent integration for Codex working in this repository. These same Agent Skills can be consumed by compatible coding-agent environments when they support the open Agent Skills format. Standalone skills also work in the ChatGPT desktop app, Codex CLI and IDE extension; a GitHub folder alone is not a ChatGPT mobile plugin. To expose the workflow in ChatGPT mobile, it must be packaged as a plugin with the required connector and then connected by the user. See the official [Build Skills guide](https://learn.chatgpt.com/docs/build-skills).

## Tool routing by task

| Tool | Use in future work | Free-use boundary / setup |
|---|---|---|
| Agent-Reach | Use only when built-in web/GitHub/vidIQ research cannot retrieve a needed public transcript, platform page or public discussion. | Local MIT edition only. Official install path uses the GitHub release ZIP and `uv tool`; install in a persistent coding workspace only when needed. No Agent Reach Cloud, private social login, proxies, API-key transcription path or write actions. The skill is present; the CLI has not been installed persistently. |
| UI UX Pro Max | First reference for product UI structure, visual style, charts, RTL, interaction patterns and accessibility. Run local searches against its vendored data. | MIT core is vendored. Python standard-library search; no paid API or remote font is needed. Ignore any Google Fonts recommendation for Lopyra because the product remains self-contained and offline. |
| Impeccable | Second-pass visual critique, simplify, adapt, audit, harden and polish. | Apache-2.0 skill/references/launcher are vendored. The platform engine binary is fetched only if an actual task needs it. Use offline/no-telemetry mode and avoid paid Pro/Team features. |
| marketingskills | `copywriting`, `app-store-optimization`, `product-onboarding`, `product-launch`, and `marketing-video` are available for matching deliverables. | MIT-licensed selected skills only. Do not run analytics, conversion-tracking, ad-account or paid partner integrations. |
| Anthropic Skills | `frontend-design` for visual implementation; `webapp-testing` for browser QA and screenshots. | The two selected skills include their Apache-2.0 license files. Browser QA runs only when a free browser/Playwright environment is available; do not add it to the customer app. |
| agency-agents | Use selected role prompts in `docs/agency-agents/` as checklists: UX Architect, Frontend Developer, Code Reviewer, Accessibility Auditor, Test Automation Engineer and AppSec Engineer. | MIT. Do not spawn the entire roster or run parallel agents for simple tasks. |
| [n8n](https://github.com/n8n-io/n8n) / [n8n-mcp](https://github.com/czlonkowski/n8n-mcp) | Deferred; consider only for a concrete, self-hosted internal automation need. | Not connected or installed. Self-hosting has license/use restrictions and needs an always-on server; Cloud is paid. |
| [OpenClaw](https://github.com/openclaw/openclaw) | Not selected for the current Lopyra workflow. | Not connected/installed. Do not attach WhatsApp, Facebook, Instagram or other private account sessions to automate coding. |
| [MemPalace](https://github.com/MemPalace/mempalace) | Deferred; ChatGPT Memory and repository docs currently cover the required continuity. | Not connected/installed. It adds a separate memory database and private-data retention surface. |
| [three.js](https://github.com/mrdoob/three.js) | Use only if a genuine future task needs 3D visualisation. | Not installed in Lopyra. Never add it merely for decoration or monitoring. |
| [Agent Floor](https://github.com/develop212/agent-floor) | Developer-only monitor if several agents genuinely run concurrently. | Not connected/installed; requires a local desktop runtime and is unnecessary for the current phone-first, single-agent workflow. |

## Default operating sequence

1. **Research:** built-in web and GitHub first; vidIQ for creator/video analysis when its connected free allowance permits; local Agent-Reach only for a missing public source.
2. **Design:** read UI UX Pro Max, then App Design for flow/accessibility; use Impeccable as an independent critique.
3. **Implementation:** one OpenHands task on one isolated branch after verifying a $0/free execution route; otherwise use the GitHub connector and exact file edits.
4. **QA:** Node/Python tests, UI UX Pro Max local search, browser check with `webapp-testing` when available, App Design accessibility sample, RTL/small-screen review.
5. **Marketing:** use marketingskills only when a store listing, onboarding, launch, video or copy deliverable is requested.
6. **Delivery:** one PR, exact commit SHA, CI run IDs, tested APK artifact when relevant, and a short list of real-device items not verified.

## Source and license notes

- Agent-Reach: MIT — https://github.com/Panniantong/Agent-Reach
- UI UX Pro Max: MIT — https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- Impeccable: Apache-2.0 — https://github.com/pbakaus/impeccable
- marketingskills: MIT — https://github.com/coreyhaines31/marketingskills
- Anthropic Skills: the selected frontend-design and webapp-testing directories include Apache-2.0 license files — https://github.com/anthropics/skills
- agency-agents: MIT — https://github.com/msitarzewski/agency-agents
- OpenClaw / MemPalace / Agent Floor / three.js: deferred developer tools, not app dependencies.
