# Lopyra — ADB commands for the Debug fresh-install test

These commands are for a physical Samsung Galaxy A15 QA device and a Bash-compatible terminal (Linux, macOS or Git Bash). They do not modify application source, Package ID or signing configuration.

> **Data-safety warning:** this process deliberately uninstalls the package twice. An uninstall removes the app's private data. Do not run it on the only device copy of data that must be preserved. The current Lopyra JSON export contains **subscriptions, budget and locale only**; it does not contain reminders/settings, scheduled notification IDs, notification permissions, Google profile/auth state or arbitrary WebView/localStorage. A valid JSON file is therefore not a complete app backup and cannot guarantee zero data loss. Use a dedicated disposable QA device and synthetic data. Stop if any required state is not covered by the export or recorded for separate reconfiguration.

## 0. Prepare the trusted files and Samsung USB connection

### Files and rollback precondition

Download the exact CI Debug artifact from [PR Android run 47157972252](https://github.com/SalatTime/subs-tracker/actions/runs/47157972252), extract the ZIP, and keep `app-debug.apk` beside `app-debug.apk.sha256`. Do not rename one without updating the checksum filename.

Before uninstalling 1.0.83, also secure a trusted way to reinstall the **exact original Release-signed 1.0.83**:
- a trusted original single APK; or
- the complete original split-APK set if it was installed as a split; or
- confirmed availability of the same 1.0.83 through the trusted Play/Galaxy Store or distribution account.

If that exact reinstall source is not available and verified, **do not uninstall 1.0.83**. Do not assume that a lone `base.apk` is a complete split install.

### Enable ADB on Samsung Galaxy A15

1. On the phone, open **Settings → About phone → Software information**.
2. Tap **Build number** seven times; enter the screen-lock PIN/password if requested. Developer options should appear at the bottom of Settings.
3. Open **Settings → Developer options → USB debugging** and enable it.
4. Connect with a USB **data** cable (not a charge-only cable), unlock the phone and, if prompted by the USB notification, choose file transfer/data mode. Watch for the **Allow USB debugging?** RSA fingerprint prompt.
5. Approve only if this is your own trusted computer. Use **Always allow from this computer** only on a computer you control. Do not approve an unknown computer.
6. Samsung devices may have **Auto Blocker** enabled. Open **Settings → Security and privacy → Auto Blocker**. Samsung documents that Auto Blocker can block commands over USB and installations from unauthorized sources. For this controlled test only, temporarily turn it off if it prevents ADB/sideloading; do not change unrelated protections, and turn it back on at the end. Menu names vary by One UI version/region.

Official device instructions: [Samsung — enable Developer options](https://www.samsung.com/us/support/answer/ANS10003430/) · [Android — enable USB debugging and approve RSA key](https://developer.android.com/tools/adb) · [Samsung — Auto Blocker](https://www.samsung.com/us/support/answer/ANS10003636/).

On the computer, run:

```bash
adb devices -l
```

The intended device must appear with state `device`. If it appears as `unauthorized`, unlock the phone and approve the RSA prompt; do not continue to any uninstall command. If no prompt appears, reconnect the cable, check USB debugging and Auto Blocker, then restart the host ADB server:

```bash
adb kill-server
adb start-server
adb devices -l
```

If multiple devices are listed, use the exact Samsung serial below for every command. Stop if you cannot positively identify the intended device.

### Set paths and select the device

Replace all example paths. Use a second backup path on a separate storage location (for example, an external drive or a separately secured storage location), not merely another filename in the same folder.

```bash
export SERIAL="PASTE_SAMSUNG_A15_SERIAL_HERE"
export DEBUG_APK="$PWD/artifacts/app-debug.apk"
export RELEASE_1083_APK="$PWD/release/lopyra-1.0.83.apk"  # leave empty only if reinstalling from confirmed trusted store/channel
export BACKUP_JSON="$PWD/backup/lopyra-1.0.83-before-debug.json"
export BACKUP_COPY="$PWD/lopyra-qa-backups/lopyra-1.0.83-before-debug-copy1.json"
export BACKUP_COPY_2="/path/on/SEPARATE-DRIVE/lopyra-1.0.83-before-debug-copy2.json"
# Populated and recorded immediately after exporting/copying the JSON below.
export EXPECTED_BACKUP_SHA256=""
export PACKAGE="com.salattime.lopyra"
```

Check the selected device and Debug APK. The single-APK Release file is optional only when the exact 1.0.83 reinstall through its trusted distribution channel has already been confirmed:

```bash
adb -s "$SERIAL" get-state
test -s "$DEBUG_APK"
if [ -n "$RELEASE_1083_APK" ]; then test -s "$RELEASE_1083_APK"; fi
```

Expected device state is `device`. Do not proceed if the Debug APK is missing, the device is not authorized, or no trusted reinstall route for 1.0.83 is secured.

## 1. Record 1.0.83 and export JSON before uninstalling

Record the currently installed package/version details and compare the actual numeric versionCode with the CI Debug APK's versionCode:

```bash
adb -s "$SERIAL" shell dumpsys package "$PACKAGE" | grep -E 'versionName|versionCode'
adb -s "$SERIAL" shell pm path "$PACKAGE"
```

On the phone, open Lopyra 1.0.83 and use the app's visible **Export JSON** action. Find the exported file in Samsung My Files (usually Downloads or the location selected by the Android save dialog). Copy it to the workstation using USB file transfer/MTP or another trusted file-transfer method. Do not guess an app-private path or use `adb pull` on an undocumented export location.

### Understand exactly what the JSON contains

The `downloadBackup()` implementation in `src/app.mjs` writes a JSON object with `app`, `version`, `createdAt`, `locale`, `budget` and `subscriptions`. The visible Import action parses the file with `parseBackupDocument()` and writes the subscriptions, budget and locale keys through `writeStorageAtomically()`. The imported subscription list **replaces the current list; it is not merged**. A valid budget in the file replaces the current budget; if budget is absent, the current budget remains. A supported locale replaces the current locale; a missing/unsupported locale leaves the current locale unchanged. `app`, `version` and `createdAt` are envelope metadata only. Subscription records are normalized to the supported fields (`id`, `name`, `price`, `currency`, `cycle`, `date`, `category`, `trialEndDate`); unknown extra properties are discarded. This matches `src/storage/subscriptions.mjs`, which validates/normalizes imported records before storage.

### Import validation and rollback limits

The code parses/normalizes the JSON and validates an included budget before starting the storage write transaction. `writeStorageAtomically()` first snapshots the previous values of the three keys, then writes subscriptions, budget and locale. If one of those storage write/remove operations throws, it attempts to clear the partial values and restore the snapshots. This is a **best-effort rollback, not an unconditional guarantee**: if cleanup or restoration itself fails, the helper throws `Storage transaction failed and rollback was incomplete.` The UI catches that error and displays only a generic import error, so the user cannot infer from the UI message whether rollback fully succeeded. Any UI work after the storage transaction returns is also outside the rollback block; a later UI error does not automatically revert successfully committed storage. If import reports an error, do not uninstall or overwrite the backup. Reopen the app, inspect subscriptions/budget/locale against the pre-import record, and treat an uncertain result as failed/undetermined. Keep both external JSON copies intact. `tests/storage.test.mjs` covers simulated quota/write failures where rollback succeeds and restores old values; it does not prove recovery when rollback operations themselves fail. Because the phone currently has the previously released 1.0.83 binary, inspect its actual exported file rather than assuming its schema/coverage is identical to the PR branch. This JSON does **not** back up reminder enabled/settings, scheduled notification IDs/alarms, notification permission/exact-alarm state, Google profile/auth state or arbitrary other localStorage/WebView data.

Before uninstalling, manually record any of those excluded items that matter to your QA setup. They cannot be restored from this JSON file.

### Validate and duplicate the JSON

Create the output directories first. The second copy must be on a genuinely separate filesystem/device (not just a second folder on the workstation drive). Mount/connect that storage before continuing:

```bash
mkdir -p "$(dirname "$BACKUP_JSON")" "$(dirname "$BACKUP_COPY")"
test -d "$(dirname "$BACKUP_COPY_2")"
df -P "$(dirname "$BACKUP_COPY")" "$(dirname "$BACKUP_COPY_2")"
```

Inspect the filesystem/device column from `df`: the two destination paths must be on separate storage devices/filesystems. If they are on the same filesystem, or the second location is not mounted, stop and choose another destination.

Check the file is non-empty and valid JSON, and that it contains a supported subscription list. The supported legacy shapes include a bare array, or arrays named `subscriptions`, `items`, `services`, or nested under `data`:

```bash
test -s "$BACKUP_JSON"
python3 -m json.tool "$BACKUP_JSON" >/dev/null
python3 - "$BACKUP_JSON" <<'PY'
import json, sys
with open(sys.argv[1], encoding="utf-8") as f:
    doc = json.load(f)
records = None
if isinstance(doc, list):
    records = doc
elif isinstance(doc, dict):
    for key in ("subscriptions", "items", "services", "data"):
        if isinstance(doc.get(key), list):
            records = doc[key]
            break
    nested = doc.get("data")
    if records is None and isinstance(nested, dict):
        for key in ("subscriptions", "items", "services"):
            if isinstance(nested.get(key), list):
                records = nested[key]
                break
if not isinstance(records, list):
    raise SystemExit("STOP: no supported subscription list found")
if not all(isinstance(item, dict) for item in records):
    raise SystemExit("STOP: one or more subscription records are not objects")
print("Subscription records in JSON:", len(records))
if isinstance(doc, dict):
    print("App marker:", doc.get("app", "(legacy/no marker)"))
    print("Backup version:", doc.get("version", "(legacy/no marker)"))
    print("Locale present:", "locale" in doc)
    print("Budget present:", "budget" in doc)
PY
```

Compare the printed subscription count and representative records with the live 1.0.83 app (names, amounts, currencies and cycle/renewal information). Check budget and locale values too when present. A JSON parser pass proves syntax only; the structural script proves a list is present only. Neither proves that the export is complete or that app import will succeed. Do not continue if the record count/important records differ or the contents are unclear.

Make two independent copies and compare hashes:

```bash
cp "$BACKUP_JSON" "$BACKUP_COPY"
cp "$BACKUP_JSON" "$BACKUP_COPY_2"
cmp "$BACKUP_JSON" "$BACKUP_COPY"
cmp "$BACKUP_JSON" "$BACKUP_COPY_2"
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$BACKUP_JSON" "$BACKUP_COPY" "$BACKUP_COPY_2"
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "$BACKUP_JSON" "$BACKUP_COPY" "$BACKUP_COPY_2"
else
  echo "STOP: install a SHA-256 utility before proceeding."
  exit 1
fi
```

All three SHA-256 values must match, and both copies must be stored outside the phone/app. Keep the second copy on separate storage. The digest printed for `BACKUP_JSON` is the export-time reference hash. Set and print it now, then copy the full 64-character value into the QA record separately from the JSON file:

```bash
if command -v sha256sum >/dev/null 2>&1; then
  EXPECTED_BACKUP_SHA256="$(sha256sum "$BACKUP_JSON" | awk '{print $1}')"
else
  EXPECTED_BACKUP_SHA256="$(shasum -a 256 "$BACKUP_JSON" | awk '{print $1}')"
fi
export EXPECTED_BACKUP_SHA256
printf 'Record this export-time SHA-256 separately: %s\n' "$EXPECTED_BACKUP_SHA256"
```

Keep the terminal session open so the variable remains available. If you open a new terminal later, paste the recorded digest into `EXPECTED_BACKUP_SHA256` before continuing. Before every later import, calculate the workstation JSON hash again and compare it with this recorded value; also verify the copied phone file as described below. SHA-256 detects a later alteration/truncation relative to the recorded digest; it does not prove that the original export was complete or semantically valid. **Stop here** if export, JSON validation, record comparison, copy, or checksum comparison fails.

## 2. Verify the downloaded Debug APK and uninstall Release 1.0.83

Verify the checksum packaged next to the APK:

```bash
(
  cd "$(dirname "$DEBUG_APK")"
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum -c "$(basename "$DEBUG_APK").sha256"
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 -c "$(basename "$DEBUG_APK").sha256"
  else
    echo "STOP: install sha256sum or shasum before verifying the artifact."
    exit 1
  fi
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

The CI Debug build is expected to show package `com.salattime.lopyra`, `versionCode=1`, `versionName=1.0`, and an `Android Debug` certificate. The certificate fingerprint is tied to that CI build; verify the exact artifact rather than hardcoding a fingerprint from another run.

**WARNING — the next `adb uninstall` permanently removes Lopyra 1.0.83 and its private app data from this phone.** The JSON export is partial, not a full-app backup. Do not run the command unless the JSON file has been verified on this computer, both separate external copies exist and match it, and any unexported state has been separately recorded or is disposable. **Mandatory backup gate immediately before uninstall:** this block rechecks the host-computer files and requires an explicit typed confirmation. Do not bypass it:

```bash
if test -s "$BACKUP_JSON" &&
   python3 -m json.tool "$BACKUP_JSON" >/dev/null &&
   test -n "$EXPECTED_BACKUP_SHA256" &&
   [ "$(if command -v sha256sum >/dev/null 2>&1; then sha256sum "$BACKUP_JSON" | awk '{print $1}'; else shasum -a 256 "$BACKUP_JSON" | awk '{print $1}'; fi)" = "$EXPECTED_BACKUP_SHA256" ] &&
   test -s "$BACKUP_COPY" &&
   test -s "$BACKUP_COPY_2" &&
   cmp -s "$BACKUP_JSON" "$BACKUP_COPY" &&
   cmp -s "$BACKUP_JSON" "$BACKUP_COPY_2"; then
  read -r -p 'JSON export and both matching copies verified. Type UNINSTALL_1.0.83 to continue: ' CONFIRM
  if [ "$CONFIRM" = "UNINSTALL_1.0.83" ]; then
    adb -s "$SERIAL" shell am force-stop "$PACKAGE" &&
    adb -s "$SERIAL" uninstall "$PACKAGE"
  else
    echo "STOP: confirmation did not match; app was not uninstalled."
  fi
else
  echo "STOP: backup files are missing, invalid, or do not match; app was not uninstalled."
fi
```

The uninstall must return `Success`. It removes the app's private local data; the JSON copies recover only the subscriptions, budget and locale contained in that export. This procedure is for a disposable QA installation, not a no-risk backup guarantee.

## 3. Install the CI Debug APK as a fresh install

Do **not** use `adb install -r`. The package should already be uninstalled. ADB's `-t` option means **allow test packages** and is required when the APK's packaged manifest has `android:testOnly="true"`; it does not bypass signature or versionCode checks. At the Package Manager level, this flag is only needed to pass the test-only check when the packaged manifest actually marks the APK as test-only. If `android:testOnly` is absent, `-t` is simply redundant/harmless: it does not change the APK, set `testOnly`, weaken signature checks or bypass versionCode rules. AGP/Android Studio can produce test-only APKs for Run/test workflows, but the attribute is **not guaranteed for every Debug APK or every `assembleDebug` invocation**. The PR's current CI workflow runs `./gradlew assembleDebug` without explicitly enabling that mode, so inspect this exact APK manifest rather than assuming the attribute is present. Using `-t` remains safe either way. References: [ADB install options](https://developer.android.com/tools/adb#install) · [AOSP PackageManager `INSTALL_ALLOW_TEST`](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/core/java/android/content/pm/PackageManager.java) · [AOSP installer testOnly check](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/main/services/core/java/com/android/server/pm/InstallPackageHelper.java).

```bash
adb -s "$SERIAL" install -t "$DEBUG_APK"
```

Inspect the exact APK manifest on the workstation (no output means the attribute was not found; that alone is not an install failure):

```bash
"$ANDROID_HOME/build-tools/35.0.0/aapt" dump xmltree "$DEBUG_APK" AndroidManifest.xml | grep -i 'android:testOnly' || echo 'android:testOnly not present in this APK'
```

Official references: [ADB install options](https://developer.android.com/tools/adb#install) · [Build and run / test-only APK behavior](https://developer.android.com/build/build-for-release).

Expected output:

```text
Success
```

Record the installed version and launch the app:

```bash
adb -s "$SERIAL" shell dumpsys package "$PACKAGE" | grep -E 'versionName|versionCode'
adb -s "$SERIAL" shell monkey -p "$PACKAGE" 1
```

Confirm the app opens without a crash. Create one synthetic QA subscription and confirm it persists after force-stop/relaunch:

```bash
adb -s "$SERIAL" shell am force-stop "$PACKAGE"
adb -s "$SERIAL" shell monkey -p "$PACKAGE" 1
```

To import the JSON into the Debug installation, copy it to the phone's public Downloads folder:

```bash
test -s "$BACKUP_JSON" || { echo "STOP: source JSON is missing on this computer."; exit 1; }
ACTUAL_BACKUP_SHA256="$(if command -v sha256sum >/dev/null 2>&1; then sha256sum "$BACKUP_JSON" | awk '{print $1}'; else shasum -a 256 "$BACKUP_JSON" | awk '{print $1}'; fi)"
if [ -z "$EXPECTED_BACKUP_SHA256" ] || [ "$ACTUAL_BACKUP_SHA256" != "$EXPECTED_BACKUP_SHA256" ]; then
  echo "STOP: workstation JSON SHA-256 does not match the recorded export-time digest."
  exit 1
fi
adb -s "$SERIAL" push "$BACKUP_JSON" /sdcard/Download/lopyra-1.0.83-before-debug.json
adb -s "$SERIAL" shell ls -l /sdcard/Download/lopyra-1.0.83-before-debug.json
DEVICE_BACKUP_SHA256="$(adb -s "$SERIAL" shell sha256sum /sdcard/Download/lopyra-1.0.83-before-debug.json | tr -d '\r' | awk '{print $1}')"
if [ "$DEVICE_BACKUP_SHA256" != "$EXPECTED_BACKUP_SHA256" ]; then
  echo "STOP: copied phone JSON SHA-256 does not match the recorded export-time digest."
  exit 1
fi
```

Before importing, unlock the phone and open **Samsung My Files → Internal storage → Download**. Confirm that `lopyra-1.0.83-before-debug.json` is visibly listed and has a non-zero size consistent with the workstation copy. The `adb shell ls` check confirms the path exists, but the manual My Files check confirms it is visible through Samsung's file UI on this Android 13/14 device. If the file is not visible, **stop**; do not try the app import yet. Copy it again using MTP/USB file transfer into the phone's `Download` folder, refresh My Files and verify it there first. Then use the app's visible **Import JSON** action and select `lopyra-1.0.83-before-debug.json` from Downloads. **Import replaces the current subscription list; it is not a merge.** The synthetic subscription created during the fresh-install check will be removed unless it is included in the imported JSON, so record it as a separate test result before importing. Confirm subscriptions, budget and locale that are present in the export. Reminders and Google profile are not restored by this JSON.

## 4. Capture authentication-only log lines and start the Google Sign-In diagnostic flow

The native Java patch emits events using the actual Logcat tag `LopyraAuthNative`. The patch defines that exact value in `DIAGNOSTIC_TAG` and uses it in `Log.i` and `Log.w`. The JavaScript source `src/platform/google-auth.mjs` emits `console.info("[Lopyra Google Auth]", event)`: `[Lopyra Google Auth]` is the **message prefix**, not a Logcat tag. Android WebView console messages are surfaced under the `chromium` Logcat tag. The Python filter below matches the native tag, the JavaScript message prefix and the exact stage names emitted by the source; the native-only command intentionally excludes JavaScript events. `src/platform/auth-diagnostics.mjs` sets `AUTH_SIGN_IN_TIMEOUT_MS = 60000`; at 60 seconds `google-auth.mjs` emits `sign-in-timeout-possible-hang`, which is explicitly included in the filter below.

Clear the old Android log buffers immediately before the test:

```bash
adb -s "$SERIAL" logcat -c
```

**This clears diagnostic log-buffer entries only; it does not clear Lopyra app data.** It should be run after the JSON backup gate, as it removes earlier logs that may be useful for investigation.

In terminal A, capture the app's JavaScript/WebView and native authentication diagnostic events:

```bash
adb -s "$SERIAL" logcat -v threadtime | python3 -u -c '
import re, sys
pattern = re.compile(
    r"LopyraAuthNative|Lopyra Google Auth|"
    r"manager-import-start|prepare-(?:start|complete|failed)|"
    r"js-preflight(?:-failed)?|sign-in-start|sign-in-timeout-possible-hang|"
    r"native-(?:sign-in-start|link-start|activity-launch-requested|activity-launch-failed|result-received|plugin-call-resolve|plugin-call-reject)|"
    r"activity_result_code|js-promise-(?:resolve|reject)|profile-saved|sign-in-failed|"
    r"sign-out-(?:start|complete|failed)",
    re.IGNORECASE
)
for line in sys.stdin:
    if pattern.search(line):
        sys.stdout.write(line)
' | tee "$PWD/lopyra-auth-p0.log"
```

For **native-tag-only** output (native events only; it excludes WebView/JavaScript console records):

```bash
adb -s "$SERIAL" logcat -v threadtime -s LopyraAuthNative:I '*:S' | tee "$PWD/lopyra-native-auth.log"
```

While logging is running, unlock the phone, launch Lopyra if necessary, navigate to the Google Sign-In action and tap it once. Observe whether the Google chooser/activity opens or whether a preflight/prepare error occurs. Wait for the result or documented timeout; do not repeatedly tap while one request is pending. Stop capture with Ctrl+C after the attempt. Keep logs private and redact account/device-sensitive information before sharing them.

**Interpretation:** the purpose is to find the last diagnostic stage and where the flow stops (WebView preflight, auth manager import/prepare, native launch, Activity result, PluginCall resolve/reject). A visible chooser, `sign-in-start`, or `native-activity-launch-requested` is **not** proof of successful OAuth. OAuth success requires the expected Activity result, exactly one native resolve, matching JavaScript promise resolution and profile-saved event for the same correlation ID. If those do not appear, record the last event and keep the sign-in gate open. Follow P0-A1 through P0-A8 in `docs/1.0.84-release-gates.md` for the complete test.

## 5. Uninstall Debug after the test

After all Debug evidence has been collected, recheck the external JSON copies immediately before removing Debug. **WARNING — the next `adb uninstall` permanently removes the Debug app's private data, including the synthetic test subscription and any state created during testing.** Only the preverified JSON fields (subscriptions, budget and locale) can be restored; do not run this command if other test state must be retained.

```bash
if test -s "$BACKUP_JSON" &&
   python3 -m json.tool "$BACKUP_JSON" >/dev/null &&
   test -n "$EXPECTED_BACKUP_SHA256" &&
   [ "$(if command -v sha256sum >/dev/null 2>&1; then sha256sum "$BACKUP_JSON" | awk '{print $1}'; else shasum -a 256 "$BACKUP_JSON" | awk '{print $1}'; fi)" = "$EXPECTED_BACKUP_SHA256" ] &&
   test -s "$BACKUP_COPY" &&
   test -s "$BACKUP_COPY_2" &&
   cmp -s "$BACKUP_JSON" "$BACKUP_COPY" &&
   cmp -s "$BACKUP_JSON" "$BACKUP_COPY_2"; then
  read -r -p 'Both backup copies still match. Type UNINSTALL_DEBUG to continue: ' CONFIRM
  if [ "$CONFIRM" = "UNINSTALL_DEBUG" ]; then
    adb -s "$SERIAL" shell am force-stop "$PACKAGE" &&
    adb -s "$SERIAL" uninstall "$PACKAGE"
  else
    echo "STOP: confirmation did not match; Debug app was not uninstalled."
  fi
else
  echo "STOP: backup files are missing, invalid, or do not match; Debug app was not uninstalled."
fi
```

Expected output after confirmed uninstall is `Success`.

## 6. Reinstall Release-signed 1.0.83 and import the saved JSON

For a trusted single-APK 1.0.83 distribution:

```bash
test -s "$RELEASE_1083_APK"
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --verbose --print-certs "$RELEASE_1083_APK"
adb -s "$SERIAL" install -t "$RELEASE_1083_APK"
```

The APK must be the original trusted 1.0.83 Release-signed build, not a Debug build. If the original was installed from a split APK set, use the complete verified set with `adb install-multiple -t` (list every required APK explicitly) or reinstall the same 1.0.83 release from the previously confirmed trusted store/distribution channel. Do not assume that pulling only `base.apk` from a split install is sufficient.

If using the trusted store/distribution channel, complete the reinstall through that channel on the phone instead of running the single-APK command above. Confirm the package/version after reinstall:

```bash
adb -s "$SERIAL" shell dumpsys package "$PACKAGE" | grep -E 'versionName|versionCode'
adb -s "$SERIAL" shell monkey -p "$PACKAGE" 1
```

Copy the external JSON back to Downloads, then import it through the app UI:

```bash
test -s "$BACKUP_JSON" || { echo "STOP: source JSON is missing on this computer."; exit 1; }
ACTUAL_BACKUP_SHA256="$(if command -v sha256sum >/dev/null 2>&1; then sha256sum "$BACKUP_JSON" | awk '{print $1}'; else shasum -a 256 "$BACKUP_JSON" | awk '{print $1}'; fi)"
if [ -z "$EXPECTED_BACKUP_SHA256" ] || [ "$ACTUAL_BACKUP_SHA256" != "$EXPECTED_BACKUP_SHA256" ]; then
  echo "STOP: workstation JSON SHA-256 does not match the recorded export-time digest."
  exit 1
fi
adb -s "$SERIAL" push "$BACKUP_JSON" /sdcard/Download/lopyra-1.0.83-before-debug.json
adb -s "$SERIAL" shell ls -l /sdcard/Download/lopyra-1.0.83-before-debug.json
DEVICE_BACKUP_SHA256="$(adb -s "$SERIAL" shell sha256sum /sdcard/Download/lopyra-1.0.83-before-debug.json | tr -d '\\r' | awk '{print $1}')"
if [ "$DEVICE_BACKUP_SHA256" != "$EXPECTED_BACKUP_SHA256" ]; then
  echo "STOP: copied phone JSON SHA-256 does not match the recorded export-time digest."
  exit 1
fi
```

After the push, open **Samsung My Files → Internal storage → Download** and verify that `lopyra-1.0.83-before-debug.json` is visible and has a non-zero size matching the workstation file. If it is missing from My Files, stop and transfer it again through MTP/USB file transfer; do not attempt import until the file is visible. Then use **Import JSON** and select the file from Downloads. Confirm the expected subscriptions, budget and locale. Reconfigure/check reminder settings, notification permissions and Google account-link state separately because they are not contained in this JSON export. Keep the two external copies unchanged.

## 7. Restore Samsung security settings and stop conditions

After all ADB work is complete:
- Re-enable **Settings → Security and privacy → Auto Blocker** if it was disabled for this controlled test.
- Turn **USB debugging** off in Developer options if it is no longer needed. Keep Developer options/USB debugging enabled only while actively testing from a trusted computer.
- Disconnect the USB cable.

Never:
- uninstall before both external JSON copies have been validated and compared;
- run `adb shell pm clear com.salattime.lopyra`, `bmgr wipe` or factory reset for this test;
- install the CI Debug APK as an update over Release 1.0.83;
- assume JSON restores reminders, scheduled notifications, Google profile or all localStorage;
- proceed if the exact trusted 1.0.83 reinstall source is not available.

If fresh Debug installation fails **after** the Release app has been uninstalled, save the complete `adb install` output and package-installer/Logcat evidence. Do not label it a signing conflict without the actual installer error.

Record device model, Android version/API, build fingerprint, 1.0.83 version details, CI run ID, Debug APK SHA-256, Debug signer SHA-1, test results and log filenames. Do not commit personal authentication logs or user backup JSON to the public repository.
