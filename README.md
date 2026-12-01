# Lopyra

**Subscriptions, in rhythm.**

Lopyra is a lightweight, local-first subscription tracker. It helps people keep recurring services, renewal dates and costs visible in one place.

## Current features

- Add and edit subscription records.
- Weekly, monthly and yearly billing cycles.
- Monthly recurring-cost estimate.
- Renewal countdown and next-renewal summary.
- Multiple currencies.
- JSON data export and validated JSON backup import.
- Responsive mobile-first interface.
- English and Arabic interface with right-to-left layout.
- Light and dark appearance based on device preference.
- PWA manifest and service-worker app-shell caching.

## Privacy

Subscription data is stored in the browser's `localStorage` on the device. This version has no account system, backend, or cloud synchronization. It does not use analytics, trackers, remote fonts, or CDNs. Export a JSON backup to keep a copy of your data.

## Android debug APK

The repository builds an **unsigned-by-you, debug-signed Android APK** through GitHub Actions. It is intended for testing and direct installation, **not for Google Play Store distribution**.

### Run the workflow

1. Open the repository's **Actions** tab: https://github.com/SalatTime/subs-tracker/actions/workflows/android.yml
2. Select **Android debug APK**.
3. Click **Run workflow**.
4. Select `main` for the stable baseline or `phase-2-core` to test Phase 2.
5. Click the green **Run workflow** button.
6. Wait for the workflow run to finish successfully.

Pushes to `main`, `android-apk`, and `phase-2-core` also trigger the workflow automatically.

### Download the APK

1. Open the completed green workflow run.
2. Scroll to **Artifacts** at the bottom of the run summary.
3. Download **lopyra-debug-apk**.
4. Extract the ZIP; it contains `app-debug.apk`.

### Install on Android

1. Transfer `app-debug.apk` to your Android phone.
2. Open the APK file.
3. If Android asks, allow your file manager/browser to **Install unknown apps**.
4. Confirm **Install**.

This is a debug build for testing. It is not a release-signed Play Store package. Keep the same application ID (`com.salattime.lopyra`) when installing future updates; uninstalling an existing differently signed build may be required before installing this debug APK.

### Moving data between debug APK builds

GitHub-hosted debug builds can be signed with different debug certificates, so Android may not allow one CI-built APK to update another in place.

1. Before removing an older installation, open Lopyra and use **Export backup (JSON)**.
2. Save the JSON file somewhere outside the app, such as Downloads.
3. Install the newer APK. Only uninstall the older app first when Android reports a signature conflict.
4. Open Lopyra, choose **Import backup (JSON)**, select the saved file and confirm the restore.

A valid backup replaces the current subscription list. Invalid backups are rejected without changing the current data.

## Build implementation

- Capacitor core, CLI and Android platform are pinned to `7.6.11`.
- Capacitor 7 requires Node.js 20 or newer; this workflow uses Node 20 and Java 21.
- `scripts/build-web.mjs` stages the existing static PWA into `www/` without a bundler.
- `scripts/make-icons.mjs` uses Sharp to generate the PWA PNG icons and Capacitor Android asset source images.
- Android project generation is performed in CI with `npx cap add android` only when `android/` is absent.
- No signing keys, keystores or secrets are stored in this repository.

## Core tests

Run the built-in Node.js test suite with:

```bash
npm test
```

GitHub Actions runs these tests on pushes and pull requests.

## Run locally

Serve the PWA over HTTP or HTTPS (service workers do not run from `file://`):

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

## Brand identity

The working product name is **Lopyra**. See [`BRAND.md`](BRAND.md) for the naming rationale, design concept, palette and logo usage. The name has not received formal trademark or domain clearance.
