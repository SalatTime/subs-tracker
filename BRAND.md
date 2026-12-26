# Lopyra — brand system

**Product:** personal subscription and recurring-payment manager  
**Home-screen name:** Lopyra  
**Brand line:** Subscriptions, in rhythm.

## Symbol

The launcher mark combines a bold white L, a red recurring orbit, a small gold crown, a calendar tile and stacked gold coins. The L anchors the brand; the orbit signals recurring renewals; the calendar and coins make the subscription-and-spending category clear at a glance. The crown is a small signature detail, not a claim of premium functionality.

## Icon production

- `icon.svg` is the full-bleed 512 × 512 master. Keep the artwork square; do not bake rounded corners into it.
- `icon-foreground.svg` is derived from the master artwork and scaled to 88% for Android's centered adaptive-icon safe area.
- `icon-background.svg` supplies the near-black adaptive background.
- `icon-monochrome.svg` is generated from the master foreground for Android themed icons.
- `logo.svg` pairs the symbol with the Lopyra wordmark.
- `scripts/make-icons.mjs` renders the master, adaptive layers, monochrome artwork, 192/512 px PWA icons, splash artwork and Google Play artwork from the SVG sources.

Keep one consistent symbol across Android, PWA, splash and store artwork. Keep the app interface palette independent from the icon artwork.
