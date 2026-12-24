import json
import re
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW_DIR = ROOT / ".github" / "workflows"
WORKFLOWS = sorted(WORKFLOW_DIR.glob("*.yml")) + sorted(WORKFLOW_DIR.glob("*.yaml"))
PINNED_VERSION = re.compile(r"^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$")


def workflow_texts():
    return {path.name: path.read_text(encoding="utf-8") for path in WORKFLOWS}


class ReproducibleInstallTests(unittest.TestCase):
    def test_package_lock_is_committed(self):
        self.assertTrue((ROOT / "package-lock.json").is_file())
        subprocess.run(
            ["git", "ls-files", "--error-unmatch", "package-lock.json"],
            cwd=ROOT, check=True, stdout=subprocess.DEVNULL,
        )

    def test_all_direct_dependencies_are_exactly_pinned(self):
        package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
        for section in ("dependencies", "devDependencies"):
            for name, version in package.get(section, {}).items():
                self.assertRegex(version, PINNED_VERSION, f"{section}.{name} must be an exact version")
        self.assertEqual(package.get("overrides", {}).get("tar"), "8.1.0")

    def test_lockfile_matches_declared_dependencies(self):
        package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
        lock = json.loads((ROOT / "package-lock.json").read_text(encoding="utf-8"))
        self.assertGreaterEqual(lock.get("lockfileVersion", 0), 2)
        root = lock.get("packages", {}).get("", {})
        self.assertEqual(root.get("dependencies"), package.get("dependencies"))
        self.assertEqual(root.get("devDependencies"), package.get("devDependencies"))
        tar_versions = {
            entry.get("version")
            for path, entry in lock.get("packages", {}).items()
            if path == "node_modules/tar" or path.endswith("/node_modules/tar")
        }
        self.assertEqual(tar_versions, {"8.1.0"})

    def test_every_workflow_uses_npm_ci_and_verifies_the_patch(self):
        for name, text in workflow_texts().items():
            if "npm ci" not in text:
                continue
            self.assertNotRegex(text, r"(?m)^\s*run:\s*npm install\b", name)
            self.assertIn("node scripts/verify-auth-plugin-patch.mjs", text, name)

    def test_no_workflow_claims_the_lockfile_is_untracked(self):
        for name, text in workflow_texts().items():
            self.assertNotIn("not tracked", text, name)
            self.assertNotIn("generated in CI", text, name)


