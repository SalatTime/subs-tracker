#!/usr/bin/env python3
"""Verify the generated MainActivity against the pinned Capacitor Android template."""
import hashlib
import json
import re
import sys
from pathlib import Path

EXPECTED_CAPACITOR_VERSION = "7.6.11"
EXPECTED_TEMPLATE_SHA256 = "d4fce91b2efb5e6aa6b6120fa1e4dc9e9367989ed5a1ed4c9c1fc57c13f6e04a"


def normalized_template(source: str) -> str:
    source = re.sub(r"(?m)^package\s+[^;]+;\s*", "package __PACKAGE__;\n\n", source, count=1)
    return source.replace("\r\n", "\n").strip() + "\n"


def validate(package_json: Path, android_root: Path) -> str:
    package = json.loads(package_json.read_text(encoding="utf-8"))
    dependencies = {**package.get("dependencies", {}), **package.get("devDependencies", {})}
    versions = [dependencies.get(name) for name in (
        "@capacitor/android", "@capacitor/core", "@capacitor/cli"
    )]
    if versions != [EXPECTED_CAPACITOR_VERSION] * 3:
        raise ValueError(
            f"Expected @capacitor/android, core and cli all at {EXPECTED_CAPACITOR_VERSION}; got {versions}"
        )
    java_root = android_root / "app" / "src" / "main" / "java"
    candidates = list(java_root.rglob("MainActivity.java")) if java_root.exists() else []
    if len(candidates) != 1:
        raise ValueError(f"Expected exactly one generated MainActivity.java, found {len(candidates)}")
    source = candidates[0].read_text(encoding="utf-8")
    if "import com.getcapacitor.BridgeActivity;" not in source or not re.search(
        r"class\s+MainActivity\s+extends\s+BridgeActivity", source
    ):
        raise ValueError("MainActivity must continue to extend Capacitor BridgeActivity.")
    if re.search(r"onActivityResult\s*\(", source):
        raise ValueError("MainActivity must not override onActivityResult; use the plugin ActivityCallback.")
    digest = hashlib.sha256(normalized_template(source).encode("utf-8")).hexdigest()
    if digest != EXPECTED_TEMPLATE_SHA256:
        raise ValueError(
            f"Generated MainActivity differs from the pinned Capacitor {EXPECTED_CAPACITOR_VERSION} template: {digest}"
        )
    return digest


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("Usage: check-android-mainactivity.py package.json android")
    digest = validate(Path(sys.argv[1]), Path(sys.argv[2]))
    print(f"Capacitor MainActivity template verified: {EXPECTED_CAPACITOR_VERSION} sha256={digest}")


if __name__ == "__main__":
    main()
