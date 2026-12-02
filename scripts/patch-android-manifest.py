#!/usr/bin/env python3
"""Add Android's user-approved exact-alarm permission to the generated manifest."""
import re
import sys
from pathlib import Path

PERMISSION = '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />'


def patch_manifest(path: Path) -> bool:
    if not path.is_file():
        raise FileNotFoundError(f"Android manifest not found: {path}")
    content = path.read_text(encoding="utf-8")
    if "android.permission.SCHEDULE_EXACT_ALARM" in content:
        return False
    application = re.search(r"(?m)^([ \\t]*)<application\\b", content)
    if application is None:
        raise ValueError("Android manifest has no <application> element.")
    indent = application.group(1)
    insertion = f"{indent}{PERMISSION}\\n"
    path.write_text(content[:application.start()] + insertion + content[application.start():], encoding="utf-8")
    return True


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: patch-android-manifest.py android/app/src/main/AndroidManifest.xml")
    path = Path(sys.argv[1])
    changed = patch_manifest(path)
    print("added exact-alarm permission" if changed else "exact-alarm permission already present", path)


if __name__ == "__main__":
    main()
