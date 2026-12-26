---
name: lopyra-visual-qa
description: Required second-pass QA for Lopyra visual changes. Audits screenshots and code for hierarchy, responsive layouts, Arabic RTL, themes, accessibility, motion, and regression coverage.
---

# Lopyra Visual QA

Use after any UI, CSS, interaction, chart, or design-token change and before presenting it as complete.

## Evidence first

- Inspect the current implementation and diff at the exact commit. Read the related tests and identify affected routes, controls, and states.
- If browser capture is available without paid credits, inspect at least one narrow Android viewport and one real Arabic RTL viewport, in both light and dark themes where the change affects them. Record the exact viewport, locale, theme, data state, and commit.
- Do not use a generic screenshot or a different commit as proof. If no browser or device runner is available, use source-level tests and say the visual/device portion remains unverified.

## Visual review

- Hierarchy: can the user identify the screen title, primary value, next action, and important status immediately?
- Alignment and density: no clipping, accidental overlap, cramped labels, inconsistent spacing, or unexplained empty regions.
- Components: consistent radii, borders, elevation, icon scale, button states, and interaction feedback.
- Responsive: inspect 320–360 CSS px and a typical 390–412 CSS px screen; no horizontal page overflow; forms and long service names remain usable.
- Safe areas: content and bottom actions clear Android status/navigation areas and the floating navigation.
- RTL: check Arabic strings, reading order, icon direction, date/calendar flow, charts, drawers, and swipe gestures. Use logical CSS, not just right alignment.
- Themes: controls, dialogs, charts, text, muted labels, and boundaries remain legible in both themes.
- Accessibility: 4.5:1 normal text, 3:1 non-text boundaries, visible focus, meaningful labels, keyboard behavior, and touch targets of at least 48dp.
- Motion: reduced-motion mode disables nonessential transitions/animation; motion does not hide a state change.

## Required automated checks

- Run npm test.
- Run npm run build:web.
- When Android output is affected, confirm the GitHub Android workflow result and exact embedded source commit. A build is not a physical-device test.
- Test the changed user path and failure/empty state when an automated runner exists. Do not add Playwright or other tools to the shipped app merely for QA.

## Exit criteria

- Every P0/P1 visual defect in the requested scope is fixed or explicitly documented.
- A regression test protects each fixed bug.
- No unapproved dependency or runtime network request was introduced.
- All existing IDs, storage contracts, locales, RTL and theme behavior are preserved.
- Report passed checks and unverified checks separately. Never make a stronger claim than the evidence supports.