class AndroidReleaseArtifactTests(unittest.TestCase):
    def setUp(self):
        self.release = (WORKFLOW_DIR / "android-release.yml").read_text(encoding="utf-8")
        self.debug = (WORKFLOW_DIR / "android.yml").read_text(encoding="utf-8")
        self.auth = (WORKFLOW_DIR / "android-auth-patch.yml").read_text(encoding="utf-8")

    def test_release_builds_and_verifies_both_apk_and_aab(self):
        self.assertIn("./gradlew assembleRelease", self.release)
        self.assertIn("./gradlew bundleRelease", self.release)
        self.assertIn("android/app/build/outputs/apk/release/app-release.apk", self.release)
        self.assertIn("android/app/build/outputs/bundle/release/app-release.aab", self.release)

    def test_aab_is_verified_with_jarsigner_and_keytool_not_apksigner(self):
        self.assertIn("jarsigner", self.release)
        self.assertIn("KEYTOOL", self.release)
        self.assertIn("-printcert -jarfile", self.release)
        self.assertIn("jar verified.", self.release)
        self.assertIn("LOPYRA_APK_SIGNER_SHA1", self.release)
        self.assertIn("^[[:space:]]*SHA1:", self.release)
        self.assertIn("^[A-F0-9]{40}$", self.release)
        self.assertNotIn("grep -c '^SHA1:'", self.release)
        # apksigner may verify the APK only; it must never be pointed at the AAB.
        for line in self.release.splitlines():
            if "apksigner" in line.lower() and ".aab" in line.lower():
                self.fail("apksigner must not be used on an AAB: " + line)

    def test_aab_verification_runs_after_bundle_release(self):
        self.assertLess(self.release.index("bundleRelease"), self.release.index("jar verified."))

    def test_release_verifies_apk_version_metadata(self):
        self.assertIn("Verify release APK version metadata", self.release)
        self.assertIn("aapt2", self.release)
        self.assertIn('json.load(open("release-version.json"))["versionCode"]', self.release)
        self.assertIn('json.load(open("release-version.json"))["versionName"]', self.release)
        self.assertLess(self.release.index("assembleRelease"), self.release.index("Verify release APK version metadata"))
        self.assertLess(self.release.index("Verify release APK version metadata"), self.release.index("bundleRelease"))

    def test_release_uploads_both_artifacts(self):
        self.assertIn("Upload signed release APK", self.release)
        self.assertIn("Upload signed release AAB", self.release)
        self.assertIn("LOPYRA_ARTIFACT_PREFIX: ${{ (github.ref == 'refs/heads/main' || startsWith(github.ref, 'refs/tags/v')) && 'lopyra-release' || 'lopyra-qa-candidate' }}", self.release)
        self.assertIn("name: ${{ env.LOPYRA_ARTIFACT_PREFIX }}-apk", self.release)
        self.assertIn("name: ${{ env.LOPYRA_ARTIFACT_PREFIX }}-aab", self.release)

    def test_release_workflow_does_not_upload_to_play(self):
        for forbidden in ("google-play", "publishBundle", "supply", "r0adkll", "fastlane"):
            self.assertNotIn(forbidden, self.release.lower())

    def test_every_android_build_applies_and_verifies_the_backup_policy(self):
        for name, text in (("android-release.yml", self.release), ("android.yml", self.debug),
                           ("android-auth-patch.yml", self.auth)):
            self.assertIn("python3 scripts/patch-android-manifest.py android/app/src/main/AndroidManifest.xml", text, name)
            self.assertIn(
                "python3 scripts/patch-android-manifest.py --check android/app/src/main/AndroidManifest.xml",
                text, name,
            )
            self.assertLess(
                text.index("patch-android-manifest.py android/app/src/main/AndroidManifest.xml"),
                text.index("patch-android-manifest.py --check"),
                name,
            )

    def test_release_uses_committed_version_source(self):
        self.assertIn("LOPYRA_RELEASE_VERSION_FILE: release-version.json", self.release)
        self.assertNotIn("LOPYRA_RUN_NUMBER", self.release)
        self.assertNotIn("LOPYRA_RUN_ATTEMPT", self.release)
        self.assertNotIn("LOPYRA_VERSION_NAME", self.release)
        self.assertNotIn("github.run_number", self.release)
        version = json.loads((ROOT / "release-version.json").read_text(encoding="utf-8"))
        self.assertEqual(version, {"versionName": "1.0.84", "versionCode": 1008401})

    def test_only_the_release_workflow_generates_versions(self):
        producers = [
            path.name for path in WORKFLOWS
            if "run: python3 scripts/prepare-android-release.py android/app/build.gradle"
            in path.read_text(encoding="utf-8")
        ]
        self.assertEqual(producers, ["android-release.yml"])

    def test_debug_workflows_publish_the_apk_signing_fingerprint(self):
        for name, text in (("android.yml", self.debug), ("android-auth-patch.yml", self.auth)):
            self.assertIn("Publish APK signing fingerprint", text, name)
            self.assertIn("--print-certs", text, name)
            # apksigner changed its label in build-tools 37, so the parser must use the
            # stable suffix that both "Signer #1 certificate ..." and "V2 Signer: certificate ..."
            # formats contain.
            self.assertIn("certificate SHA-1 digest:", text, name)
            self.assertIn("certificate SHA-256 digest:", text, name)
            self.assertNotIn("Signer #1 certificate SHA-1 digest:", text, name)
            self.assertIn("$GITHUB_STEP_SUMMARY", text, name)
            self.assertIn("com.salattime.lopyra", text, name)
            self.assertIn("Android OAuth client", text, name)
            self.assertIn("GOOGLE_WEB_CLIENT_ID", text, name)

    def test_debug_fingerprint_step_prints_no_key_material(self):
        for name, text in (("android.yml", self.debug), ("android-auth-patch.yml", self.auth)):
            start = text.index("Publish APK signing fingerprint")
            end = text.find("\n      - name:", start + 1)
            step = text[start:end if end != -1 else len(text)]
            for forbidden in ("storepass", "keypass", "keystoreBase64", "LOPYRA_SIGNING_JSON", "-export"):
                self.assertNotIn(forbidden.lower(), step.lower(), f"{name} leaks {forbidden}")

    def test_debug_fingerprint_is_published_after_the_build_and_before_upload(self):
        self.assertLess(
            self.debug.index("./gradlew assembleDebug"),
            self.debug.index("Publish APK signing fingerprint"),
        )
        self.assertLess(
            self.debug.index("Publish APK signing fingerprint"),
            self.debug.index("Upload debug APK"),
        )


if __name__ == "__main__":
    unittest.main()
