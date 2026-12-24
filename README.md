# Lopyra

**Subscriptions, in rhythm.**  
Store title recommendation: **Lopyra: Subscriptions & Bills**.

Lopyra is a lightweight, local-first subscription tracker. It helps people keep recurring services, renewal dates and costs visible in one place.

## Current features

- Add and edit subscription records.
- Searchable suggestions for 30 popular subscription and digital services, each with its own branded-color icon, plus a custom service option.
- Weekly, monthly and yearly billing cycles.
- Monthly recurring-cost estimate.
- Renewal countdown and next-renewal summary.
- Searchable monthly calendar with projected weekly, monthly and yearly renewal dates.
- Optional free-trial end dates with configurable local Android reminders: choose the alert time and 1–4 alerts per renewal/trial (2 alerts by default). Includes a test-notification button.
- Spending insights by category and currency, with an optional monthly budget.
- Multiple currencies.
- Responsive mobile-first interface.
- Six interface languages: English, Arabic (RTL), French, Spanish, German and Portuguese.
- Automatic language detection, manual language selection and localized dates and currency formatting.
- Light and dark appearance based on device preference.
- PWA manifest and service-worker app-shell caching.

## Privacy

Subscription data is stored in the browser's `localStorage` on the device. Optional Google sign-in links a basic Google identity (email, name and profile photo URL) to this device only. The profile photo is loaded from Google's image URL with `referrerpolicy="no-referrer"`; name, email and the photo URL are stored locally. It does not request Gmail, Drive, contacts, or Calendar access, and this local-first version does not send your subscriptions or Google ID token to a Lopyra backend. Google sign-in does not back up or synchronize your data. JSON export/import preserves **subscriptions, budget and language only**; it does not include reminder preferences/schedules, Android notification or exact-alarm permissions, or Google profile/sign-in state. Do not treat it as a full app/device backup. The app does not use analytics, trackers, remote fonts, or CDNs. Your subscriptions, categories, trial dates, budget, and displayed Google profile remain on this device. Android reminders are optional and require notification permission. Android 12+ may also ask for separate “Alarms & reminders” access so chosen times can be followed more reliably; if declined, notifications remain best-effort and may be delayed.

## Google sign-in setup (one time)

Google sign-in uses `capacitor-auth-manager` 3.2.2 with the app's Capacitor 7 runtime and requests only basic OpenID/email/profile identity. Android starts with the legacy GoogleSignIn flow and uses Android Credential Manager only as a fallback for recoverable legacy failures. It does **not** open a second chooser after the user cancels or after `auth/missing-configuration` (an Android OAuth package/signing-certificate mismatch). Repeating the chooser cannot repair an OAuth configuration error. The Android OAuth client and Web OAuth client must belong to the same Google Cloud project.

1. In Google Cloud Console, create a **Web application** OAuth client and copy its client ID.
2. Create an **Android** OAuth client using package name `com.salattime.lopyra` and the SHA-1 of the signing certificate used by the installed APK.
3. In this GitHub repository, open **Settings → Secrets and variables → Actions → Variables** and add `GOOGLE_WEB_CLIENT_ID` with the Web application client ID. This is a public OAuth client identifier, not a private key.
4. Re-run the signed-release workflow. If the Google consent screen is in Testing mode, add your Google account to its test-user list.

A GitHub Actions **Debug** APK is signed with a temporary runner certificate. Its SHA-1 is useful only for testing that exact APK and can change on a later run; do not treat it as the stable Release or Play certificate. For a Play-installed app, use the Play App Signing certificate SHA-1. For a locally distributed Release build, use the certificate that actually signs that APK. The package name must remain exactly `com.salattime.lopyra`.

Do not put an Android client ID into `GOOGLE_WEB_CLIENT_ID`; the app needs the **Web** client ID there. Google sign-in remains disabled in builds where this variable is empty. No Firebase project, Firebase SDK, or `google-services.json` is required for this device-only identity connection.

## Android APK builds

### Debug APK — testing only

The **Android debug APK** workflow is for internal testing only. Each GitHub-hosted debug build may receive a new temporary debug certificate. Android will not accept it as an update over a build signed with a different certificate.

- Workflow: https://github.com/SalatTime/subs-tracker/actions/workflows/android.yml
- Artifact: `lopyra-debug-apk-testing-only`
- Do not distribute debug APKs to customers.

### Signed release APK — customer distribution

Customer installs and all future customer updates must use the **Android release APK** workflow and the same permanent signing key.

#### One-time GitHub secret setup

1. Open the repository: https://github.com/SalatTime/subs-tracker
2. Go to **Settings → Secrets and variables → Actions**.
3. Choose **New repository secret**.
4. Set the name to `LOPYRA_SIGNING_JSON`.
5. Paste the complete JSON content from the private signing setup file supplied separately. Do not commit that file or the keystore to this public repository.
6. Save the secret.

The release workflow reads the `LOPYRA_SIGNING_JSON` repository secret, decodes the keystore only inside the temporary GitHub Actions runner, uses it to sign the APK and AAB, and does not upload the keystore as an artifact. The secret file is a private credential bundle: keep an offline backup and never commit it.

#### Build a customer APK and AAB

1. Open https://github.com/SalatTime/subs-tracker/actions/workflows/android-release.yml
2. Choose **Android release APK and AAB** and click **Run workflow** on `main`, or push a version tag such as `v1.0.1`.
3. Download the `lopyra-release-apk` artifact from the successful run. It contains `app-release.apk`. The `lopyra-release-aab` artifact contains the signed `app-release.aab` for Play upload.

The workflow reads `release-version.json` and validates that `versionCode` belongs to the `versionName` semantic block. Bump both values deliberately for each release; do not derive `versionCode` from workflow run numbers. Keep the application ID `com.salattime.lopyra` and never replace the signing keystore: both are required for in-place updates.

#### Existing customers currently using an old debug APK

The previous debug APKs were signed with temporary runner-generated keys, and the old private key was not retained. Android requires the same signing identity for an in-place update. Do not install debug APKs over customer releases. Install future updates from the signed Android release APK workflow.

## Core tests

Run the built-in Node.js test suite with:

```bash
npm test
```

GitHub Actions runs these tests on pushes and pull requests.

## Run locally

Serve the PWA over HTTP or HTTPS (service workers do not run from `file://`). Build the staged web assets first; `index.html` loads the bundled `app.js` and the PWA icons from `www/`:

```bash
npm run build:web
npm run build:icons
python -m http.server 8000 --directory www
```

Then open `http://localhost:8000`.

## Brand identity

The Android launcher name remains **Lopyra**. For a public store listing, use **Lopyra: Subscriptions & Bills** as the descriptive title. See [BRAND.md](BRAND.md) for the naming rationale, palette, icon safe zones and asset generation.


## 1.0.84 release readiness

The release is blocked by native P0 work and device evidence. See [the 1.0.84 release-gate decision](docs/1.0.84-release-gates.md). A passing unit test or CI run is not evidence of Google sign-in, WebView backup exclusion or a real 1.0.80 upgrade.
