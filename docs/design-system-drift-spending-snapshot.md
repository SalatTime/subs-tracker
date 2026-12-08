# Design-system drift: Spending Snapshot vs global theme

Status: **documented, not fixed in the 1.0.84 hardening branch.**

## Observation

- `BRAND.md` separates the app icon's indigo/plum gradient from the interface palette: Deep Teal, Mint, and Warm Gold.
- The global CSS root and the Android/web `theme-color` still use the older Indigo/Lavender palette.
- PR #7 (`feature/ui-spending-snapshot`) introduces Deep Teal/Mint/Warm Gold tokens scoped to the new Spending Snapshot component. It does not migrate the rest of the interface.
- Result: the snapshot can look correct while the surrounding shell still uses the older palette. This is design-system drift, not a bug in the snapshot logic.

## Decision for this hardening task

Use **option (b): staged migration**. Do not recolor all screens inside the 1.0.84 release-hardening branch.

Reasons:

- A global palette change touches every screen and both light/dark themes; it needs its own visual regression and contrast evidence.
- The release is already blocked on P0 auth, backup, privacy, reminders, and Play gates.
- PR #7 is UI-only and can ship with scoped tokens without forcing a global redesign.
- A blind global recolor would make the release diff harder to review and could regress contrast or RTL layouts.

## Proposed follow-up (separate PR, not this one)

1. Publish the token mapping: old Indigo/Lavender values → Deep Teal/Mint/Warm Gold values, including light/dark and RTL.
2. Apply tokens at the theme root only after screenshots of every top-level screen are captured at 360 px in Arabic RTL and English, light and dark.
3. Add contrast tests for body text, muted text, primary buttons, destructive actions, and status colors against WCAG AA.
4. Migrate one screen group at a time; keep the old tokens available until the last group is migrated.
5. Update `theme-color`, Android system bars, splash/icon backgrounds, and store screenshots in the same PR.
6. Remove the old palette only after the new palette is verified on device.

## Avatar privacy note

`index.html` renders the Google profile image with `referrerpolicy="no-referrer"`. The image URL is remote and may contact Google when displayed. Privacy copy now discloses that Google sign-in/profile/avatar may contact Google.

If a future release wants to avoid the remote image entirely, add an explicit “hide remote avatar” preference that keeps name/email metadata local and renders initials instead. Do not silently remove the avatar or rename existing storage keys. That preference is not implemented in this hardening branch.

## Acceptance for the follow-up

- 360 px Arabic RTL and English screenshots, light and dark, for every migrated screen.
- Empty and one-item Spending Snapshot states included.
- Contrast results recorded.
- No unrelated component redesign in the migration PR.
- Device verification on the Samsung A15 or a dedicated QA device.
