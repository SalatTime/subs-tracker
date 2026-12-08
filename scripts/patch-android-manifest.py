#!/usr/bin/env python3
"""Patch Android's generated manifest and explicitly disable system data backup."""
import re
import sys
import xml.etree.ElementTree as ET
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
ANDROID_NS = "{http://schemas.android.com/apk/res/android}"
EXACT_ALARM_PERMISSION = "android.permission.SCHEDULE_EXACT_ALARM"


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


def _parse_xml(path: Path) -> ET.Element:
    try:
        return ET.parse(path).getroot()
    except (ET.ParseError, OSError) as error:
        raise ValueError(f"Cannot parse generated Android XML: {path}") from error


def _assert_backup_excludes(root: ET.Element, section: str | None = None) -> None:
    container = root.find(section) if section else root
    if container is None:
        raise ValueError(f"Generated backup rules are missing <{section}>.")
    excludes = container.findall("exclude")
    domains = sorted(exclude.get("domain", "") for exclude in excludes)
    paths = {exclude.get("path", "") for exclude in excludes}
    if domains != sorted(BACKUP_DOMAINS) or paths != {"."}:
        raise ValueError(
            f"Generated <{section or root.tag}> rules must exclude "
            f"{', '.join(BACKUP_DOMAINS)} at path '.', found {domains} at {sorted(paths)}."
        )


def verify_manifest(path: Path) -> None:
    """Fail unless the generated manifest and both backup rule files enforce local-only data."""
    if not path.is_file():
        raise FileNotFoundError(f"Android manifest not found: {path}")
    root = _parse_xml(path)
    if root.tag != "manifest":
        raise ValueError("Generated Android manifest root must be <manifest>.")
    application = root.find("application")
    if application is None:
        raise ValueError("Generated Android manifest has no <application> element.")

    for name, expected in BACKUP_ATTRIBUTES.items():
        attribute = ANDROID_NS + name.split(":", 1)[1]
        actual = application.get(attribute)
        if actual != expected:
            raise ValueError(
                f"Generated manifest {name} must be {expected!r}, found {actual!r}."
            )

    permissions = [
        item.get(ANDROID_NS + "name")
        for item in root.findall("uses-permission")
    ]
    if permissions.count(EXACT_ALARM_PERMISSION) != 1:
        raise ValueError(
            "Generated manifest must declare android.permission.SCHEDULE_EXACT_ALARM exactly once."
        )

    xml_dir = path.parent / "res" / "xml"
    legacy_rules = xml_dir / "lopyra_full_backup_rules.xml"
    modern_rules = xml_dir / "lopyra_data_extraction_rules.xml"
    if not legacy_rules.is_file() or legacy_rules.read_text(encoding="utf-8") != full_backup_rules():
        raise ValueError("Generated lopyra_full_backup_rules.xml is missing or differs from the policy.")
    if not modern_rules.is_file() or modern_rules.read_text(encoding="utf-8") != data_extraction_rules():
        raise ValueError("Generated lopyra_data_extraction_rules.xml is missing or differs from the policy.")

    legacy_root = _parse_xml(legacy_rules)
    if legacy_root.tag != "full-backup-content":
        raise ValueError("lopyra_full_backup_rules.xml must use <full-backup-content>.")
    _assert_backup_excludes(legacy_root)

    modern_root = _parse_xml(modern_rules)
    if modern_root.tag != "data-extraction-rules":
        raise ValueError("lopyra_data_extraction_rules.xml must use <data-extraction-rules>.")
    _assert_backup_excludes(modern_root, "cloud-backup")
    _assert_backup_excludes(modern_root, "device-transfer")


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
    arguments = sys.argv[1:]
    check_only = bool(arguments) and arguments[0] == "--check"
    if check_only:
        arguments = arguments[1:]
    if len(arguments) != 1:
        raise SystemExit(
            "Usage: patch-android-manifest.py [--check] android/app/src/main/AndroidManifest.xml"
        )
    path = Path(arguments[0])
    if check_only:
        verify_manifest(path)
        print("Verified local-only Android backup policy and exact-alarm permission", path)
        return
    changed = patch_manifest(path)
    verify_manifest(path)
    print("configured local-only Android data and exact-alarm permission" if changed else
          "Android manifest and backup rules already have the required settings", path)


if __name__ == "__main__":
    main()
