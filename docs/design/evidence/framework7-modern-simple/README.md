# Framework7 modern/simple visual evidence

Tested code SHA: `4f6d1b1` (`ux/lopyra-framework7-modern-simple`). Visual harness: `180002d`.

## Artifacts

- `f7-final-qa-report.json` — full machine-readable Chromium/CDP report, including per-scenario measurements, contrast checks and regression probes.
- `f7-final-summary.json` — compact counts and gate results.
- `f7-final-contact-sheet.png` — 20 representative screens across both locales, widths, themes, six-week month grids, modal states and offline reload.
- `f7-final-*.png` — 71 full-resolution screenshots, including eight six-week calendar cases and the offline Home reload.

## Matrix

68 scenarios:

- 48 primary views: 2 locales (EN, AR RTL) × 2 widths (360, 390) × 2 themes (light, dark) × 6 views (Home, Subscriptions, Calendar, Activity, Settings, Add/Edit).
- 8 six-week Calendar month grids: 2 locales × 2 widths × 2 themes, each advanced to a month with 42 cells.
- 8 empty-Home scenarios: 2 locales × 2 widths × 2 themes.
- 4 remaining open-state scenarios: Activity budget, Home totals, Add/Edit advanced options and subscription search/edit.

## Results on `4f6d1b1`

- `npm ci` — exit 0.
- `npm test` — 293 passed, 0 failed.
- `npm run build:web` — exit 0 (`Copied and bundled Lopyra PWA files into www/`).
- `npm audit --package-lock-only --audit-level=high` — 0 vulnerabilities.
- `node scripts/a11y-audit.mjs` — 44 PASS, 0 FAIL.
- `node scripts/verify-auth-plugin-patch.mjs` — exit 0, `capacitor-auth-manager@3.2.2` patch verified.
- Syntax checks — `src/app.mjs`, `src/ui/*.mjs`, `scripts/visual-qa.mjs` exit 0.
- `node scripts/visual-qa.mjs` — 68/68 scenarios passed, 0 problems, 71 screenshots.
- Service worker install/offline reload — `installed: true`, `activated`, `controlled: true`, Home rendered with the network disabled.
- PWA precache — every `sw.js` URL exists in `www/`, including esbuild's generated `www/app.css` and bundled `icon-192.png` / `icon-512.png`.

## Calendar containment and navigation fix

The custom month UI had two collisions with Framework7's bundled Calendar CSS:

1. `.calendar-sheet` set the card to `height: calc(var(--f7-calendar-height) + safe-area)`, so a sixth week overflowed. The card is now `.calendar-month-card` with natural height.
2. `.calendar-month` is an unscoped Framework7 rule (`position:absolute; width:100%; height:100%; top:0; left:0`). The month heading therefore covered the whole card and intercepted pointer events on the previous/next arrows. It is now `.calendar-month-label` / `#calendarMonthLabel`, with normal static flow.

Visual QA now fails if the grid bottom exceeds the card bottom, if a weekday cell overflows, if the card is outside the viewport, if the month label is absolute or card-sized, if either arrow is intercepted, or if a real mouse click does not move the month forward and back.

## Calendar navigation probe

The probe uses CDP `Input.dispatchMouseEvent` at the arrow centres, not `element.click()`, so an overlay would fail it. All eight EN/AR × 360/390 × light/dark cases pass:

- start `2026-12`; real next click → `2027-01`; real previous click → `2026-12`
- month text changes on next and restores on previous
- `document.elementFromPoint()` at both arrow centres resolves inside the button
- `#calendarMonthLabel` computes `position: static`
- label box is 156×29 px at AR 360, 178×29 px at 390; EN 360 wraps to 156×59 px, still far smaller than the 298×437 / 320×422 card
- card and all six rows stay inside the 800/844 px viewport

## Weekday accessibility

`#calendarWeekdays` is `role="row"`; each visible header is `role="columnheader"` with the compact label inside `aria-hidden="true"` and the full weekday in `aria-label` plus `title`. Chromium's CDP AX tree exposes seven unignored column headers:

- EN: `Monday`, `Tuesday`, `Wednesday`, `Thursday`, `Friday`, `Saturday`, `Sunday`
- AR: `الاثنين`, `الثلاثاء`, `الأربعاء`, `الخميس`, `الجمعة`, `السبت`, `الأحد`

Visible labels stay compact and Monday-first (`Mon…` / `إثن، ثلا، أرب، خمي، جمع، سبت، أحد`). All six locale maps keep identical keys at 246.

## Regression evidence

- Nested Escape: `dialogA11y.delete.afterEscape` has `open: false`, `editorOpen: true`, `historyPushed: true`, focus on `#deleteSubscription` inside the open sheet. Escape is intercepted at `window` capture before Framework7's document listeners.
- Focus: delete Cancel restores `#deleteSubscription` inside the sheet; delete OK restores the visible `#navSubscriptionsTab` outside the closed editor; backup Cancel and OK both restore `#chooseBackup`.
- Dialog semantics: `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby` → `.dialog-title`, `aria-describedby` → `.dialog-text`; Tab/Shift+Tab wrap within the two buttons.
- Backup-import XSS: `dialogXss.importedVia` is `backup`; the hostile name is literal text, `imgCount: 0`, `window.__xss` unset.
- Live region: toast copy for subscription save, delete, budget save and backup restore is mirrored into `#liveStatus` (`role="status"`, `aria-live="polite"`).
- Calendar navigation: `calendarNav` records eight real-click probes; every `afterNext` is `2027-01` and every `afterPrev` is `2026-12`, with `nextHit` and `prevHit` true.
- Calendar geometry: `calendar` records card top/bottom, grid bottom, zero weekday overflow, and six rows for every locale/width/theme.

## Limitations

- No directly accessible Figma URL exists in this repository or its design docs, so this work follows the documented customer-simple evidence and Framework7 v9.4 patterns.
- No physical Android device was attached, so no physical-device pass is claimed. APK output depends on the local Android toolchain.
