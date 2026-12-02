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

The icon is a centered white payment card with a recurring-payment arrow and dollar mark overlapping its lower-right corner. Four small service cues (Facebook, YouTube, Netflix and Spotify) peek over the card's top edge to communicate the subscription category. They are secondary accents; the card and recurring-payment mark remain the primary silhouette. These marks are illustrative category cues and do not imply sponsorship, endorsement or payment integration with those services.

## Icon background

Use a restrained, full-bleed indigo-to-plum gradient. The four corner colors are:

| Corner | Hex |
|---|---|
| Top left | #282056 |
| Top right | #33214F |
| Bottom left | #322858 |
| Bottom right | #694991 |

Do not add an outer border, baked corner mask, or external shadow to the master icon. Android and Google Play apply the launcher mask. The same gradient is the Android adaptive-icon background; the transparent symbol is the foreground.

## App interface palette

The application's UI intentionally retains its deep-teal and mint accents. The icon background is a separate brand surface and must not recolor the app's cards, charts, buttons or page backgrounds.

| Token | Hex | Use |
|---|---|---|
| Deep Teal | #062E34 | App UI/system bars and dark theme anchor |
| Bright Mint | #27E4C5 | App UI highlight |
| Mint Highlight | #8BFFE9 | Small UI highlights |
| Warm Gold | #FFC13B | Existing visual accent |
| Deep Gold | #C97814 | Existing visual accent |
| Light Surface | #F1F6F4 | Light theme background |
| Dark Surface | #071A1E | Dark theme background |
| Light Accent | #087D71 | Light theme primary buttons |
| Dark Accent | #55DCC0 | Dark theme primary buttons |

The light-theme primary accent has approximately 5.0:1 contrast against white. The dark-theme mint accent uses dark foreground text (#052D31), at approximately 8.7:1 contrast.

## Icon production rules

- `icon.svg` is the full-bleed 512 × 512 master. Its artwork is intentionally square; do not bake rounded corners into it.
- `icon-foreground.svg` is derived from the same master artwork and scaled to 88% to stay within Android's centered 66 × 66 safe area on the 108 × 108 adaptive canvas.
- `icon-background.svg` supplies the four-corner gradient as a separate adaptive background layer.
- `icon-monochrome.svg` is generated from the master foreground with all marks set to white for Android themed icons.
- `logo.svg` pairs the symbol with the independent Lopyra wordmark.
- `scripts/make-icons.mjs` renders the master, adaptive layers, monochrome artwork, 192/512 px PWA icons, splash artwork and 512 px Google Play artwork from the SVG sources.

Keep one consistent symbol and gradient across Android, PWA, store artwork, splash screen and promotional materials. Keep the app interface palette independent from the icon gradient.
