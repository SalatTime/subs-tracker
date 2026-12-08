import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

SCRIPT_PATH = Path("scripts/check-android-mainactivity.py")
SPEC = importlib.util.spec_from_file_location("check_android_mainactivity", SCRIPT_PATH)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

TEMPLATE = """package com.salattime.lopyra;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {}
"""


class MainActivityTemplateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.package = self.root / "package.json"
        self.android = self.root / "android"
        self.java = self.android / "app" / "src" / "main" / "java" / "com" / "salattime" / "lopyra" / "MainActivity.java"
        self.java.parent.mkdir(parents=True)
        self.java.write_text(TEMPLATE, encoding="utf-8")
        self.package.write_text(json.dumps({
            "dependencies": {"@capacitor/android": "7.6.11", "@capacitor/core": "7.6.11"},
            "devDependencies": {"@capacitor/cli": "7.6.11"}
        }), encoding="utf-8")

    def tearDown(self):
        self.temp.cleanup()

    def test_accepts_the_pinned_template_and_bridge_activity(self):
        self.assertEqual(MODULE.validate(self.package, self.android), MODULE.EXPECTED_TEMPLATE_SHA256)

    def test_rejects_main_activity_replacing_bridge_activity(self):
        self.java.write_text(TEMPLATE.replace("extends BridgeActivity", "extends Activity"), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "BridgeActivity"):
            MODULE.validate(self.package, self.android)

    def test_rejects_activity_result_override(self):
        self.java.write_text(TEMPLATE.replace("{}", "{ protected void onActivityResult(int a, int b, android.content.Intent c) {} }"), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "onActivityResult"):
            MODULE.validate(self.package, self.android)

    def test_rejects_capacitor_version_drift(self):
        package = json.loads(self.package.read_text(encoding="utf-8"))
        package["dependencies"]["@capacitor/core"] = "7.6.12"
        self.package.write_text(json.dumps(package), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "Expected"):
            MODULE.validate(self.package, self.android)


if __name__ == "__main__":
    unittest.main()
