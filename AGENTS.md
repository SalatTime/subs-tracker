# Lopyra — engineering guidance

## Source of truth and safety

- Treat the current GitHub branch and its latest commit as the source of truth. State which branch is being changed before implementation.
- Keep work on the user-approved isolated branch and update its existing pull request. Never merge, publish, or alter OAuth, Google Cloud, signing credentials, or Play Store settings without explicit approval.
- Preserve every existing feature, DOM ID, event hook, storage key, backup/import/export path, reminder flow, Google sign-in behavior, and supported locale: en, ar, fr, es, de, pt, tr.
- Preserve offline/local-first behavior. Do not add cloud sync, analytics, trackers, remote fonts, CDN assets, external runtime requests, or paid/metered dependencies.
- The app is a Capacitor app using vanilla HTML, CSS, and JavaScript. Do not migrate it to React, Tailwind, a UI framework, or a new architecture for visual polish.
- Keep development-only tools under .agents or docs. Never copy skills, catalogues, tests, or design tooling into the shipped app.

## Required workflow for visual work

1. Read BRAND.md and the current source and tests before making a design decision.
2. Load the project-local skill at .agents/skills/lopyra-visual-design/SKILL.md and use .agents/skills/ui-ux-pro-max/SKILL.md as its design-search reference.
3. Before handoff, use .agents/skills/lopyra-visual-qa/SKILL.md to review responsive behavior, Arabic RTL, themes, accessibility, and regression risk.
4. Keep the current Red Orbit direction. Treat the source CSS tokens as authoritative; do not reintroduce retired purple, teal, or yellow interface themes.
5. Make the smallest coherent change that solves an evidenced user problem. Preserve existing IDs and interactions. Add a regression test for each fixed visual bug.
6. Run npm test and npm run build:web. Use the Android workflow for APK validation. Never claim a physical-device or screenshot test unless it was actually performed at the exact commit.

## Design references

- Use UI/UX Pro Max local search for relevant product, style, color, UX, chart, icon, typography, and motion guidance. The Lopyra visual-design skill defines which searches are appropriate and which upstream recommendations must be rejected.
- UI Moments is a component and motion reference catalogue, not a runtime dependency. Reuse only original MIT-licensed examples after checking their exact source and adapting them to the existing vanilla stack.
- A reference or recommendation never overrides the product constraints above.