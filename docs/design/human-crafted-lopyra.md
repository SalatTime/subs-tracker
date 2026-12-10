# Lopyra — The Ledger

Status: implementation design for `design/human-crafted-lopyra`
Target: draft PR against `feat/orbit-finance-ui`
Author: OpenHands design pass, on behalf of the owner

## What was rejected

PR #12 (Pocket Atlas) failed for reasons that are visible in the screens, not just in taste:

- **Metaphor before product.** A parchment map, contour lines, graticule, compass, plate number and scale notation turned a bill tracker into a prop. The map did not help anyone answer "what renews next, and how much is it?"
- **Decoration carried the hierarchy.** The largest object on the overview was a tilted paper plaque, not the user's money or next payment. Ornament competed with the data.
- **Three design systems shipped at once.** The branch carried Cosmic Glass, Orbit Finance, Spending Snapshot and Pocket Atlas layers. The effective result was a pile of overrides, not a system.
- **Floating-card grammar.** Every idea became a rounded card with a shadow. The page read as a dashboard template: hero card, stat cards, list cards, pill badges.
- **Generic AI signals.** Gradients, translucent surfaces, soft glows, excessive rounding, decorative kickers in tiny tracked capitals, and a "premium" hero are the same signals produced by a model asked for a finance dashboard.
- **Desktop was a stretched phone.** A 620 px column sat in a 1280 px viewport with no desktop composition.
- **Settings had no home.** Language, Google identity, reminders and backup were buried at the bottom of Insights.

## Design thesis

**Subscription management is record-keeping. The interface should feel like a well-kept household ledger, not a dashboard.**

The product is used in small, repeated moments: add a service, check what is due, confirm the monthly total, find the cancellation link. Those moments reward clarity, density and trust. They do not reward atmosphere.

The redesign uses one surface, one ink, one accent, and rules instead of cards. Typography and spacing carry the hierarchy. The monthly figure is the only "hero" and it is set like a statement total, not a marketing number. Dates sit in a left gutter like a ledger entry. Service names, amounts and due dates line up in columns. Color appears only when it means something: due soon, over budget, a positive balance.

The visual language is deliberately quiet, but it is not neutral or default. It has a point of view: warm paper, dark green ink, a serif for figures and headings, sans-serif for controls, hairline rules, square corners, and generous margins. It looks like something a person would keep on a desk.

## Principles

1. **Content before container.** No card unless the content is genuinely a separate object. Sections are separated by rules and space.
2. **One hero per screen.** On Overview it is the monthly recurring total. Nothing else competes.
3. **Dates are structure.** The date gutter gives every renewal list a scannable rhythm and makes the calendar and the list feel like the same product.
4. **Typography is the design system.** A small type scale, tabular numerals, real hierarchy, no decorative font tricks.
5. **Color is a signal.** Pine is the primary action. Sienna is urgency. Sage is positive. Nothing is tinted for decoration.
6. **Square, not soft.** 2–4 px radii, 1 px rules, no floating shadows. Dialogs are the only elevated surface.
7. **Desktop is composed.** At wide widths the app becomes a two-column statement with a horizontal tab row, not a centered phone.
8. **RTL is a layout, not a mirror hack.** Logical properties throughout; the date gutter, rules and tab order follow the reading direction.
9. **No new dependencies, no remote assets, no network.** System fonts only.

## Visual tokens

| Role | Light | Dark |
|---|---|---|
| Page | `#F4F1E8` warm paper | `#131714` near-black green |
| Surface | `#FBF9F3` | `#1A201C` |
| Soft surface | `#EDE8DB` | `#232A25` |
| Ink | `#1C1F1A` | `#ECE8DC` |
| Muted ink | `#5E6258` | `#A9B0A4` |
| Rule | `#D5D0C0` | `#39423B` |
| Strong rule | `#A8A294` | `#59645B` |
| Accent / primary | `#1F5C46` pine | `#9BC8AC` sage |
| On accent | `#FBF9F3` | `#122018` |
| Positive | `#2C6B4F` | `#9BC8AC` |
| Warning / due | `#9A4A1E` sienna | `#E0A36A` |

All shipped text pairs meet WCAG AA (4.5:1) in both themes. The palette keeps the brand's deep-teal/mint family but removes neon mint, gradients and the separate icon gradient from the interface.

### Type

