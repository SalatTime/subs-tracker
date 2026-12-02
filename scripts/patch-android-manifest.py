#!/usr/bin/env python3
"""Patch Android's generated manifest and explicitly disable system data backup."""
import re
import sys
from pathlib import Path

PERMISSION = '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />'
APPLICATION = re.compile(r"<application\b[^>]*>", re.DOTALL)
ATTR_VALUE = r'(?:"[^"]*"|\'[^\']*\')'
BACKUP_ATTRIBUTES = {
    "android:allowBackup": "false",
    "android:fullBackupContent": "@xml/lopyra_full_backup_rules",
    "android:dataExtractionRules": "@xml/lopyra_data_extraction_rules",
}
BACKUP_DOMAINS = ("root", "file", "database", "sharedpref", "external")


def set_application_attribute(tag: str, name: str, value: str) -> str:
    attribute = re.compile(re.escape(name) + r"\s*=\s*" + ATTR_VALUE)
    replacement = f'{name}="{value}"'
    if attribute.search(tag):
        return attribute.sub(replacement, tag, count=1)
    return tag.replace("<application", "<application " + replacement, 1)


def full_backup_rules() -> str:
    excludes = "\n".join(
        f'    <exclude domain="{domain}" path="." />' for domain in BACKUP_DOMAINS
    )
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<full-backup-content>\n"
        f"{excludes}\n"
        "</full-backup-content>\n"
    )


def data_extraction_rules() -> str:
    excludes = "\n".join(
        f'        <exclude domain="{domain}" path="." />' for domain in BACKUP_DOMAINS
    )
    return (
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<data-extraction-rules>\n"
        "    <cloud-backup>\n"
        f"{excludes}\n"
        "    </cloud-backup>\n"
        "    <device-transfer>\n"
        f"{excludes}\n"
        "    </device-transfer>\n"
        "</data-extraction-rules>\n"
    )


def patch_manifest(path: Path) -> bool:
    if not path.is_file():
        raise FileNotFoundError(f"Android manifest not found: {path}")
    content = path.read_text(encoding="utf-8")
    application_match = APPLICATION.search(content)
    if not application_match:
        raise ValueError("Android manifest has no <application> element.")

    application_tag = application_match.group(0)
    updated_tag = application_tag
    for name, value in BACKUP_ATTRIBUTES.items():
        updated_tag = set_application_attribute(updated_tag, name, value)
    updated = content[:application_match.start()] + updated_tag + content[application_match.end():]

    if PERMISSION not in updated:
        application_position = updated.find("<application")
        line_start = updated.rfind("\n", 0, application_position) + 1
        indent = updated[line_start:application_position]
        if indent.strip():
            raise ValueError("The <application> element must start on its own line.")
        updated = updated[:application_position] + indent + PERMISSION + "\n" + updated[application_position:]

    changed = updated != content
    if changed:
        path.write_text(updated, encoding="utf-8")

    xml_dir = path.parent / "res" / "xml"
    xml_dir.mkdir(parents=True, exist_ok=True)
    required_files = {
        xml_dir / "lopyra_full_backup_rules.xml": full_backup_rules(),
        xml_dir / "lopyra_data_extraction_rules.xml": data_extraction_rules(),
    }
    for target, expected in required_files.items():
        if not target.is_file() or target.read_text(encoding="utf-8") != expected:
            target.write_text(expected, encoding="utf-8")
            changed = True

    return changed


def main() -> None:
    if len(sys.argv) != 2:
        raise SystemExit("Usage: patch-android-manifest.py android/app/src/main/AndroidManifest.xml")
    path = Path(sys.argv[1])
    changed = patch_manifest(path)
    print("configured local-only Android data and exact-alarm permission" if changed else
          "Android manifest and backup rules already have the required settings", path)


if __name__ == "__main__":
    main()
