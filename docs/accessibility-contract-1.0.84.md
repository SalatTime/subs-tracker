# M5 accessibility and visual contract — Lopyra 1.0.84

Status: **automated checks pass with zero tracked findings; headless-browser visual checks pass; on-device validation remains owner-gated.**

This document covers the code-side portion of milestone **M5 (RTL, accessibility and visual QA)** that can be proven without a phone. On the Orbit Finance + Renewal Radar branch (`feat/orbit-finance-ui`, PR #12) the audit also runs against the redesigned shell, and the layout was rendered in a headless browser at desktop and 360 px in light, dark and Arabic RTL. Real-device acceptance in `docs/lopyra-1.0.84-completion-roadmap.md` stays open.

## Scope and constraints

The audit is static and offline. It reads `index.html`, `src/app.mjs`, `sw.js` and `src/i18n/messages.mjs`, and it asserts:

- the six user-facing locales stay `en, ar, fr, es, de, pt`;
- Arabic is the only RTL locale;
- reduced-motion, visible focus, 360 px narrow-viewport media and labelled form controls are present;
- progress bars expose value semantics and a runtime accessible name;
- new-tab links are `rel="noopener"` safe;
- the shipped shell makes no external asset, font, CDN or tracker request.

No dependency, network call, external font/asset, analytics or storage-key change was introduced. The candidate branch originally left `index.html` and `src/app.mjs` untouched because the Orbit Finance work owned them; PR #12 now carries the approved Hybrid A+B implementation, and this branch merges the audit into it.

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

## Contrast (Orbit Finance palette)

Measured from the effective `:root` tokens in `index.html` for light and dark. AA for normal text is 4.5:1; the hard non-text floor is 3:1. Ratios are compared **unrounded**; the CLI prints two decimals.

| Theme | Pair | Ratio | Verdict |
| --- | --- | --- | --- |
| light | ink on bg / surface | 12.88 / 14.12 | pass |
| light | muted on surface / bg / surface-soft | 5.76 / 5.25 / 4.96 | pass |
| light | warning on surface / warning-soft | 5.19 / 4.71 | pass |
| light | positive on surface | 4.97 | pass |
| light | accent on surface / accent-ink on accent | 4.97 / 4.92 | pass |
| dark | all tracked pairs | 6.61 – 16.25 | pass |

The former findings are closed: `muted` on `surface-soft` is 4.96:1 (light `--muted:#4f6a6d`) and `warning` on `warning-soft` is 4.71:1 (light `--warning:#96610e`). The editor dialog now carries `aria-labelledby="formTitle"`, closing the dialog-name finding. `KNOWN_FINDINGS` is empty, so any new finding fails CI.

### Theme-token resolution

The audit resolves the effective CSS cascade rather than the first `:root` block: later `:root` declarations win in document order, and in dark mode every `:root` declaration applies (dark media overrides included). This matters because a redesign may append an overriding `:root` after the original palette; a first-block parser would keep reporting the shadowed tokens and hide real contrast regressions. `tests/accessibility.test.mjs` covers both cases. Verified on the current file: the audit measures the Orbit palette, not the shadowed original tokens. A regression test also pins a 4.4962:1 boundary value as a failure, so two-decimal rounding cannot mask a sub-AA ratio.

## Headless visual verification (this branch)

The built app (`npm run build:web`) was served locally and rendered in a headless browser with seeded demo records (Netflix, Spotify, Adobe, Notion overdue, iCloud+, Duolingo trial ending). Verified visually:

- dashboard Orbit hero with four live service chips and the monthly total;
- Renewal Radar: 30-day horizon, urgency dots, Today/+7/+30 scale, overdue/soon pills, trial-ending flag;
- subscription list cards, bottom navigation, and the add/edit dialog with its teal focus ring;
- light and dark themes at desktop and 360 px, including the dark radar and dark dialog;
- Arabic RTL: header, nav, hero chips, stats, radar scale and dots all mirror; the hero total stays on one line after `white-space:nowrap` and a smaller clamp; the add/edit dialog, renewal calendar and spending insights also mirror correctly.

The 360 px and forced-dark pages were throwaway harnesses under `www/` (git-ignored) and are not committed. Screenshots are conversation evidence, not repository files.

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
