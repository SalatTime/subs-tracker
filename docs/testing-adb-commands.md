# Lopyra — ADB commands for the Debug fresh-install test

These commands are for a physical Samsung Galaxy A15 QA device and a Bash-compatible terminal (Linux, macOS or Git Bash). They do **not** modify application source, Package ID or signing configuration.

> **Critical data-safety rule:** do not uninstall `com.salattime.lopyra` until the 1.0.83 JSON export has been completed in the app, copied outside the app/device, validated and duplicated. Uninstalling removes the app's private local data. Never use `pm clear` for this procedure.

## 0. Prepare the files and select the device

Download the exact CI Debug artifact from [PR Android run 47157972252](https://github.com/SalatTime/subs-tracker/actions/runs/47157972252), extract the ZIP, and keep `app-debug.apk` beside `app-debug.apk.sha256`. Do not rename one without updating the checksum filename.

Obtain the **trusted original Release-signed 1.0.83 APK** for the final reinstall step. It must be the original approved distribution artifact (or reinstall 1.0.83 from its trusted store/distribution channel). Do not substitute another CI Debug APK. If the 1.0.83 package was delivered as split APKs, retain the complete trusted split set; a lone `base.apk` may not be sufficient.

Run:

```bash
adb devices -l
```

Copy the exact device serial shown for the Samsung A15 and set these paths/values (replace the examples):

```bash
export SERIAL="PASTE_SAMSUNG_A15_SERIAL_HERE"
export DEBUG_APK="$PWD/artifacts/app-debug.apk"
export RELEASE_1083_APK="$PWD/release/lopyra-1.0.83.apk"
export BACKUP_JSON="$PWD/backup/lopyra-1.0.83-before-debug.json"
export PACKAGE="com.salattime.lopyra"
```

Confirm that exactly the intended device is connected and both APK paths are valid:

```bash
adb -s "$SERIAL" get-state
test -s "$DEBUG_APK"
test -s "$RELEASE_1083_APK"
```

If the Release APK is not available as a single trusted APK (for example, it is a split install from a store), do not use the sample `adb install "$RELEASE_1083_APK"` command below. Reinstall the same 1.0.83 release from its trusted distribution channel instead, then continue at section 6.

## 1. Record 1.0.83 and export JSON before uninstalling

Record the currently installed package/version details:

```bash
adb -s "$SERIAL" shell dumpsys package "$PACKAGE" | grep -E 'versionName|versionCode'
adb -s "$SERIAL" shell pm path "$PACKAGE"
```

On the phone, open Lopyra 1.0.83 and use the app's visible **Export JSON** action. Save the exported JSON to a location accessible outside the app. Copy it to the workstation at the path assigned to `BACKUP_JSON`. Do not guess an app-private path or use `adb pull` on an undocumented export location.

Validate the backup and make a second copy:

```bash
test -s "$BACKUP_JSON"
python3 -m json.tool "$BACKUP_JSON" >/dev/null
mkdir -p "$PWD/lopyra-qa-backups"
cp "$BACKUP_JSON" "$PWD/lopyra-qa-backups/lopyra-1.0.83-before-debug.json"
cmp "$BACKUP_JSON" "$PWD/lopyra-qa-backups/lopyra-1.0.83-before-debug.json"
sha256sum "$BACKUP_JSON" "$PWD/lopyra-qa-backups/lopyra-1.0.83-before-debug.json"
```

Both files must have the same SHA-256 and be non-empty valid JSON. Keep both copies unchanged and outside the phone/app. **Stop here** if export, copy, JSON validation or checksum comparison fails.

## 2. Verify the downloaded Debug APK and uninstall Release 1.0.83

Verify the checksum packaged next to the APK:

```bash
(
  cd "$(dirname "$DEBUG_APK")"
  sha256sum -c "$(basename "$DEBUG_APK").sha256"
)
```

Expected output:

```text
app-debug.apk: OK
```

Optionally inspect the APK signer and metadata on the workstation (set `ANDROID_HOME` if needed):

```bash
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --verbose --print-certs "$DEBUG_APK"
"$ANDROID_HOME/build-tools/35.0.0/aapt" dump badging "$DEBUG_APK" | grep -E 'package|versionCode|versionName|sdkVersion'
```

The CI Debug build is expected to show package `com.salattime.lopyra`, versionCode `1`, versionName `1.0`, and an `Android Debug` certificate. The certificate fingerprint is tied to that CI build; verify the actual artifact rather than hardcoding a fingerprint from a different run.

Only after section 1 has passed, uninstall the currently installed Release-signed application:

```bash
adb -s "$SERIAL" shell am force-stop "$PACKAGE"
adb -s "$SERIAL" uninstall "$PACKAGE"
```

The uninstall must return `Success`. This is a deliberate fresh-install test and removes the app's private local data; the external JSON backup is the recovery source for the JSON-exported records.

## 3. Install the CI Debug APK as a fresh install

Do **not** use `adb install -r` for this step. The package should already be uninstalled:

```bash
adb -s "$SERIAL" install "$DEBUG_APK"
```

Expected output:

```text
Success
```

Record the installed version and launch the app:

```bash
adb -s "$SERIAL" shell dumpsys package "$PACKAGE" | grep -E 'versionName|versionCode'
adb -s "$SERIAL" shell monkey -p "$PACKAGE" 1
```

Confirm the app opens without a crash, create one synthetic QA subscription and confirm it persists after force-stop/relaunch:

```bash
adb -s "$SERIAL" shell am force-stop "$PACKAGE"
adb -s "$SERIAL" shell monkey -p "$PACKAGE" 1
```

## 4. Capture authentication-only log lines and start the Google Sign-In flow

Clear old logs immediately before the test:

```bash
adb -s "$SERIAL" logcat -c
```

In terminal A, capture only lines matching the app's native or JavaScript authentication diagnostic stages:

```bash
adb -s "$SERIAL" logcat -v threadtime | grep --line-buffered -Ei 'LopyraAuthNative|js-preflight|sign-in-start|native-sign-in-start|native-activity-launch-requested|native-result-received|activity_result_code|native-plugin-call-resolve|native-plugin-call-reject|js-promise-resolve|js-promise-reject|profile-saved|sign-in-timeout-possible-hang' | tee "$PWD/lopyra-auth-p0.log"
```

For **native-tag-only** output, use this instead (it excludes WebView/JavaScript console records):

```bash
adb -s "$SERIAL" logcat -v threadtime -s LopyraAuthNative:I '*:S' | tee "$PWD/lopyra-native-auth.log"
```

While logging is running, launch Lopyra if necessary and navigate to its Google Sign-In screen/action. Tap the Google Sign-In control once. Observe whether the Google chooser/activity opens or the app produces a bounded, visible error. Wait for the result or the documented timeout state; do not repeatedly tap while one request is pending. Stop the log capture with Ctrl+C after the attempt. Keep the log private and redact account/device-sensitive information before sharing it.

The minimum fresh-install check proves only that the screen is reachable and the flow starts with diagnostic output. It does not prove successful OAuth sign-in. Complete P0-A1 through P0-A8 in `docs/1.0.84-release-gates.md` for the full Google Sign-In acceptance gate.

## 5. Uninstall Debug after the test

After all Debug test evidence has been collected and the external JSON backup is still safe:

```bash
adb -s "$SERIAL" shell am force-stop "$PACKAGE"
adb -s "$SERIAL" uninstall "$PACKAGE"
```

Expected output:

```text
Success
```

## 6. Reinstall Release-signed 1.0.83 and import the saved JSON

For a trusted single-APK 1.0.83 distribution:

```bash
test -s "$RELEASE_1083_APK"
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --verbose --print-certs "$RELEASE_1083_APK"
adb -s "$SERIAL" install "$RELEASE_1083_APK"
```

The APK must be the original trusted 1.0.83 Release-signed build, not a Debug build. If it is a split APK set, use the complete verified set with `adb install-multiple` (list every required APK explicitly) or reinstall 1.0.83 from the trusted store/distribution channel. Do not assume that pulling only `base.apk` from a split install is sufficient.

Launch the reinstalled app:

```bash
adb -s "$SERIAL" shell dumpsys package "$PACKAGE" | grep -E 'versionName|versionCode'
adb -s "$SERIAL" shell monkey -p "$PACKAGE" 1
```

On the phone, use the visible **Import JSON** action and select the saved `lopyra-1.0.83-before-debug.json` backup (or the unchanged second copy). Confirm that the expected old subscription records and visible fields are restored. Check at least subscription names, amounts, currencies, cycles/renewal dates where present, and any other fields represented by the JSON format. Keep the backup copies unchanged.

## 7. Stop conditions and evidence to record

- Never uninstall before the JSON export is verified externally.
- Never run `adb shell pm clear com.salattime.lopyra`, `bmgr wipe`, or factory reset as part of this test.
- Do not try to update Release 1.0.83 with the CI Debug APK. The Debug APK has a different signing identity and versionCode `1`; it is fresh-install-only.
- CI Debug certificate fingerprints may change between runs. Do not assume different Debug artifacts are update-compatible.
- If fresh Debug installation fails after the Release app has been uninstalled, save the complete `adb install` output and relevant package-installer/logcat evidence. Do not label it a signing conflict without the actual installer error.
- Record the device serial privately, model, Android version/API, build fingerprint, 1.0.83 version details, CI run ID, Debug APK SHA-256, Debug signer SHA-1, test results, and log filename. Do not commit personal authentication logs or user backup JSON to the public repository.
