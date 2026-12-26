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
- Seven interface languages: English, Arabic (RTL), French, Spanish, German, Portuguese and Turkish.
- Automatic language detection, manual language selection and localized dates and currency formatting.
- Light and dark appearance based on device preference.
- PWA manifest and service-worker app-shell caching.

## Privacy

Subscription data is stored in the browser's `localStorage` on the device. Optional Google sign-in links a basic Google identity (email and public profile) to this device only. It does not request Gmail, Drive, contacts, or Calendar access, and this local-first version does not send your subscriptions or Google ID token to a Lopyra backend. Google sign-in does not back up or synchronize your data; use the existing JSON export/import for backup. The app does not use analytics, trackers, remote fonts, or CDNs. Your subscriptions, categories, trial dates, budget, and displayed Google profile remain on this device. Android reminders are optional and require notification permission. Android 12+ may also ask for separate “Alarms & reminders” access so chosen times can be followed more reliably; if declined, notifications remain best-effort and may be delayed.

## Google sign-in setup (one time)

Lopyra uses `capacitor-auth-manager` 3.2.2 and requests only basic OpenID, email and profile identity. On Android it signs in through Credential Manager first, which authenticates against the Web OAuth client ID alone. The deprecated legacy `GoogleSignIn` flow is kept as a single fallback attempt for devices where Credential Manager cannot show Google accounts. The Android OAuth clients and Web OAuth client must all belong to the same Google Cloud project.

`capacitor-auth-manager` 3.2.2 reports a Google legacy `DEVELOPER_ERROR` (status 10) with the same `auth/missing-configuration` code as a missing `serverClientId`, so that code alone does not prove the app configuration is wrong. `tests/google-auth-native-bridge.test.mjs` checks the Web client ID reaches the native Google options and that a rejected legacy flow no longer blocks sign-in.

The configured Web OAuth client ID belongs to Google Cloud project number `232393832492`. Open that project's [OAuth credentials page](https://console.cloud.google.com/apis/credentials?project=232393832492).

1. In that project, create a **Web application** OAuth client. Its client ID must be the value stored in the GitHub Actions repository variable `GOOGLE_WEB_CLIENT_ID`.
2. Create an **Android** OAuth client for package `com.salattime.lopyra` with the **Debug** signing SHA-1 below.
3. Create a second **Android** OAuth client for the same package with the **Release** signing SHA-1 below. These are two distinct certificates, so each needs its own Android OAuth client.
4. In this GitHub repository, open **Settings → Secrets and variables → Actions → Variables** and set `GOOGLE_WEB_CLIENT_ID` to the Web application client ID. It is a public client identifier, not a private key.
5. If the Google consent screen is in Testing mode, add the Google account used for sign-in to its test-user list.

**Exact Android OAuth values from the successful 26 December 2026 builds**

| Field | Debug client | Release client |
|---|---|---|
| Application type | Android | Android |
| Package name | `com.salattime.lopyra` | `com.salattime.lopyra` |
| SHA-1 | `09:D3:E4:EF:44:67:4C:94:03:B4:BA:E8:6F:E1:1C:A9:B4:F4:11:56` | `ED:8F:B6:94:29:18:DD:45:5A:77:23:9E:29:9C:E3:86:F7:5A:92:F3` |

The debug certificate is restored from a GitHub Actions cache; if that cache is ever lost and regenerated, its SHA-1 changes and the Debug Android OAuth client must be updated. The Release fingerprint comes from the permanent release signing key and must remain unchanged. If the signing key is replaced, the Release Android OAuth client must be updated too.

Do not put an Android client ID into `GOOGLE_WEB_CLIENT_ID`; the app needs the **Web** client ID there. Google sign-in remains disabled in builds where this variable is empty. No Firebase project, Firebase SDK, or `google-services.json` is required for this device-only identity connection.

## Android APK builds

### Debug APK — testing only

The **Android debug APK** workflow is for internal testing only. It uses a cached debug certificate. If the cache expires or is regenerated, the signing fingerprint changes; update the Debug Android OAuth client before testing Google sign-in again.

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

The release workflow reads the secret file `LOPYRA_SIGNING_JSON_SECRET.json`, decodes the keystore only inside the temporary GitHub Actions runner, uses it to sign the APK, and does not upload the keystore as an artifact. The secret file is a private credential bundle: keep an offline backup and never commit it.

#### Build a customer APK

1. Open https://github.com/SalatTime/subs-tracker/actions/workflows/android-release.yml
2. Choose **Android release APK** and click **Run workflow** on `main`, or push a version tag such as `v1.0.1`.
3. Download the `lopyra-release-apk` artifact from the successful run. It contains `app-release.apk`.

The workflow assigns a monotonically increasing Android `versionCode` from its run number. Keep the application ID `com.salattime.lopyra` and never replace the signing keystore: both are required for in-place updates.

#### Existing customers currently using an old debug APK

The previous debug APKs were signed with temporary runner-generated keys, and the old private key was not retained. Android requires the same signing identity for an in-place update. Do not install debug APKs over customer releases. Install future updates from the signed Android release APK workflow.

## Core tests

Run the built-in Node.js test suite with:

```bash
npm test
```

GitHub Actions runs these tests and fails the check if `npm audit` finds a moderate-or-higher vulnerability.

## Run locally

Build the complete offline PWA first. This generates the app icons, stages them into `www/`, and bundles the web app:

```bash
npm install
npm run build:web
cd www
python -m http.server 8000
```

Then open `http://localhost:8000`. Serve the generated `www/` folder, not the repository root: the service worker expects the generated PNG icons and bundled `app.js`.

## Brand identity

The Android launcher name remains **Lopyra**. For a public store listing, use **Lopyra: Subscriptions & Bills** as the descriptive title. See [BRAND.md](BRAND.md) for the naming rationale, palette, icon safe zones and asset generation.
