import sys, xml.etree.ElementTree as ET
from pathlib import Path
vals = {"android:statusBarColor": "#062E34", "android:navigationBarColor": "#062E34", "android:windowLightStatusBar": "false"}
files = [Path(a) for a in sys.argv[1:]]
if not files:
    raise SystemExit("No styles.xml given")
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
