# Adopted Agent Skills

These folders are persistent developer-time resources for Codex and compatible coding agents. They are not APK dependencies and do not add runtime network behavior to Lopyra.

| Skill folder | Use |
|---|---|
| `agent-reach` | Read-only research helper for public video/platform content when built-in tools miss something. Local edition only; no Cloud, private login, paid API or write actions. CLI setup is deferred until needed. |
| `ui-ux-pro-max` | Local UI/UX search catalogue, design system guidance, RTL, interaction, chart and accessibility rules. Its Python search engine and CSV/JSON catalogues are vendored here. |
| `impeccable` | UI critique, simplify, adapt, audit, harden, polish and motion guidance. Skill, references and launcher are vendored; its platform engine binary is fetched only when an actual task needs it. |
| `frontend-design` | Visual frontend craft and non-generic design guidance (Apache-2.0). |
| `webapp-testing` | Browser testing approach and helpers (Apache-2.0). Playwright/browser are used only when already available in a runner. |
| `marketing-video` | Repeatable video strategy, recording, edit structure and code-rendered product films. |
| `app-store-optimization` | Google Play/App Store listing review and store metadata guidance. |
| `copywriting` | Evidence-based product, landing-page and feature copy. |
| `product-onboarding` | First-run experience, activation and reducing user friction. |
| `product-launch` | Launch strategy and release communication. |

The selected marketingskills are MIT-licensed under `marketingskills-LICENSE`. Agency Agents role prompts are in `docs/agency-agents/` and are MIT-licensed; they are checklists, not automatically spawned agents.

## Invocation

Read the relevant `SKILL.md` before the task. Load referenced files only as needed. Codex discovers repository skills through `.agents/skills`. A compatible coding agent can use the same Agent Skills format when its environment supports repository skills.

These repository-local skills do not automatically become ChatGPT mobile plugins. For skills in ChatGPT Chat/Work/mobile, a plugin must bundle the skill and any required connector; Plugin Creator has been suggested but is not connected yet.
