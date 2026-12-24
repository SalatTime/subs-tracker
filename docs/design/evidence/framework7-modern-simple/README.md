# Framework7 modern/simple visual evidence

Tested code SHA: `beaf364` (`ux/lopyra-framework7-modern-simple`).

## Artifacts

- `f7-final-qa-report.json` — full machine-readable Chromium/CDP report, including per-scenario measurements, contrast checks and regression probes.
- `f7-final-summary.json` — compact counts and gate results.
- `f7-final-contact-sheet.png` — 14 representative screens across both locales, widths, themes, six-week month grids, modal states and offline reload.
- `f7-final-*.png` — 71 full-resolution screenshots, including eight six-week calendar cases and the offline Home reload.

## Matrix

68 scenarios:

- 48 primary views: 2 locales (EN, AR RTL) × 2 widths (360, 390) × 2 themes (light, dark) × 6 views (Home, Subscriptions, Calendar, Activity, Settings, Add/Edit).
- 8 six-week Calendar month grids: 2 locales × 2 widths × 2 themes, each advanced to a month with 42 cells.
- 8 empty-Home scenarios: 2 locales × 2 widths × 2 themes.
- 4 remaining open-state scenarios: Activity budget, Home totals, Add/Edit advanced options and subscription search/edit.

## Results on `beaf364`

- `npm ci` — exit 0.
- `npm test` — 291 passed, 0 failed.
- `npm run build:web` — exit 0 (`Copied and bundled Lopyra PWA files into www/`).
- `npm audit --package-lock-only --audit-level=high` — 0 vulnerabilities.
- `node scripts/a11y-audit.mjs` — 44 PASS, 0 FAIL.
- `node scripts/verify-auth-plugin-patch.mjs` — exit 0, `capacitor-auth-manager@3.2.2` patch verified.
- Syntax checks — `src/app.mjs`, `src/ui/*.mjs`, `scripts/visual-qa.mjs` exit 0.
- `node scripts/visual-qa.mjs` — 68/68 scenarios passed, 0 problems, 71 screenshots.
- Service worker install/offline reload — `installed: true`, `activated`, `controlled: true`, Home rendered with the network disabled.
- PWA precache — every `sw.js` URL exists in `www/`, including esbuild's generated `www/app.css` and bundled `icon-192.png` / `icon-512.png`.

## Calendar containment fix

The custom month card originally used Framework7's reserved `.calendar-sheet` class. Framework7's bundled Calendar CSS set that element to `height: calc(var(--f7-calendar-height) + safe-area)`, so a sixth week overflowed the card. The card is now `.calendar-month-card`, with no fixed height, and its six rows grow inside the card. Arabic weekday headings use compact labels (`اثن`, `ثلا`, `أرب`, `خمي`, `جمع`, `سبت`, `أحد`) with full names on `aria-label`; Chromium's `weekday: "short"` returned full Arabic words and overflowed the 35 px cells.

Visual QA now fails if `calendarGridRect.bottom > calendarCardRect.bottom + 1`, if a weekday label's `scrollWidth > clientWidth + 1`, or if a requested six-week month does not render six rows.

## Regression evidence

- Nested Escape: `dialogA11y.delete.afterEscape` has `open: false`, `editorOpen: true`, `historyPushed: true`, focus on `#deleteSubscription` inside the open sheet. Escape is intercepted at `window` capture before Framework7's document listeners.
- Focus: delete Cancel restores `#deleteSubscription` inside the sheet; delete OK restores the visible `#navSubscriptionsTab` outside the closed editor; backup Cancel and OK both restore `#chooseBackup`.
- Dialog semantics: `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby` → `.dialog-title`, `aria-describedby` → `.dialog-text`; Tab/Shift+Tab wrap within the two buttons.
- Backup-import XSS: `dialogXss.importedVia` is `backup`; the hostile name is literal text, `imgCount: 0`, `window.__xss` unset.
- Live region: toast copy for subscription save, delete, budget save and backup restore is mirrored into `#liveStatus` (`role="status"`, `aria-live="polite"`).

## Limitations

- No directly accessible Figma URL exists in this repository or its design docs, so this work follows the documented customer-simple evidence and Framework7 v9.4 patterns.
- No physical Android device was attached, so no physical-device pass is claimed. APK output depends on the local Android toolchain.
