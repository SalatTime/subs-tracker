# Lopyra

**Subscriptions, in rhythm.**

Lopyra is a lightweight, local-first subscription tracker. It helps people keep recurring services, renewal dates and costs visible in one place.

## Current features

- Add and edit subscription records.
- Weekly, monthly and yearly billing cycles.
- Monthly recurring-cost estimate.
- Renewal countdown and next-renewal summary.
- Multiple currencies.
- JSON data export.
- Responsive mobile-first interface.
- Light and dark appearance based on device preference.
- PWA manifest and service-worker app-shell caching.

## Privacy

Subscription data is stored in the browser's `localStorage` on the device. This version has no account system, backend, or cloud synchronization. Export a JSON backup to keep a copy of your data.

## Run locally

Service workers require HTTP or HTTPS. From this folder run:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Install as an app

Deploy the repository to an HTTPS host (for example, GitHub Pages), then open the site in a supported mobile browser and use its **Install app** / **Add to Home screen** option.

## Android APK status

This repository currently contains a PWA, not a native Android project. A signed APK and Android build workflow have **not** yet been created. To produce an APK, the web app still needs to be packaged with a trusted Android wrapper (such as Capacitor) and built/signed with Android tooling.

## Brand identity

The working product name is **Lopyra**. See [`BRAND.md`](BRAND.md) for the naming rationale, design concept, palette and logo usage. The name has not received formal trademark or domain clearance.