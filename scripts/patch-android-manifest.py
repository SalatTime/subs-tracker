#!/usr/bin/env python3
"""Patch the generated manifest for exact alarms and local-only app data."""
import sys
from pathlib import Path
import re

PERMISSION = '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />'
APPLICATION = re.compile(r"<application\\b[^>]*>", re.DOTALL)
ALLOW_BACKUP = re.compile(r"""android:allowBackup\\s*=\\s*(?:"[^"]*"|'[^']*')""")


def patch_manifest(path: Path) -> bool:
    if not path.is_file():
        raise FileNotFoundError(f"Android manifest not found: {path}")
    content = path.read_text(encoding="utf-8")
    application_match = APPLICATION.search(content)
    if not application_match:
        raise ValueError("Android manifest has no <application> element.")

    application_tag = application_match.group(0)
    backup_match = ALLOW_BACKUP.search(application_tag)
    if backup_match:
        updated_tag = ALLOW_BACKUP.sub('android:allowBackup="false"', application_tag, count=1)
    else:
        updated_tag = application_tag.replace(
            "<application", '<application android:allowBackup="false"', 1
        )
    updated = content[:application_match.start()] + updated_tag + content[application_match.end():]

    if PERMISSION not in updated:
        application_position = updated.find("<application")
        line_start = updated.rfind("\\n", 0, application_position) + 1
        indent = updated[line_start:application_position]
        if indent.strip():
            raise ValueError("The <application> element must start on its own line.")
        updated = updated[:application_position] + indent + PERMISSION + "\\n" + updated[application_position:]

    changed = updated != content
    if changed:
        path.write_text(updated, encoding="utf-8")
    return changed


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: patch-android-manifest.py android/app/src/main/AndroidManifest.xml")
    path = Path(sys.argv[1])
    changed = patch_manifest(path)
    print("patched local-data backup policy and exact-alarm permission" if changed else
          "Android manifest already has the required settings", path)


if __name__ == "__main__":
    main()
