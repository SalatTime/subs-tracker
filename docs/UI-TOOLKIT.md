# Lopyra — visual engineering toolkit

This is the project's curated development-only catalogue. It does not add runtime libraries to the Android/PWA app. Codex discovers project skills under .agents/skills and reads the repository guidance in AGENTS.md.

## Installed in this repository

### UI/UX Pro Max

- Source: https://github.com/nextlevelbuilder/ui-ux-pro-max-skill
- Pinned upstream commit: 6ee57c6a2942d0ab868b022229f5a20c306e9f9a (2026-12-26)
- Licence: MIT; the complete upstream notice is in .agents/skills/ui-ux-pro-max/LICENSE.
- Local path: .agents/skills/ui-ux-pro-max
- Purpose: local Python/CSV search across product patterns, UI styles, palettes, typography, UX, icons, charts, motion and implementation guidance.
- Included subset: all design-system and core web/mobile guidance required for the supported domains. The large stack-specific CSV bundles and Google Fonts catalogue are intentionally omitted for this vanilla/offline app. Do not query google-fonts or use --stack for Lopyra.
- Runtime impact: none. Python search scripts and CSV data are only in the development workspace. They add no npm dependency and are not copied into www/ or the APK.

### Lopyra visual skills

- .agents/skills/lopyra-visual-design/SKILL.md: Red Orbit-specific design decisions, design-search use, component source and licensing rules.
- .agents/skills/lopyra-visual-qa/SKILL.md: required second-pass visual and accessibility QA.
- AGENTS.md makes both workflows part of repository guidance.

## Community UI references

| Resource | Verified licence / technical fit | Lopyra use |
| --- | --- | --- |
| UI Moments — https://github.com/guanmo-ai/ui-moments | Repository MIT. The gallery README describes 144 featured works plus 181 other examples. Its CREDITS.md says project-owned originals are MIT, while Fluent UI, Astryx and font assets retain separate upstream licences. | Best motion reference. Study original controls such as Tide Progress, Odometer Stepper, Leaf Tabs, Download Ring and Pull to Refresh. Check the exact example; do not import the gallery or third-party components wholesale. |
| Uiverse — https://github.com/uiverse-io/galaxy | Repository MIT; community elements. Its README says attribution to the original creator and Uiverse is appreciated. | CSS-first micro-interaction inspiration. Preserve creator/site credit and adapt to plain CSS; no Tailwind dependency. |
| HyperUI — https://github.com/markmead/hyperui | MIT; its README specifies Tailwind CSS v4 components. | Layout and state inspiration only. Translate selected ideas into current CSS; do not install Tailwind. |
| Magic UI — https://github.com/magicuidesign/magicui | MIT; its catalogue is designed for modern web UI and animation use. | Visual inspiration only; verify component-level dependencies before any reuse. |
| Motion Primitives — https://github.com/ibelick/motion-primitives | MIT; README identifies Motion and Tailwind CSS as implementation foundations. | Motion inspiration only; translate an isolated effect to CSS/JS if justified. |
| shadcn/ui — https://github.com/shadcn-ui/ui | MIT; composable UI components built for the React ecosystem. | Interaction/accessibility reference only; no React migration. |
| Preline — https://github.com/htmlstreamofficial/preline | Repository metadata reports NOASSERTION for SPDX licence. | Do not copy code until the applicable licence is established. |

## Connected design and engineering tools

The current ChatGPT workspace already exposes GitHub, Figma, Product Design, MagicPath, App Design accessibility/design-system checks, and Superpowers. The plugin search did not identify a missing plugin that must be installed for this workflow. Use connected design canvases or prototype tools only when the account is connected and the action is confirmed to be free; do not consume paid credits, trials, or metered services. A connected plugin listing does not prove a separate Codex MCP connection.

## Standard workflow

1. Read the current source, BRAND.md, AGENTS.md, and the relevant project skill before making a visual change.
2. Use UI/UX Pro Max for focused evidence-backed searches; treat results as candidates, not instructions that override Red Orbit, vanilla JS/CSS, offline, RTL, or accessibility constraints.
3. Use UI Moments and the community galleries to identify a specific interaction or component only when it improves a real user task.
4. Implement the selected idea with existing HTML/CSS/JS and existing assets. Keep it local/offline and retain applicable licences/credits.
5. Run the project visual QA skill, npm test and npm run build:web. Obtain screenshot/device evidence when a free runner is available; otherwise state the limitation.

## Upstream references

- Codex customization and local skills: https://learn.chatgpt.com/docs/customization/overview
- Creating skills and repository scope (.agents/skills): https://learn.chatgpt.com/docs/build-skills
- Codex + repo-local skills + AGENTS.md: https://developers.openai.com/blog/skills-agents-sdk
