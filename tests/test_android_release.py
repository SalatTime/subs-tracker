import base64
import importlib.util
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock


SCRIPT_PATH = Path("scripts/prepare-android-release.py")
SPEC = importlib.util.spec_from_file_location("prepare_android_release", SCRIPT_PATH)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

MANIFEST_SCRIPT_PATH = Path("scripts/patch-android-manifest.py")
MANIFEST_SPEC = importlib.util.spec_from_file_location("patch_android_manifest", MANIFEST_SCRIPT_PATH)
MANIFEST_MODULE = importlib.util.module_from_spec(MANIFEST_SPEC)
MANIFEST_SPEC.loader.exec_module(MANIFEST_MODULE)


class PrepareAndroidReleaseTests(unittest.TestCase):
    def test_only_one_workflow_generates_release_version_codes(self):
        workflow_dir = Path(".github/workflows")
        workflow_files = sorted(workflow_dir.glob("*.yml")) + sorted(workflow_dir.glob("*.yaml"))
        producers = []
        for workflow_path in workflow_files:
            workflow_text = workflow_path.read_text(encoding="utf-8")
            # A syntax-only py_compile reference is not a producer; count the actual execution command.
            if "run: python3 scripts/prepare-android-release.py android/app/build.gradle" in workflow_text:
                self.assertIn("LOPYRA_RUN_NUMBER:", workflow_text)
                self.assertIn("LOPYRA_RUN_ATTEMPT:", workflow_text)
                producers.append(workflow_path.as_posix())

        self.assertEqual(
            producers,
            [".github/workflows/android-release.yml"],
            "Only the single Android release workflow may execute the version generator. "
            "A second producer would have an independent run_number counter and could collide.",
        )

    def test_run_attempt_prevents_version_code_collision(self):
        self.assertEqual(MODULE.calculate_versioning("42", "1"), (4201, "1.0.42", 42, 1))
        self.assertEqual(MODULE.calculate_versioning("42", "2"), (4202, "1.0.42", 42, 2))
        self.assertNotEqual(
            MODULE.calculate_versioning("42", "1")[0],
            MODULE.calculate_versioning("42", "2")[0]
        )
        with self.assertRaises(SystemExit):
            MODULE.calculate_versioning("42", "100")

    def test_version_name_override_keeps_run_number_version_code_monotonic(self):
        self.assertEqual(
            MODULE.calculate_versioning("101", "1", "1.0.84"),
            (10101, "1.0.84", 101, 1)
        )
        self.assertGreater(
            MODULE.calculate_versioning("101", "1", "1.0.84")[0],
            MODULE.calculate_versioning("100", "1", "1.0.84")[0]
        )

    def test_invalid_version_name_override_is_rejected(self):
        for value in ("1.0", "v1.0.84", "1.0.84-beta", "1.0.84\n2.0.0"):
            with self.assertRaises(SystemExit):
                MODULE.calculate_versioning("101", "1", value)

    def test_patches_version_and_adds_persistent_release_signing(self):
        with tempfile.TemporaryDirectory() as temp:
            temp_path = Path(temp)
            gradle_path = temp_path / "build.gradle"
            env_file = temp_path / "github-env"
            gradle_path.write_text(
                """apply plugin: 'com.android.application'

android {
    defaultConfig {
        applicationId "com.salattime.lopyra"
        versionCode 1
        versionName "1.0"
    }
    buildTypes {
        release {
            minifyEnabled false
        }
    }
}
""",
                encoding="utf-8",
            )

            secret = {
                "keystoreBase64": base64.b64encode(b"test-keystore-bytes" * 100).decode("ascii"),
                "storePassword": "store-pass",
                "keyAlias": "lopyra-release",
                "keyPassword": "key-pass",
            }

            env = {
                "LOPYRA_SIGNING_JSON": json.dumps(secret),
                "LOPYRA_RUN_NUMBER": "42",
                "LOPYRA_RUN_ATTEMPT": "1",
                "RUNNER_TEMP": str(temp_path),
                "GITHUB_ENV": str(env_file),
            }

            with (
                mock.patch.dict(os.environ, env, clear=False),
                mock.patch.object(sys, "argv", [str(SCRIPT_PATH), str(gradle_path)]),
                mock.patch.object(MODULE.subprocess, "run", return_value=mock.Mock(returncode=0)),
                mock.patch("builtins.print"),
            ):
                MODULE.main()

            patched = gradle_path.read_text(encoding="utf-8")
            self.assertIn("versionCode 4201", patched)
            self.assertIn('versionName "1.0.42"', patched)
            self.assertIn("signingConfigs {", patched)
            self.assertIn("signingConfig signingConfigs.release", patched)
            self.assertIn('applicationId "com.salattime.lopyra"', patched)
            self.assertTrue((temp_path / "lopyra-release-signing.jks").exists())

            exported = env_file.read_text(encoding="utf-8")
            self.assertIn("ANDROID_KEY_ALIAS=lopyra-release", exported)
            self.assertIn("ANDROID_KEYSTORE_PASSWORD=store-pass", exported)
            self.assertIn("ANDROID_KEY_PASSWORD=key-pass", exported)

    def test_fails_when_signing_secret_is_missing(self):
        with (
            mock.patch.dict(
                os.environ,
                {
                    "LOPYRA_SIGNING_JSON": "",
                    "RUNNER_TEMP": "/tmp",
                    "GITHUB_ENV": "/tmp/lopyra-github-env-test",
                },
                clear=False,
            ),
            mock.patch.object(sys, "argv", [str(SCRIPT_PATH), "unused.gradle"]),
            mock.patch("builtins.print"),
        ):
            with self.assertRaises(SystemExit):
                MODULE.main()


