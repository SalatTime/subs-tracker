# AI tools playbook for Lopyra work

**Purpose:** make the tools from the referenced video useful in our future work without adding them to the Lopyra Android app.

## Connected tools already available in this workspace

| Tool | Current connection | Use |
|---|---|---|
| GitHub connector | Connected and working | Read repository state, inspect files/PRs, create isolated branches, review Actions, and prepare PRs. |
| OpenHands | Connected | Delegate code edits and tests only after confirming the task uses a $0/free execution path; require exact commit, diff, and test evidence. |
| App Design | Connected; design system, user-flow planning, and accessibility checks were reported available on 2026-12-26 | Use for UX flows, contrast, text size, touch-target, and design-token checks. |
| Web research | Built into this workspace | Use for current official docs, GitHub sources, public YouTube information, and verification. |

The above are the tools we can invoke directly here. The repositories below are external toolkits, skills, or standalone programs; they are not automatically installed as ChatGPT connectors just because a link is recorded.

## Selected tools from the video

| Tool | Official source | Decision for our work | Guardrails |
|---|---|---|---|
| Agent-Reach | https://github.com/Panniantong/Agent-Reach | Optional research helper for missing public YouTube transcripts, GitHub context, or public community discussions. | Prefer built-in web/GitHub tools first. Do not use the paid hosted cloud. Do not enable login channels (Facebook, Instagram, X, LinkedIn, Reddit, etc.) unless a task truly needs them and the user has explicitly chosen that account. Do not enter secrets in chat. |
| UI UX Pro Max | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill | Primary design-reference library for style selection, layouts, typography, color systems, charts, and UX rules. Consult it before substantial UI changes. | MIT-licensed. Keep Lopyra's existing palette, offline assets, no remote-font rule, RTL, and accessibility constraints above generic examples. |
| Impeccable | https://github.com/pbakaus/impeccable | Secondary visual/code audit for web UI. Use `detect`, `audit`, and `critique` before calling a UI finished when the CLI is available. | Apache-2.0. Free CLI commands do not need an account. Set `DO_NOT_TRACK=1` and `IMPECCABLE_OFFLINE=1` for offline/no-telemetry checks; skip any paid Pro/Team command. Do not install automatically into the Android app. |
| marketingskills | https://github.com/coreyhaines31/marketingskills | Use only for future landing pages, app-store copy, onboarding copy, SEO, launch, and marketing assets. | MIT-licensed skills. Do not enable ad analytics or connect ad accounts for this local-first app. |
| Anthropic Skills | https://github.com/anthropics/skills | Reference selected skill patterns for document creation, code QA, and repeatable task checklists. | Apache-2.0 for many included skills; inspect each skill's license. Do not install the whole collection or assume Claude-specific behavior transfers unchanged. |
| agency-agents | https://github.com/msitarzewski/agency-agents | Use selected role checklists (UX reviewer, frontend engineer, QA, security reviewer) for complex work. | MIT-licensed. Do not spin up parallel agents for simple tasks or let role prompts override the repository rules. |
| n8n / n8n-mcp | https://github.com/n8n-io/n8n · https://github.com/czlonkowski/n8n-mcp | Deferred. Consider only for a later, justified internal automation that needs a self-hosted workflow engine. | Self-hosted Community use is free only within the Sustainable Use License boundaries; n8n Cloud is paid. Requires an always-on host and creates maintenance/security work. Not needed in Lopyra. |
| OpenClaw | https://github.com/openclaw/openclaw | Not selected for current work. | Personal assistant with messaging-channel integrations. Do not attach personal WhatsApp/social accounts or copy browser sessions just to automate coding. |
| MemPalace | https://github.com/MemPalace/mempalace | Deferred; no separate memory server is needed for the current workflow. | Local conversation memory introduces another data store and retention/security surface. Do not send private user data or project secrets to it. Verify the exact official repository and license before any future installation. |
| three.js | https://github.com/mrdoob/three.js | Not needed for the product or engineering loop. | 3D rendering library; adding it to Lopyra would increase bundle/runtime cost without solving a current requirement. |
| Agent Floor | https://github.com/develop212/agent-floor | Optional developer-only monitor if several agents are ever running concurrently. | MIT-licensed, standalone Node/Three.js monitoring app; not part of Lopyra and not required for a one-agent workflow. |

