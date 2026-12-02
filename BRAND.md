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

This keeps the brand memorable while making the product category clear. Google Play and Apple both limit app names to 30 characters; Apple's listing guidance recommends using the subtitle to explain the value rather than overloading the app name.

The name has not received formal trademark, domain, or app-store clearance. Search the relevant trademark registers and app stores before a commercial public launch.

## Symbol

The icon is a single recurring-payment metaphor: a mint renewal loop encloses a gold coin.

- The loop communicates recurring renewals and repeating schedules.
- The coin communicates the cost attached to each renewal.
- No words, initials, currency sign, notification badge, or third-party brand marks appear in the icon.
- The coin is currency-neutral, so the icon works for DZD, EUR, USD and every supported language.
- Keep the icon artwork centered and simple enough to remain recognizable on a 48 px launcher tile.

## Palette

| Token | Hex | Use |
|---|---|---|
| Deep Teal | #062E34 | Icon background, dark theme anchor |
| Bright Mint | #27E4C5 | Main renewal-loop color |
| Mint Highlight | #8BFFE9 | Small highlights and bright edge |
| Warm Gold | #FFC13B | Coin face |
| Deep Gold | #C97814 | Coin rim and depth |
| Light Surface | #F1F6F4 | Light theme background |
| Dark Surface | #071A1E | Dark theme background |
| Light Accent | #087D71 | Light theme primary buttons |
| Dark Accent | #55DCC0 | Dark theme primary buttons |

The light-theme primary accent has approximately 5.0:1 contrast against white. The dark-theme mint accent uses dark foreground text (#052D31), at approximately 8.7:1 contrast.

## Icon production rules

- icon.svg is the full-bleed 512 × 512 master artwork. Do not bake rounded corners or an external drop shadow into the source; Google Play applies its own mask and shadow.
- icon-foreground.svg is the transparent Android adaptive foreground. The symbol is kept within the centered 66 × 66 safe area of the 108 × 108 adaptive canvas.
- icon-background.svg supplies a solid deep-teal adaptive background.
- icon-monochrome.svg supplies Android 13+ themed launcher icons.
- logo.svg pairs the symbol with the independent Lopyra wordmark.
- scripts/make-icons.mjs generates 1024 px Capacitor source PNGs, 192/512 px PWA icons, and 512 px Google Play artwork.

Keep one consistent symbol and palette across Android, PWA, store artwork, splash screen and promotional materials.
