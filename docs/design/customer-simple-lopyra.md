# Lopyra — Customer Simple

Status: implementation notes for `ux/lopyra-customer-simple`
Target: draft PR against `integration/lopyra-ui-auth`
Author: OpenHands UX pass, on behalf of the owner

## Problem with the previous pass

The black-and-yellow redesign was coherent but still asked a first-time, non-technical customer to do too much work before they got an answer:

- Four primary destinations (Home, Subscriptions, Calendar, Activity) split attention. Activity is a record, not a destination.
- Home led with a monthly total, category cards, a spending snapshot and a budget bar before saying what was actually due next.
- The add dialog opened with a service directory, then category, trial and purchase-channel controls in one continuous form.
- Calendar opened on a month grid that a novice has to decode before seeing any payment.
- The audited Productivity tile used an override (`:nth-child(3){background:#282720;color:#fff}`) that made its text unreadable on the light panel.

## Direction

**One question on arrival: what do I pay next, and when?**

The first viewport answers it with a single statement, then offers the next three due items and one obvious action. Everything else — categories, budget, spending detail — survives behind one disclosure labelled in plain words. Nothing was deleted.

## What changed

### Navigation

- The dock is three destinations: Home, Subscriptions, Calendar. Each tab is a 54 px target inside a 68 px black dock that respects the bottom safe area.
- Settings is a 44 px gear/account button in the top-right masthead, highlighted with `aria-current="page"` while Settings is open.
- Activity is reached from a "Recent activity" row on Home (and stays linked from the budget disclosure). The `insights` view keeps its ID, renderers and `data-view` route, so no screen became unreachable.

### Home

- Statement hero: `Next payment`, the amount, the service name, the relative due state ("in 2 days") and the exact date. Monthly total and subscription count are demoted to a single meta line.
- `Coming up` lists exactly the next three payments, with `View all` linking to Subscriptions.
- One add action (`Add subscription`) fills the width of the hero.
- Zero subscriptions: Home renders one sentence and one dominant black-on-ivory `Add your first subscription` button. No empty charts, no empty totals, no blank cards.
- `More about your spending` collapses category shortcuts and the monthly snapshot/budget panel. Both keep their IDs, handlers and data.

### Subscriptions

- A plain ledger: service icon and name, interval and next date, amount and relative due state. One `Add` action in the page head, search that stays a single quiet field, filter bar only when a category is active.

### Calendar

- Opens on `Upcoming payments`: a 60-day agenda grouped by day, each day labelled with weekday, date and "in N days", each row showing the service, its interval (or "Free trial ends") and the amount.
- The month grid moved into a `Month view` disclosure with the same `calendarGrid`, `calendarEvents`, prev/next controls.

### Add / edit

- `Choose a service` leads with the custom entry ("Other service — Type the name"), then local app icons. Picking an app only fills the name.
- Required fields are visible: service name, amount, currency, interval, next payment date.
- `More options` collapses category, free-trial end, purchase channel and the manage/cancel links. Editing a record that already uses those fields opens the disclosure automatically.
- No new fields, no removed fields, same validation and save path.

### Copy

Visible labels use ordinary language in all six locales: `Home`, `Subscriptions`, `Calendar`, `Next payment`, `a month`, `Coming up`, `Recent activity`, `More about your spending`, `Upcoming payments`, `Month view`, `More options`, `How often you pay`, `Next payment date`, `Where you pay`, `Budget and categories`. Arabic strings are rewritten rather than transliterated, and RTL was verified by screenshot.

### Contrast fix

Category tiles now use `--surface` / `--ink` / `--muted` tokens instead of a dark `nth-child` override, so the Productivity tile is legible in light and dark themes. The measured text on every tile passes.

## Evidence

`docs/design/evidence/customer-simple/` holds `before-*` and `after-*` Chromium screenshots at 360x800 and 390x844 for EN and AR across Home, Subscriptions, Calendar, Activity, Settings and the editor, plus dark theme, zero-subscription Home, and disclosure-open states. `after-qa-report.json` records overflow, dock size, tab targets, settings target and the contrast scan for each capture, plus a runtime flow check on the empty Home: the CTA opens the editor, the custom entry leads the picker, and picking an app fills the service name.

Automated checks:

- `npm test` — 255 passing, including `tests/customer-simple-ux.test.mjs`, which pins the three-tab dock, the three-item Home list, the empty Home, the disclosures, the agenda-first calendar and the six-locale copy.
- `node scripts/a11y-audit.mjs` — all checks pass.
- `node scripts/visual-qa.mjs` — 0 problems: no horizontal overflow at 360/390, 3 dock tabs of 54 px, 44 px settings target, no contrast failure across 30 captures, and the editor keeps the focused field visible with a 500 px visual viewport (keyboard open).

## Known limitations

- No physical Android device was available, so Capacitor behaviour is verified only through the existing tests and the web build.
- The dock is `position: fixed`; on very short landscape viewports it overlays content, which is why `main` keeps bottom padding.
- Category tiles drop to one column below 560 px to avoid mid-word breaking of long category names.
