---
name: lopyra-visual-design
description: Mandatory Lopyra-specific workflow for designing, improving, or reviewing app screens, components, motion, themes, responsive layouts, visual hierarchy, and interaction details. Use with ui-ux-pro-max and the lopyra-visual-qa skill.
---

# Lopyra Visual Design

Use this skill whenever work changes how Lopyra looks, feels, moves, or responds to touch. It is a project-specific guardrail around the upstream UI/UX Pro Max catalogue, not a replacement for inspecting the actual app.

## 1. Inspect before designing

- Read BRAND.md, the current index.html, relevant modules under src/, package.json, and related tests on the current branch.
- Confirm the exact branch and latest commit. Do not rely on screenshots, code snippets, or old PR descriptions when newer source exists.
- Identify the user task, the screen, its current state, and the highest-impact visual friction. Do not invent requirements or add decoration just to make the screen look busy.
- The implementation stack is vanilla HTML, CSS, JavaScript and Capacitor. Search for this actual stack; do not silently assume React, Tailwind, Jetpack Compose, or a component framework.

## 2. Keep the Red Orbit design language

- Use the existing Red Orbit identity and the actual tokens in source CSS as the source of truth. Respect the current light and dark themes.
- Keep the interface premium, clear, compact, and recognizable. Use hierarchy, spacing, typography, contrast, alignment, restrained depth, and purposeful motion rather than generic glass cards, decorative gradients, or repetitive bento panels.
- Do not revive retired purple, teal, or yellow interface palettes. The gold detail in the app icon does not authorize a gold UI theme.
- Use the existing system font stack. Never add a remote font, Google Fonts import, CDN, or network-loaded asset.
- Preserve all existing features, IDs, event handlers, localStorage keys, data, backup/restore flows, reminders, Google sign-in, and all seven locales. Do not rename selectors to make styling easier.

## 3. Use UI/UX Pro Max as a search engine, not as an authority

The bundled upstream skill is at .agents/skills/ui-ux-pro-max. Its local catalogue includes product, style, palette, typography, UX, chart, icon, motion, and implementation guidance. Search only the domains relevant to the task and verify that results fit Lopyra before applying them.

For a product-wide visual direction, use its design-system mode, then compare the result against BRAND.md and existing CSS tokens. For focused work, use a narrow domain search such as style, product, ux, color, chart, icons, typography, gsap, or web. Use 2–5 meaningful query terms and a constraint such as subscription tracker, mobile, or Arabic RTL. The bundled data subset intentionally excludes the Google Fonts catalogue and framework-specific stack CSVs; do not call the google-fonts domain or the --stack option for Lopyra.

Important overrides for this app:
- No external fonts or runtime downloads, even when the catalogue suggests them.
- No React, Tailwind, GSAP, icon packages, animation libraries, or other new runtime dependencies.
- Do not adopt a palette or style merely because it ranks first. Keep Red Orbit and prove contrast against actual theme surfaces.
- For Arabic, use logical CSS properties and real Arabic content; mirror directional controls and motion only when semantics require it. Do not rely on text-align alone as an RTL fix.
- Prefer SVG/icon assets already in the project over emoji or a new icon dependency.

## 4. UI Moments and community component references

Use UI Moments as an inspiration catalogue for interactions with a clear product purpose. Its project-owned originals are MIT-licensed; third-party examples in the same gallery have separate licences. Check CREDITS.md and the exact example before copying. Good candidates to study include Tide Progress, Odometer Stepper, Leaf Tabs, Download Ring, Pull to Refresh, Swipe to Confirm, and Paper Plane Send.

Do not embed the entire gallery or its React/Fluent UI/Astryx examples in Lopyra. Extract at most one small, justified interaction at a time, translate it to vanilla CSS/JS, retain applicable copyright notices, and keep it offline. Reduced-motion users must receive a usable static state.

Other catalogues are inspiration unless their exact component and dependencies are compatible:
- Uiverse: MIT catalogue; keep original creator and Uiverse attribution when using a community element.
- HyperUI: MIT, but its markup targets Tailwind CSS v4; translate the visual idea rather than installing Tailwind.
- Magic UI, Motion Primitives, and shadcn/ui: primarily React/Tailwind-oriented; do not copy wholesale into this app.
- Preline: repository metadata does not establish a clear SPDX licence; do not copy code until the applicable licence is verified.

## 5. Interaction and accessibility standards

- Design mobile-first for narrow Android screens. Keep safe-area insets and the floating navigation clearance correct.
- Interactive targets should be at least 48dp where practical. Keep visible focus, accessible names, keyboard operation, and clear loading, success, empty, and error states.
- Meet WCAG AA for normal text (4.5:1) and non-text controls/boundaries (3:1). Do not communicate meaning by color alone.
- Use CSS logical properties (margin-inline, padding-inline, inset-inline-start/end, border-inline) for RTL-aware layout.
- Limit motion to meaningful feedback, normally one or two focal elements per view. Respect prefers-reduced-motion and do not use infinite decorative animation.
- Keep charts only when they explain real subscription or spending data; provide labels and non-color cues.

## 6. Implement and verify

1. State the observed issue and acceptance criteria from current code or user feedback.
2. Choose the smallest implementation that fits the existing architecture.
3. Add a focused regression test; do not rewrite unrelated screens or change app behavior.
4. Check narrow width, Arabic RTL, light and dark themes, empty and populated states where relevant.
5. Run npm test and npm run build:web. Use actual browser/device screenshots only when a connected free runner is available; record viewport, theme, locale, data state, and exact commit.
6. Report what was actually run, what passed, and what remains unverified. Never claim an Android-device test from a successful Gradle build.