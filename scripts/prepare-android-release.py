#!/usr/bin/env python3
"""Prepare a reproducibly signed Lopyra Android release in GitHub Actions.

The private keystore is supplied only through the LOPYRA_SIGNING_JSON
repository secret. It is written to RUNNER_TEMP and is never committed.
"""
import base64
import binascii
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import NoReturn


def fail(message: str) -> NoReturn:
    print(f"::error::{message}")
    raise SystemExit(1)


def write_github_env(name: str, value: str) -> None:
    env_file = os.environ.get("GITHUB_ENV")
    if not env_file:
        fail("GITHUB_ENV is unavailable; this script must run inside GitHub Actions.")
    if "\n" in value or "\r" in value:
        fail(f"Refusing a multiline value for {name}.")
    with Path(env_file).open("a", encoding="utf-8") as handle:
        handle.write(f"{name}={value}\n")


def calculate_versioning(run_number_raw: str, run_attempt_raw: str, version_name_override: str = ""):
    try:
        run_number = int(run_number_raw)
        run_attempt = int(run_attempt_raw)
    except ValueError:
        fail("LOPYRA_RUN_NUMBER and LOPYRA_RUN_ATTEMPT must be integers.")
    if run_number < 1 or run_attempt < 1 or run_attempt > 99:
        fail("LOPYRA_RUN_NUMBER must be positive and LOPYRA_RUN_ATTEMPT must be between 1 and 99.")
    version_code = run_number * 100 + run_attempt
    if version_code < 1 or version_code > 2_100_000_000:
        fail("Computed versionCode is outside Android's supported range.")
    if version_name_override:
        if not re.fullmatch(r"\d+\.\d+\.\d+", version_name_override):
            fail("LOPYRA_VERSION_NAME must be a three-part numeric version such as 1.0.84.")
        version_name = version_name_override
    else:
        version_name = f"1.0.{run_number}"
    return version_code, version_name, run_number, run_attempt


def main() -> None:
    if len(sys.argv) != 2:
        fail("Usage: prepare-android-release.py android/app/build.gradle")

    secret_raw = os.environ.get("LOPYRA_SIGNING_JSON", "")
    if not secret_raw:
        fail("Missing GitHub Actions secret LOPYRA_SIGNING_JSON. See README Android release signing instructions.")

    try:
        secret = json.loads(secret_raw)
        encoded = secret["keystoreBase64"]
        store_password = secret["storePassword"]
        key_alias = secret["keyAlias"]
        key_password = secret["keyPassword"]
    except (json.JSONDecodeError, KeyError, TypeError):
        fail("LOPYRA_SIGNING_JSON is invalid. It must contain keystoreBase64, storePassword, keyAlias and keyPassword.")

    if not all(isinstance(v, str) and v for v in (encoded, store_password, key_alias, key_password)):
        fail("LOPYRA_SIGNING_JSON contains an empty signing value.")

    try:
        keystore_bytes = base64.b64decode(encoded, validate=True)
    except (ValueError, binascii.Error):
        fail("The keystoreBase64 field is not valid Base64.")

    if len(keystore_bytes) < 1024:
        fail("The decoded Android keystore is unexpectedly small.")

    runner_temp = os.environ.get("RUNNER_TEMP")
    if not runner_temp:
        fail("RUNNER_TEMP is unavailable.")
    keystore_path = Path(runner_temp) / "lopyra-release-signing.jks"
    keystore_path.write_bytes(keystore_bytes)
    try:
        keystore_path.chmod(0o600)
    except OSError:
        pass

    check = subprocess.run(
        [
            "keytool", "-list", "-keystore", str(keystore_path),
            "-storepass", store_password, "-alias", key_alias
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    if check.returncode != 0:
        fail("The signing keystore, password or alias could not be validated.")

    gradle_path = Path(sys.argv[1])
    if not gradle_path.is_file():
        fail(f"Android Gradle file not found: {gradle_path}")

    gradle = gradle_path.read_text(encoding="utf-8")
    run_number_raw = os.environ.get("LOPYRA_RUN_NUMBER", "")
    run_attempt_raw = os.environ.get("LOPYRA_RUN_ATTEMPT", "")
    version_name_override = os.environ.get("LOPYRA_VERSION_NAME", "").strip()
    version_code, version_name, run_number, run_attempt = calculate_versioning(
        run_number_raw, run_attempt_raw, version_name_override
    )

    code_matches = list(re.finditer(r"(?m)^([ \t]*)versionCode[ \t]+\d+[ \t]*$", gradle))
    name_matches = list(re.finditer(r'(?m)^([ \t]*)versionName[ \t]+"[^"]*"[ \t]*$', gradle))
    if len(code_matches) != 1 or len(name_matches) != 1:
        fail("Unexpected Capacitor Gradle template: expected exactly one versionCode and versionName.")

    code_match = code_matches[0]
    gradle = (
        gradle[:code_match.start()] +
        f"{code_match.group(1)}versionCode {version_code}" +
        gradle[code_match.end():]
    )
    name_matches = list(re.finditer(r'(?m)^([ \t]*)versionName[ \t]+"[^"]*"[ \t]*$', gradle))
    if len(name_matches) != 1:
        fail("Could not locate a single versionName after updating versionCode.")
    name_match = name_matches[0]
    gradle = (
        gradle[:name_match.start()] +
        f'{name_match.group(1)}versionName "{version_name}"' +
        gradle[name_match.end():]
    )

    if "signingConfigs {" in gradle or "signingConfig signingConfigs.release" in gradle:
        fail("Signing configuration already exists; refusing to apply it twice.")

    build_types_marker = "    buildTypes {"
    release_marker = "        release {"
    if gradle.count(build_types_marker) != 1 or gradle.count(release_marker) != 1:
        fail("Unexpected Capacitor Gradle template: could not locate a single release build type.")

    signing_block = """    signingConfigs {
        release {
            storeFile file(System.getenv("ANDROID_KEYSTORE_PATH"))
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }

"""
    gradle = gradle.replace(build_types_marker, signing_block + build_types_marker, 1)
    build_types_position = gradle.index(build_types_marker)
    release_position = gradle.find(release_marker, build_types_position + len(build_types_marker))
    if release_position < 0:
        fail("Could not locate the release build type after inserting signing configuration.")
    release_line_end = gradle.find("\n", release_position)
    if release_line_end < 0:
        fail("Malformed release build type declaration.")
    gradle = (
        gradle[:release_line_end + 1] +
        "            signingConfig signingConfigs.release\n" +
        gradle[release_line_end + 1:]
    )
    gradle_path.write_text(gradle, encoding="utf-8")

    for secret_value in (store_password, key_password):
        print(f"::add-mask::{secret_value}")

    write_github_env("ANDROID_KEYSTORE_PATH", str(keystore_path))
    write_github_env("ANDROID_KEYSTORE_PASSWORD", store_password)
    write_github_env("ANDROID_KEY_ALIAS", key_alias)
    write_github_env("ANDROID_KEY_PASSWORD", key_password)

    print(
        f"Configured persistent Lopyra signing; versionCode={version_code}, "
        f"versionName={version_name}, run_number={run_number}, run_attempt={run_attempt}."
    )


if __name__ == "__main__":
    main()
