# Lopyra visual design brief: cosmic-glass finance dashboard

Status: **design direction only.** Not implemented in the 1.0.84 hardening branch. No competitor design, image, font, or asset was copied. The three short `pin.it` links supplied by the owner did not resolve in the research environment and were **not inspected**.

## Intent

Give Lopyra a premium, immersive dashboard without turning it into a heavy game. The feeling is “quiet depth”: layered glass surfaces, a soft cosmic field, and precise financial typography. The data stays readable first; atmosphere is secondary.

## Brand separation (non-negotiable)

- **Icon only:** Indigo/Plum gradient. It belongs to the launcher icon and icon-adjacent brand moments, not the app interface.
- **Interface:** Deep Teal, Mint, Warm Gold, with neutral ink/surface tokens.
- Do not apply the icon gradient to panels, buttons, charts, or navigation.
- Do not recolor the entire app in this brief. Any global token migration is a separate, screenshot-backed proposal.

## Visual language

### Surfaces

- Dark-first “cosmic glass”: near-black teal background with a subtle radial glow.
- Panels use translucent teal-tinted surfaces, a 1 px low-contrast edge, and a soft inner highlight.
- Depth comes from layered translucent planes, not heavy blur on every element.
- Light theme: pale mint/teal glass on a warm off-white field, with the same hierarchy.

### Color roles

- Deep Teal: primary structure and primary actions.
- Mint: positive/active accents and focus states.
- Warm Gold: attention, renewal proximity, and secondary emphasis.
- Destructive/cancel: use a distinct warm-red or gold-warning role, not the primary teal.
- Never use color alone to communicate state; pair with text and iconography.

### Typography

- Use the existing local/system font stack. No external font CDN.
- Financial totals: tight tracking, tabular numerals where available.
- Arabic: test with the system Arabic font; do not force Latin metrics or letter-spacing onto Arabic text.

### Motion

- Subtle entrance and state transitions only: opacity, small translate, gentle highlight.
- No continuous shader, particle field, video, or looping 3D render.
- Respect `prefers-reduced-motion: reduce`: disable transforms and non-essential transitions.
- Motion must never be the only signal that data changed.

## 3D/illustration constraints

- Static SVG or pre-rendered 3D stills authored for Lopyra.
- No copied competitor renders, stock imagery, or brand logos used as decoration.
- Keep total added image weight small; lazy-load only if it does not delay first paint.
- Low-end Android target: test on a modest device or emulator with reduced GPU capability.
- Provide a flat fallback when images fail or motion is reduced.

## Screen direction

### Overview

- One hero “monthly recurring spend” surface with a soft glass rim and a quiet cosmic field.
- Secondary cards for next renewal, active count, and budget posture.
- One primary action (add subscription). Avoid multiple competing glowing buttons.

### Subscription detail

- Service identity and amount first.
- Management actions are explicit text buttons:
  - Primary: “إدارة / تجديد” / “Manage / renew”.
  - Secondary: “إلغاء التجديد” / “Cancel renewal”.
- Show billing channel and a short note that the provider may require sign-in.
- Never imply the app cancelled anything. The user returns and confirms.

### Spending Snapshot

- Keep the existing Deep Teal/Mint/Warm Gold tokens scoped to the snapshot.
- Bars and totals remain legible without glass effects.
- Empty state uses a calm message, not a fake chart.

## Accessibility and RTL

- Minimum 44 × 44 px touch targets.
- Visible focus ring using Mint or Warm Gold with sufficient contrast.
- Logical CSS properties (`margin-inline`, `inset-inline`, `text-align: start/end`).
- Arabic RTL layout tested at 360 px width.
- Screen-reader labels for every icon-only or symbolic control.
- Contrast checked for body text, muted text, buttons, and status colors.
- No text baked into images.

## Performance budget

- No new JavaScript framework or animation library.
- CSS-only motion; static assets.
- Avoid large background videos and continuous `requestAnimationFrame` loops.
- Keep the initial visual payload small enough for a low-end Android device on a slow connection.
- Provide a reduced-effects mode automatically via `prefers-reduced-motion` and, if needed, a user setting.

## Acceptance evidence required

- 360 px Arabic RTL and English screenshots, light and dark.
- Overview, subscription detail with management buttons, and Spending Snapshot empty/one-item states.
- Reduced-motion screenshots or recording.
- Contrast results for text and controls.
- Low-end Android performance note (frame timing or a documented manual observation).
- Confirmation that no competitor asset, external font, CDN, or tracker was added.
