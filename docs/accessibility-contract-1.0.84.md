# M5 accessibility and visual contract — Lopyra 1.0.84

Status: **automated, headless checks added; device/visual validation remains blocked.**

This document covers the code-side portion of milestone **M5 (RTL, accessibility and visual QA)** that can be proven without a phone. The visual/device acceptance in `docs/lopyra-1.0.84-completion-roadmap.md` stays open and owner-gated.

## Scope and constraints

The audit is static and offline. It reads `index.html`, `src/app.mjs`, `sw.js` and `src/i18n/messages.mjs`, and it asserts:

- the six user-facing locales stay `en, ar, fr, es, de, pt`;
- Arabic is the only RTL locale;
- reduced-motion, visible focus, 360 px narrow-viewport media and labelled form controls are present;
- progress bars expose value semantics and a runtime accessible name;
- new-tab links are `rel="noopener"` safe;
- the shipped shell makes no external asset, font, CDN or tracker request.

No dependency, network call, external font/asset, analytics or storage-key change was introduced. `index.html` and `src/app.mjs` are **not** edited here because the in-flight Orbit Finance work (PR #10 brief, PR #12 implementation) owns those files; this change adds only new files so it cannot conflict with that branch.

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

## Contrast findings (current candidate palette)

Measured from the `:root` tokens in `index.html`. AA for normal text is 4.5:1; the hard non-text floor is 3:1.

| Theme | Foreground on background | Ratio | Verdict |
| --- | --- | --- | --- |
| light | ink on bg / surface | 15.06 / 16.20 | pass |
| light | muted on surface / bg | 5.09 / 4.73 | pass |
| light | warning, positive, accent on surface | 4.96 / 5.07 / 8.50 | pass |
| light | accent-ink on accent | 8.50 | pass |
| light | muted on surface-soft | 4.47 | **tracked finding (< 4.5)** |
| light | warning on warning-soft | 4.47 | **tracked finding (< 4.5)** |
| dark | all tracked pairs | 6.61 – 16.92 | pass |

The two light soft-background pairs carry normal-size text (`.notice` 13 px, `.due-pill.soon/.overdue` 10 px, and muted copy on `--surface-soft`), so 4.5:1 applies. They are reported as tracked findings rather than hard failures so the in-flight redesign can close them without blocking CI.

Note for the Orbit Finance branch: the PR #12 palette would move `warning`/`warning-soft` to **4.50:1** (resolved) but `muted`/`surface-soft` to **4.29:1** (still below AA). Keep the muted-on-surface-soft finding open unless that token changes.

### Theme-token resolution

The audit resolves the effective CSS cascade rather than the first `:root` block: later `:root` declarations win in document order, and in dark mode every `:root` declaration applies (dark media overrides included). This matters because a redesign may append an overriding `:root` after the original palette; a first-block parser would keep reporting the shadowed tokens and hide real contrast regressions. `tests/accessibility.test.mjs` covers both cases. Verified on the current file: the audit output is unchanged, and on a simulated PR #12 override it reports the new `muted`/`surface-soft` at 4.29:1 instead of the stale 4.47:1.

## Still blocked — device/visual (NOT TESTED)

These require a phone or emulator and remain owner-gated. They are **not** claimed as passed:

- 360 px visual layout in Arabic (RTL) and English (LTR), light and dark;
- on-device RTL mirroring of the icon, due pills and dialog layout;
- real touch-target sizes and spacing on a physical display;
- keyboard/focus traversal and screen-reader announcement order on device;
- rendered contrast on the target display;
- screenshots for the release evidence pack.

## How to run

```bash
node scripts/a11y-audit.mjs          # human-readable report; exit 1 on a hard regression
node --test tests/accessibility.test.mjs
```

`npm test` also runs the regression test, so CI enforces it on every push and pull request.
