# Lopyra

A lightweight, local-first subscription tracker that helps people see upcoming renewals and understand their recurring costs.

## What is included

- Weekly, monthly and yearly subscription cycles.
- Monthly and annual spend totals, normalized from the selected billing cycle.
- Multiple currencies and seven interface languages (Arabic, English, French, Spanish, Portuguese, German and Turkish).
- Quick-add suggestions for common services.
- JSON backup and restore.
- Responsive layout with light and dark themes.
- PWA manifest and offline app-shell caching.

## Privacy and storage

The current app stores subscription records in the browser's `localStorage` on the user's device. There is no account system or cloud synchronization in this version. Users can create a JSON backup from within the app.

## Run locally

Serve this folder from a local HTTP server (service workers do not run from `file://`) and open the root page in a modern browser. For example:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## Brand

The current product identity is **Lopyra** — *Subscriptions, in rhythm.* See [`BRAND.md`](BRAND.md) for the concept, colour values and asset usage.

## Android APK

The current repository contains the installable web app (PWA) source. A signed Android APK build has not yet been configured in this repository.
