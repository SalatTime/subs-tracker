# Lopyra — brand system

**Product:** personal subscription and recurring-payment manager
**Home-screen name:** Lopyra
**Brand line:** Subscriptions, in rhythm.

## Naming recommendation

Keep **Lopyra** as the permanent brand and Android launcher label. It is short and distinctive in spelling. Do not append generic category words to the name shown under the icon.

Use a descriptive store title where search context is useful:

- **Google Play title:** Lopyra: Subscriptions & Bills (29 characters)
- **App Store name:** Lopyra
- **App Store subtitle:** Subscriptions & Bills (21 characters)
- **Store short description:** Track subscriptions, recurring bills, free trials, budgets and renewal dates.

This keeps the brand memorable while making the product category clear. The name has not received formal trademark, domain, or app-store clearance; check relevant registers before a public commercial launch.

## Symbol

The icon is a warm-ivory payment card on an orange field, with a near-black magnetic stripe, dollar mark and recurring-payment arrow. The card and the recurring-payment mark remain the primary silhouette.

## Icon background

Use a full-bleed **orange `#F55C14`** field. Do not add an outer border, baked corner mask, or external shadow to the master icon. Android and Google Play apply the launcher mask. The same orange is the Android adaptive-icon background; the transparent card is the foreground.

## App interface palette

One accent, one ink, one warm surface. Orange is the only accent hue in the app interface; black and ivory carry every surface, divider and secondary label.

| Token | Light | Dark | Use |
|---|---|---|---|
| Page | `#FAF5EB` ivory | `#131313` black | Page background |
| Surface | `#FFFCF6` | `#1C1C1C` | Cards, dialogs, fields |
| Soft surface | `#F2EBDC` | `#262626` | Hover and quiet fills |
| Ink | `#131313` | `#FAF5EB` | Primary text |
| Muted ink | `#5C564E` | `#BDB5A8` | Secondary text |
| Rule | `#E4DBC8` | `#33302B` | Dividers |
| Strong rule | `#C9BEA8` | `#4E4941` | Section and field borders |
| Accent | `#F55C14` | `#F55C14` | Primary buttons, fills, marks |
| Accent text | `#B03D08` | `#FF8A4C` | Orange text and links |
| On accent | `#131313` | `#131313` | Text on orange fills |
| Accent soft | `#FDE7D9` | `#3A2115` | Selected and hover states |
| Positive | `#2E2A24` | `#FAF5EB` | Positive states |
| Warning / due | `#B03D08` | `#FF8A4C` | Due soon, overdue, notices |

All shipped text pairs meet WCAG AA (4.5:1) in both themes. `scripts/a11y-audit.mjs` measures them. Orange fills use near-black text (`#131313`, 5.7:1); orange text uses the darker `#B03D08` in light mode and the lighter `#FF8A4C` in dark mode.

### Type

- Display and UI: `ui-rounded, "SF Pro Rounded", "Segoe UI Variable", "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif`
- Arabic headings switch to the system Arabic sans stack.
- Nunito Sans is the design reference for the rounded, friendly tone. The shipped shell uses the system rounded stack so the app makes no font requests and works offline.
- Figures use `font-variant-numeric: tabular-nums`.

## Icon production rules

- `icon.svg` is the full-bleed 512 × 512 master. Its artwork is intentionally square; do not bake rounded corners into it.
- `icon-foreground.svg` is derived from the same master artwork and scaled to 88% to stay within Android's centered 66 × 66 safe area on the 108 × 108 adaptive canvas.
- `icon-background.svg` supplies the solid orange adaptive background layer.
- `icon-monochrome.svg` is generated from the master foreground: the card is filled and the dollar and recurring-payment marks are punched out with a luminance mask for Android themed icons.
- `logo.svg` pairs the symbol with the Lopyra wordmark.
- `scripts/make-icons.mjs` renders the master, adaptive layers, monochrome artwork, 192/512 px PWA icons, splash artwork and 512 px Google Play artwork from the SVG sources.

Keep one consistent symbol and orange field across Android, PWA, store artwork, splash screen and promotional materials. Service monograms keep their own brand colours inside the app; those marks identify a service and are not app-level accents.
