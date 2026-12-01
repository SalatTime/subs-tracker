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


class PrepareAndroidReleaseTests(unittest.TestCase):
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
                "ANDROID_VERSION_CODE": "42",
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
            self.assertIn("versionCode 42", patched)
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


if __name__ == "__main__":
    unittest.main()
