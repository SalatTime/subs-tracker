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

<!-- Trigger the one-time signed release workflow after correcting the Gradle signing block. -->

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

The release workflow reads the secret file `LOPYRA_SIGNING_JSON_SECRET.json`, decodes the keystore only inside the temporary GitHub Actions runner, uses it to sign the APK, and does not upload the keystore as an artifact. The secret file is a private credential bundle: keep an offline backup and never commit it.

#### Build a customer APK

1. Open https://github.com/SalatTime/subs-tracker/actions/workflows/android-release.yml
2. Choose **Android release APK** and click **Run workflow** on `main`, or push a version tag such as `v1.0.1`.
3. Download the `lopyra-release-apk` artifact from the successful run. It contains `app-release.apk`.

The workflow assigns a monotonically increasing Android `versionCode` from its run number. Keep the application ID `com.salattime.lopyra` and never replace the signing keystore: both are required for in-place updates.

#### Existing customers currently using an old debug APK

The previous debug APKs were signed with temporary runner-generated keys, and the old private key was not retained. This cannot be repaired by changing the next APK: Android requires the same signing identity for an in-place update.

For the one-time move to the permanent release key:

1. Open the old Lopyra app and export **Export backup (JSON)**.
2. Confirm the JSON backup is saved outside the app.
3. Uninstall the old debug APK once.
4. Install the first permanently signed `app-release.apk`.
5. Open Lopyra and use **Import backup (JSON)** to restore the saved subscriptions.

After this migration, install future APKs from the **Android release APK** workflow directly over the existing app. Do not use debug APKs for customer updates.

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