class PatchAndroidManifestTests(unittest.TestCase):
    def test_disables_android_backup_and_adds_exact_alarm_permission_idempotently(self):
        with tempfile.TemporaryDirectory() as temp:
            manifest = Path(temp) / "AndroidManifest.xml"
            manifest.write_text(
                """<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application
        android:allowBackup="true"
        android:label="@string/app_name">
    </application>
</manifest>
""",
                encoding="utf-8",
            )
            self.assertTrue(MANIFEST_MODULE.patch_manifest(manifest))
            patched = manifest.read_text(encoding="utf-8")
            self.assertIn('android:allowBackup="false"', patched)
            self.assertNotIn('android:allowBackup="true"', patched)
            self.assertIn('android:fullBackupContent="@xml/lopyra_full_backup_rules"', patched)
            self.assertIn('android:dataExtractionRules="@xml/lopyra_data_extraction_rules"', patched)
            self.assertEqual(patched.count("android.permission.SCHEDULE_EXACT_ALARM"), 1)

            import xml.etree.ElementTree as ET
            legacy_rules = manifest.parent / "res" / "xml" / "lopyra_full_backup_rules.xml"
            modern_rules = manifest.parent / "res" / "xml" / "lopyra_data_extraction_rules.xml"
            legacy_root = ET.parse(legacy_rules).getroot()
            modern_root = ET.parse(modern_rules).getroot()
            self.assertEqual(legacy_root.tag, "full-backup-content")
            self.assertEqual(modern_root.tag, "data-extraction-rules")
            self.assertEqual(len(modern_root.find("cloud-backup")), 5)
            self.assertEqual(len(modern_root.find("device-transfer")), 5)
            self.assertFalse(MANIFEST_MODULE.patch_manifest(manifest))

    def test_inserts_allow_backup_false_when_attribute_is_missing(self):
        with tempfile.TemporaryDirectory() as temp:
            manifest = Path(temp) / "AndroidManifest.xml"
            manifest.write_text(
                """<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="@string/app_name">
    </application>
</manifest>
""",
                encoding="utf-8",
            )
            MANIFEST_MODULE.patch_manifest(manifest)
            self.assertIn('android:allowBackup="false"', manifest.read_text(encoding="utf-8"))


class VerifyAndroidManifestTests(unittest.TestCase):
    def _patched_manifest(self, temp):
        manifest = Path(temp) / "AndroidManifest.xml"
        manifest.write_text(
            """<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:label="@string/app_name">
    </application>
</manifest>
""",
            encoding="utf-8",
        )
        MANIFEST_MODULE.patch_manifest(manifest)
        MANIFEST_MODULE.verify_manifest(manifest)
        return manifest

    def test_verify_accepts_the_generated_policy(self):
        with tempfile.TemporaryDirectory() as temp:
            manifest = self._patched_manifest(temp)
            before = manifest.read_text(encoding="utf-8")
            MANIFEST_MODULE.verify_manifest(manifest)
            self.assertEqual(manifest.read_text(encoding="utf-8"), before)

    def test_verify_rejects_allow_backup_true(self):
        with tempfile.TemporaryDirectory() as temp:
            manifest = self._patched_manifest(temp)
            manifest.write_text(
                manifest.read_text(encoding="utf-8").replace(
                    'android:allowBackup="false"', 'android:allowBackup="true"'
                ),
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                MANIFEST_MODULE.verify_manifest(manifest)

    def test_verify_rejects_missing_or_reduced_backup_rules(self):
        with tempfile.TemporaryDirectory() as temp:
            manifest = self._patched_manifest(temp)
            modern_rules = manifest.parent / "res" / "xml" / "lopyra_data_extraction_rules.xml"
            modern_rules.write_text(
                """<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
    <cloud-backup>
        <exclude domain="root" path="." />
    </cloud-backup>
    <device-transfer>
        <exclude domain="root" path="." />
    </device-transfer>
</data-extraction-rules>
""",
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                MANIFEST_MODULE.verify_manifest(manifest)

    def test_verify_rejects_missing_exact_alarm_permission(self):
        with tempfile.TemporaryDirectory() as temp:
            manifest = self._patched_manifest(temp)
            manifest.write_text(
                manifest.read_text(encoding="utf-8").replace(
                    '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />',
                    ""
                ),
                encoding="utf-8",
            )
            with self.assertRaises(ValueError):
                MANIFEST_MODULE.verify_manifest(manifest)


if __name__ == "__main__":
    unittest.main()