- Display and figures: `"Iowan Old Style", "Palatino Linotype", "Book Antiqua", Palatino, Georgia, ui-serif, serif`
- UI and body: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`
- Arabic headings switch to the system Arabic sans stack so Latin serif metrics are never forced on Arabic.
- Scale: 11 px label / 13 px meta / 15 px body / 17 px row title / 22–28 px section title / 44–64 px statement total.
- Figures use `font-variant-numeric: tabular-nums` and tight tracking.
- Kickers are sentence case or small caps, not tracked-out decorative labels everywhere.

## Screen-by-screen

### 1. Masthead and navigation

- Wordmark `Lopyra` in the display serif, tagline beneath in muted sans. No app icon in the header; the purple launcher icon belongs to the launcher, not the paper.
- Right side: a plain `Settings` text button. Language moves into Settings, where people expect it.
- Mobile: fixed bottom tab bar with four text labels — Overview, Services, Calendar, Spending. Active tab is ink with a 2 px rule above the label. No icons, no floating pill, no blur.
- Desktop: the tab bar becomes a static horizontal row under the masthead, left-aligned on a rule. The content below is a real two-column composition.

### 2. Overview

- A small period line (`December 2026`) and `Overview` heading.
- **Statement block:** top and bottom hairlines, `Monthly recurring spend` label, the total in the display serif at 44–64 px, then `7 subscriptions · Next renewal Dec 12`. Multiple currencies stack on separate lines, because the product never invents exchange rates.
- One primary action, `Add subscription`, aligned with the statement.
- **Next 30 days:** ledger rows with a date gutter (`12 / DEC`), service name, cycle, amount and due state. Rows are separated by hairlines, not cards. Clicking a row opens the editor. `View all` goes to Services.
- **By category:** a compact ruled breakdown with a single-accent proportion bar and the budget line. Empty state is a sentence, not a fake chart.
- On desktop the statement spans the full content width; `Next 30 days` and `By category` sit in a 1.6 / 1 column grid.

### 3. Subscriptions list and empty state

- Heading `Subscriptions`, count in the kicker, `Add` action.
- Rows: a small outlined monogram square tinted with the service color, name, category and cycle, next date, amount. Hairline separators. At desktop, column headers (`Service`, `Next`, `Amount`) appear above the ledger.
- Empty state: a composed page with a large serif `0`, the line `Nothing to track yet`, one explanatory sentence and the primary add action. No fake rows, no decorative illustration.

### 4. Add / edit subscription

- A paper dialog with a serif title, a visible `Close` text action, and four labelled sections: Service, Billing, Renewal, Management.
- The service picker keeps the searchable suggestions but uses calmer monogram tiles and a two-column grid at narrow widths.
- Billing and renewal use a two-column field grid on wider screens, one column at 360 px.
- Management links are a distinct section with a rule, channel note and explicit external actions. The copy still says Lopyra does not cancel the subscription.
- Delete is separated at the bottom with a rule and danger styling. Footer actions are `Cancel` and `Save subscription`.
- All existing IDs, validation, backup and management behaviour are preserved.

### 5. Renewal calendar

- A printed-planner calendar: serif month title, square month navigation, uppercase weekday row, 7-column day grid with hairline row rules.
- Selected day is an ink square with paper text; today gets an accent rule; renewals use a small square marker, trials use sienna.
- Below the grid, the selected day's events are ledger rows with kind, service and amount.
- At 360 px the cells remain at least 44 px tall; no horizontal overflow.

### 6. Spending and budget

- Heading `Spending`, with the monthly total and a ruled category table.
- Budget editor is a compact inline form: amount, currency, save. The progress line is 2 px, not a pill.
- Category rows show name, amount, and a single-accent bar. Currency groups are separated by a rule; no exchange-rate assumption.
- Backup moves to Settings so this screen is about money, not account plumbing.

### 7. Settings

- A new `settingsView` reached from the masthead, with sections: Language, Backup & restore, Privacy, then the existing Google account and Device reminders panels where the platform exposes them.
- Existing panels keep their IDs (`language`, `googleAccountPanel`, `remindersPanel`, `backupTitle`, `exportBackup`, etc.) so handlers and privacy copy remain intact.
- Language select is labelled and uses the same paper field style. The privacy section states the local-first model in plain language.

### 8. Welcome / onboarding

- A quiet paper dialog: wordmark, one headline, one sentence, the privacy note, `Continue with Google`, and `Continue without an account`.
- No gradient, no illustration, no eyebrow shouting. The decision is the content.

## Interaction and state

- Hover is a rule-color change; active is a 1 px translate or background tint. No scale animations.
- Focus ring: 2 px accent outline with 2 px offset, visible on all controls.
- Reduced motion removes transitions and smooth scrolling.
- Due states use text (`In 2 days`, `Overdue`) plus color; color is never the only signal.
- Empty, loading-free, and error states keep the same typographic grammar.

## Responsive rules

- 360 px and 390 px: single column, 16–20 px page margins, 44 px minimum tap targets, fixed bottom tabs, dialogs with 16 px margins.
- 600–899 px: single column at a comfortable 640 px measure, horizontal tab row.
- 900 px+: 1120 px content width, statement spans, two-column overview, ledger columns, settings in two columns.
- Arabic: all spacing uses logical properties; date gutter and amounts swap sides; tab order follows RTL; Arabic headings use the Arabic system stack.

## Implementation notes

The final pass resolved the RTL and narrow-screen defects that were visible in the first screenshots:

- **RTL row names align to the reading start.** Latin service names use `dir="auto"` so their internal bidi stays correct, but their blocks previously resolved `text-align:start` against LTR and drifted to the far edge. `.upcoming-main` and `.item-main` now align right in RTL, keeping each name beside its date gutter or service mark.
- **RTL progress bars mirror.** Snapshot, category and budget fills use `margin-left:auto` in RTL so the proportion starts at the right edge.
- **Calendar chevrons are not double-mirrored.** The bidi algorithm already mirrors the guillemets in RTL. The old `transform:scaleX(-1)` cancelled that mirroring, so the right-hand Previous button pointed left. Removing the transform restores the expected direction while the right button still steps back a month.
- **Narrow dialog title fits.** At 360 px the editor title is 23 px so `Add subscription` stays on one line beside `Close`.
- **The mobile statement stacks.** Below 560 px the total, meta and Add action run in one column. Long currency formats such as `129,44 €` and long localized Add labels no longer wrap or crowd the total.
- **Budget feedback wraps in balance.** `.budget-status` and the snapshot feedback use `text-wrap:balance` so longer translations do not leave a single orphaned word on the last line.
- **The French tab label fits.** `navOverview` is `Aperçu` rather than `Vue d’ensemble`, keeping four tabs on one line at 360 px.
- **Budget currency field has room.** The 124 px second column keeps `Budget currency` on one line at 360 and 390 px, without squeezing the amount field.
- **Service picker label is sentence case.** The visual label above the search field is no longer a second tracked-out uppercase heading.
- **No gradients.** The dialog scroll edge uses the existing hairline rule, not a gradient; the theme test enforces this.

## Verification

Run from the repository root on `design/human-crafted-lopyra`:

```
npm test
npm run build:web
node scripts/a11y-audit.mjs
```

Results from this pass:

- `npm test`: 204 tests, 204 pass, 0 fail.
- `npm run build:web`: pass.
- `node scripts/a11y-audit.mjs`: all contrast checks pass. Dark theme: positive 8.88:1, accent 8.88:1, accent-ink 9.03:1, muted 6.60:1, warning 6.14:1 (all above 4.5:1).
- Browser evidence captured with headless Chromium over CDP at 360, 390 and 1280 widths; English and Arabic; light and dark. Screens: Overview (including desktop), Subscriptions, empty state, Calendar with a selected renewal, Spending, Settings, editor top/bottom, and the welcome dialog.
- A 72-composition CDP sweep (6 locales × 2 widths × 6 views) found zero horizontal overflow and no dialog wider than the viewport.
- The screenshots were inspected and the defects above were fixed before the final capture.
- No Android device, emulator or Play upload was run; no network calls, remote assets or new runtime dependencies were added.

## Screenshots

Synthetic records only; no device or Android screenshots are claimed.

| Before: rejected Pocket Atlas | After: The Ledger |
| --- | --- |
| ![Before, English, light, 390](evidence/before-overview-en-light-390.png) | ![After, English, light, 390](evidence/after-overview-en-light-390.png) |

| English dark, 390 | Arabic RTL, 390 |
| --- | --- |
| ![After, English, dark, 390](evidence/after-overview-en-dark-390.png) | ![After, Arabic, light, 390](evidence/after-overview-ar-light-390.png) |

| Before, English, light, 360 | After, English, light, 360 |
| --- | --- |
| ![Before, English, light, 360](evidence/before-overview-en-light-360.png) | ![After, English, light, 360](evidence/after-overview-en-light-360.png) |

| Arabic subscriptions, dark, 390 | Arabic calendar, light, 390 |
| --- | --- |
| ![Arabic subscriptions, dark, 390](evidence/after-subscriptions-ar-dark-390.png) | ![Arabic calendar, light, 390](evidence/after-calendar-ar-light-390.png) |

| Editor, English, light, 390 | Desktop, English, light, 1280 |
| --- | --- |
| ![Editor, English, light, 390](evidence/after-editor-en-light-390.png) | ![Desktop, English, light, 1280](evidence/after-overview-en-light-1280.png) |

## Evidence plan

- Before/after PNGs at 360 and 390 widths for English LTR and Arabic RTL, light and dark; desktop at 1280.
- Screens: Overview, Subscriptions, empty state, Calendar, Spending, Settings, editor, welcome.
- `npm test`, `npm run build:web`, `node scripts/a11y-audit.mjs`, plus the existing locale/RTL tests.
- New tests assert the ledger structure, token contrast, RTL logical properties, settings reachability, preserved functional IDs, absence of remote assets, RTL row alignment and mirrored progress fills.
- No claim of Android/device verification unless it is actually run.