## Standard tool route by task

1. **Research:** built-in web + GitHub connector. Add Agent-Reach only when a public transcript or community source is missing.
2. **Plan:** write a one-page task brief and acceptance checks. For UI work, consult UI UX Pro Max and the connected App Design flow/accessibility services.
3. **Implement:** one OpenHands task on one isolated branch, but only after confirming $0/free execution. If that cannot be confirmed, use the connected GitHub workflow or provide a patch; do not trigger a paid model or runner.
4. **Review:** inspect the diff; run tests; use Impeccable's free local `detect` / `audit` checks when available; run App Design accessibility checks; test RTL and small screens.
5. **Deliver:** one draft PR with exact SHA, workflow run IDs, APK artifact if built, and a clear list of device tests still outstanding. No automatic merge.
6. **Marketing:** invoke marketingskills only when the requested deliverable is a store listing, landing page, SEO or launch campaign.

## What has not been connected

- Agent-Reach Cloud is pay-as-you-go; it was not authorized and has not been connected.
- Local CLI toolkits (UI UX Pro Max, Impeccable, marketingskills, Anthropic Skills, Agent-Reach, n8n, OpenClaw, MemPalace, Agent Floor) have not been installed on the user's phone or old laptop.
- This workspace cannot install desktop CLI tools into the user's device from a GitHub repository link. The links and routing above make them available as a repeatable playbook, not as falsely claimed live integrations.


## Verified setup status and exact use

- UI UX Pro Max: the core repository is MIT-licensed; the current README distinguishes premium brand and asset features, which are excluded. When a persistent Codex CLI workspace exists, install the free core with `npm install -g ui-ux-pro-max-cli` and `uipro init --ai codex`. Python 3 is required for its local search script. Never add its outputs as runtime app dependencies.
- Impeccable: Apache-2.0 CLI, no account required. In an agent workspace, install with `npx impeccable install`; for an offline/no-telemetry source scan use `IMPECCABLE_OFFLINE=1 DO_NOT_TRACK=1 npx impeccable detect src/`. Rendered-page checks require a local browser. Skip paid Pro/Team functions.
- Agent-Reach: the local edition is MIT and free; the hosted Cloud edition is pay-as-you-go and remains excluded. Its current README says YouTube speech-to-text requires a Groq or OpenAI API key. Do not use that route under the present $0-only rule; use built-in web/GitHub sources for public video and repository research. No social login channels are enabled.
- Agent-Reach setup is not persistent: the previous OpenHands task used an ephemeral sandbox, and its final report said no platform channels were set up. Treat Agent-Reach as not connected until a persistent workspace is explicitly verified.
- marketingskills: MIT; use only selected skills for store copy, landing pages, SEO and launch messaging. Do not install analytics or ad-account integrations as part of it.
- agency-agents: MIT; use role prompts as review checklists, not as a reason to spawn multiple agents for routine fixes.
- Anthropic Skills: inspect the license for each selected skill; do not assume every directory shares the same license.
- The plugin directory was searched for the named video projects. It did not return a direct ChatGPT connector for those repositories. GitHub, OpenHands, App Design, Figma, Product Design and MagicPath are already connected here; only the first four are part of the routine engineering path. Do not claim the standalone CLIs are connected just because their GitHub links are documented.
- App Design was used on the current Red Orbit Android candidate after its CSS corrections: the tested sample scored 100/100 (18/18 checks). The sample covered WCAG AA text/UI contrast, 14sp body text and Android 48dp touch targets; it is not a substitute for screen-reader or physical-device QA.
