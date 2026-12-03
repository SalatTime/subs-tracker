import importlib.util
import tempfile
import unittest
from pathlib import Path

SCRIPT_PATH = Path("scripts/patch-google-diagnostics.py")
SPEC = importlib.util.spec_from_file_location("patch_google_diagnostics", SCRIPT_PATH)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class PatchGoogleDiagnosticsTests(unittest.TestCase):
    def test_embeds_valid_sha1_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as temp:
            html = Path(temp) / "index.html"
            html.write_text("<html><head></head><body></body></html>", encoding="utf-8")
            fingerprint = "aa:bb:cc:dd:ee:ff:00:11:22:33:44:55:66:77:88:99:aa:bb:cc:dd"
            self.assertTrue(MODULE.patch(html, fingerprint))
            content = html.read_text(encoding="utf-8")
            self.assertIn(fingerprint.upper(), content)
            self.assertFalse(MODULE.patch(html, fingerprint))
            self.assertEqual(content, html.read_text(encoding="utf-8"))

    def test_rejects_invalid_fingerprint(self):
        with tempfile.TemporaryDirectory() as temp:
            html = Path(temp) / "index.html"
            html.write_text("<html><head></head></html>", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "SHA-1"):
                MODULE.patch(html, "not-a-fingerprint")


if __name__ == "__main__":
    unittest.main()
