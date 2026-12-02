#!/usr/bin/env python3
"""Add Android 13+ themed monochrome layers to Capacitor adaptive launcher icons."""
import shutil
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ANDROID_NS = "http://schemas.android.com/apk/res/android"
ET.register_namespace("android", ANDROID_NS)

if len(sys.argv) != 2:
    raise SystemExit("Usage: patch-android-icons.py android/app/src/main/res")

res = Path(sys.argv[1])
source = Path("assets/icon-monochrome.png")
if not source.is_file():
    raise SystemExit("Missing generated assets/icon-monochrome.png")

destination = res / "drawable-nodpi" / "ic_launcher_monochrome.png"
destination.parent.mkdir(parents=True, exist_ok=True)
shutil.copyfile(source, destination)

candidates = sorted((res / "mipmap-anydpi-v26").glob("ic_launcher*.xml"))
found = []
for path in candidates:
    tree = ET.parse(path)
    root = tree.getroot()
    if not root.tag.endswith("adaptive-icon"):
        continue
    tag = f"{{{ANDROID_NS}}}monochrome"
    attribute = f"{{{ANDROID_NS}}}drawable"
    element = root.find(tag)
    if element is None:
        element = ET.SubElement(root, tag)
    element.set(attribute, "@drawable/ic_launcher_monochrome")
    ET.indent(tree, space="    ")
    tree.write(path, encoding="utf-8", xml_declaration=True)
    found.append(path.name)

if not found:
    raise SystemExit("Capacitor adaptive launcher XML was not found under mipmap-anydpi-v26.")

print("Added Android themed monochrome icon to: " + ", ".join(found))
