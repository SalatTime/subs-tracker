# Lopyra — Orbit Finance visual redesign

> Superseded. This brief records the earlier Orbit Finance direction. The shipped design direction is **The Ledger**, documented in `docs/design/human-crafted-lopyra.md`; do not use the orbit/radar metaphors in new work.

Status: historical implementation brief
Base candidate: `integration/lopyra-1.0.84-candidate`
Base SHA: `37ae37e04b4b01d65c0cf09b35e0131cd53012e3`

## Product direction

Replace the conventional subscription dashboard with a premium, distinctive financial interface built around four ideas:

- **Orbit Finance:** recurring commitments appear as a coherent financial system, not a plain list of cards.
- **Liquid Glass:** layered translucent surfaces, controlled highlights, depth and restrained blur; maintain readable contrast and avoid excessive glass effects.
- **Money Flow:** subtle paths and motion explain how recurring costs flow through the month.
- **Renewal Radar:** upcoming renewals, trial endings and price changes are immediately legible.

This is a real visual transformation. Accessibility-only changes, button restyling or small spacing adjustments do not satisfy the objective.

## Visual system

- Deep Teal: `#062E34`
- Mint: `#27E4C5`
- Mint Highlight: `#8BFFE9`
- Gold: `#FFC13B`
- Use dark teal as the primary visual foundation, mint for active/positive financial signals, and gold sparingly for upcoming or attention-worthy events.
- Build depth with layered surfaces, subtle borders, restrained shadows and selective blur. Keep text and financial figures high-contrast.
- Avoid generic purple dashboard styling and avoid relying on gradients as the only source of visual identity.

## Core screens

### 1. Dashboard — Financial Orbit

- A clear monthly recurring-cost hero.
- A central orbit/radial composition that groups recurring commitments and communicates the month at a glance.
- A compact monthly spending map or category distribution.
- A renewal radar showing the next due items with urgency and amount.
- Price-change and trial-ending indicators where the underlying data supports them.
- Keep the primary action obvious without adding a forest of buttons.

### 2. Service detail and management

- Distinct service identity, cost, billing cycle and next renewal.
- A visual renewal timeline and relevant trial/price-change states.
- Existing edit and management flows remain intact and discoverable.
- Do not add destructive delete/archive behavior as part of this visual task.

### 3. Plus screen

- Match the same premium design language.
- Clearly distinguish available functionality from any future or unavailable paid capability.
- Do not add payment processing, subscriptions, billing SDKs or network dependencies.

## Motion and responsiveness

- Use subtle CSS/SVG motion for orbit paths, money-flow traces and renewal emphasis.
- Respect `prefers-reduced-motion: reduce`; all essential information must remain visible without animation.
- Design from 360px mobile width upward. Avoid horizontal overflow and keep tap targets comfortable.
- Preserve safe-area insets and existing Android/WebView behavior.
- Support genuine Arabic RTL and LTR layouts; do not merely right-align English layout.
- Preserve all seven existing locales: English, Arabic, French, Spanish, German, Portuguese and Turkish.

## Non-negotiable compatibility and privacy constraints

- Preserve the existing localStorage data model and every existing record. No schema migration or destructive data rewrite.
- Preserve JSON export/import and backup behavior.
- Preserve offline-first operation and service-worker app-shell behavior.
- No analytics, trackers, external fonts, CDNs, new network calls or paid dependencies.
- No remote images or icon fonts; use existing local assets, inline SVG and system fonts.
- Preserve Google sign-in, reminders, calendar, budgets, currencies, search, language selection and existing functional flows.
- Do not change application ID, signing identity, versioning or release workflow as part of this design task.

## Implementation sequence

1. Audit the current DOM, inline CSS, render functions, locale dictionaries and existing interaction tests on this branch.
2. Produce a screen-level visual structure and reusable CSS tokens/components without changing business logic.
3. Implement the dashboard, service detail and Plus visual layers while retaining existing element IDs/event hooks wherever possible.
4. Add/update focused tests for locale/RTL behavior, 360px layout invariants, reduced-motion and preservation of existing functional selectors.
5. Run the full existing test suite and web build; inspect the final diff for storage, network, privacy and functional regressions.
6. Capture before/after screenshots at 360px and a wider viewport if a free local screenshot path is available. Do not claim screenshot validation if none was run.
7. Keep this work in a separate Draft PR. Do not merge it or modify PR #9.

## Acceptance criteria

- The first screen is unmistakably the Orbit Finance direction, not the previous purple card dashboard.
- Dashboard, service detail and Plus screen share one coherent visual system.
- All existing functional flows and stored user data remain intact.
- All seven locales work, including real Arabic RTL.
- No horizontal overflow at 360px.
- Reduced-motion mode remains fully usable.
- No external assets, analytics, trackers, paid dependencies or unnecessary network activity.
- Exact-head tests and build pass; all claims link to actual CI evidence.
