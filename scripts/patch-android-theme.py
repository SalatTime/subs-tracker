import sys, xml.etree.ElementTree as ET
from pathlib import Path
vals = {"android:statusBarColor": "#131313", "android:navigationBarColor": "#131313", "android:windowLightStatusBar": "false"}
files = [Path(a) for a in sys.argv[1:]]
if not files:
    raise SystemExit("No styles.xml given")
# AppCompat reads these from the app resources, so override Capacitor's indigo
# defaults with the Lopyra palette instead of leaving a blue accent on controls.
colors = files[0].parent / "colors.xml"
colors.write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<resources>\n'
    '    <color name="colorPrimary">#F55C14</color>\n'
    '    <color name="colorPrimaryDark">#131313</color>\n'
    '    <color name="colorAccent">#F55C14</color>\n'
    '</resources>\n',
    encoding="utf-8",
)
print("patched", colors)
launcher_background = files[0].parent / "ic_launcher_background.xml"
if launcher_background.exists():
    launcher_background.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n'
        '    <color name="ic_launcher_background">#F55C14</color>\n'
        '</resources>\n',
        encoding="utf-8",
    )
    print("patched", launcher_background)
for f in files:
    tree = ET.parse(f)
    for style in tree.getroot().findall("style"):
        for name, value in vals.items():
            item = next((i for i in style.findall("item") if i.get("name") == name), None)
            if item is None:
                item = ET.SubElement(style, "item", {"name": name})
            item.text = value
    ET.indent(tree, space="    ")
    tree.write(f, encoding="utf-8", xml_declaration=True)
    print("patched", f)
