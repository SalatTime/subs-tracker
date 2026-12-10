# M5 accessibility and visual contract — Lopyra 1.0.84

Status: **automated checks pass with zero tracked findings; headless-browser visual checks pass; on-device validation remains owner-gated.**

This document covers the code-side portion of milestone **M5 (RTL, accessibility and visual QA)** that can be proven without a phone. The current visual direction is **The Ledger** on `design/human-crafted-lopyra` (draft PR against `feat/orbit-finance-ui`). The audit runs against that shell, and the layout was rendered in a headless browser at 1280 px, 390 px and 360 px in light, dark and Arabic RTL. Real-device acceptance in `docs/lopyra-1.0.84-completion-roadmap.md` stays open.

## Scope and constraints

The audit is static and offline. It reads `index.html`, `src/app.mjs`, `sw.js` and `src/i18n/messages.mjs`, and it asserts:

- the six user-facing locales stay `en, ar, fr, es, de, pt`;
- Arabic is the only RTL locale;
- reduced-motion, visible focus, 360 px narrow-viewport media and labelled form controls are present;
- progress bars expose value semantics and a runtime accessible name;
- new-tab links are `rel="noopener"` safe;
- the shipped shell makes no external asset, font, CDN or tracker request.

No dependency, network call, external font/asset, analytics or storage-key change was introduced. The candidate branch originally left `index.html` and `src/app.mjs` untouched because the visual work owned them; this redesign now carries the full shell and app composition while preserving the existing storage keys, backup format, management links and notification behaviour.

## Automated checks

| Check | What it proves | Result |
| --- | --- | --- |
| `html-lang` | root `<html>` declares `lang` | pass |
| `viewport-device-width` | viewport includes `width=device-width` | pass |
| `focus-visible` | interactive focus outline exists | pass |
| `reduced-motion` | `prefers-reduced-motion: reduce` rule exists | pass |
| `narrow-viewport-media` | a `max-width` media query covers 360 px | pass (`max-width:380px`) |
| `no-external-assets` | no remote script/link/img/font/CDN/tracker | pass |
| `form-controls-labelled` | every visible `input`/`select` has a label or `aria-label` | pass |
| `progressbar-semantics` | both progress bars carry `aria-valuemin/max/now` | pass |
| `progressbar-runtime-name` | `app.mjs` sets `aria-valuenow` and `aria-label` | pass |
| `target-blank-safe` | `target="_blank"` links use `noopener` | pass |
| `six-locales` | exactly `en, ar, fr, es, de, pt` | pass |
| `arabic-rtl` | `ar` is RTL, the rest LTR | pass |

## Contrast (The Ledger palette)

Measured from the effective `:root` tokens in `index.html` for light and dark. AA for normal text is 4.5:1; the hard non-text floor is 3:1. Ratios are compared **unrounded**; the CLI prints two decimals.

| Theme | Pair | Ratio | Verdict |
| --- | --- | --- | --- |
| light | ink on bg / surface | 14.75 / 15.83 | pass |
| light | muted on surface / bg / surface-soft | 5.93 / 5.53 / 5.10 | pass |
| light | warning on surface / warning-soft | 5.91 / 5.04 | pass |
| light | positive on surface | 6.00 | pass |
| light | accent on surface / accent-ink on accent | 7.45 / 7.45 | pass |
| dark | ink on bg / surface | 14.77 / 13.53 | pass |
| dark | muted on surface / bg / surface-soft | 7.44 / 8.13 / 6.60 | pass |
| dark | warning on surface / warning-soft | 7.59 / 6.14 | pass |
| dark | positive / accent on surface | 8.88 / 8.88 | pass |
| dark | accent-ink on accent | 9.03 | pass |

The former findings are closed: `muted` on `surface-soft` is 5.10:1 (light `--muted:#5E6258`) and `warning` on `warning-soft` is 5.04:1 (light `--warning:#9A4A1E`). The editor dialog carries `aria-labelledby="formTitle"`, closing the dialog-name finding. `KNOWN_FINDINGS` is empty, so any new finding fails CI.

### Theme-token resolution

The audit resolves the effective CSS cascade rather than the first `:root` block: later `:root` declarations win in document order, and in dark mode every `:root` declaration applies (dark media overrides included). This matters because a redesign may append an overriding `:root` after the original palette; a first-block parser would keep reporting the shadowed tokens and hide real contrast regressions. `tests/accessibility.test.mjs` covers both cases. Verified on the current file: the audit measures The Ledger palette, not a shadowed earlier token set. A regression test also pins a 4.1197:1 boundary value as a failure, so two-decimal rounding cannot mask a sub-AA ratio.

## Headless visual verification (this branch)

The built app (`npm run build:web`) was served locally and rendered in a headless browser with seeded synthetic records (Netflix, Spotify, iCloud+, Adobe Creative Cloud, Notion, PlayStation Plus with a trial ending, ChatGPT Plus). Verified visually:

- the statement block: monthly recurring spend as the single hero figure, subscription count and next renewal beneath it;
- the date-gutter renewal ledger with text due states (`in 2 days`, `tomorrow`, `overdue`) rather than color-only pills;
- the subscription ledger, the composed zero-state, and the add/edit dialog with Service, Billing, Renewal and Management sections;
- the printed-planner calendar with selected-day events, the budget/category breakdown, and the new Settings screen (language, backup, privacy, plus the existing Google and reminder panels when the platform exposes them);
- light and dark themes at 1280 px, 390 px and 360 px;
- Arabic RTL: masthead, statement, date gutter, ledger columns, calendar, dialog and bottom tabs mirror with logical properties; the page reports no horizontal overflow at 360 or 390 px.

The 360 px, dark and Arabic states were rendered from the built `www/` output with a throwaway CDP harness. Screenshots are conversation/PR evidence, not repository files.

## Still blocked — device (NOT TESTED)

These require a phone or emulator and remain owner-gated. They are **not** claimed as passed:

- physical-device rendering, real touch-target sizes and spacing;
- on-device RTL mirroring and Arabic font shaping;
- keyboard/focus traversal and screen-reader announcement order on device;
- rendered contrast on the target display;
- Android build/install and Play Console gates.

## How to run

```bash
node scripts/a11y-audit.mjs          # human-readable report; exit 1 on a hard regression
node --test tests/accessibility.test.mjs
```

`npm test` also runs the regression test, so CI enforces it on every push and pull request.
