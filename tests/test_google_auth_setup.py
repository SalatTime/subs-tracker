import importlib.util
import tempfile
import unittest
from pathlib import Path

SPEC = importlib.util.spec_from_file_location("google_auth_setup", Path("scripts/google-auth-setup.py"))
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class GoogleAuthSetupTests(unittest.TestCase):
    def test_configures_and_clears_web_client_id(self):
        with tempfile.TemporaryDirectory() as directory:
            index = Path(directory) / "index.html"
            index.write_text('<meta name="lopyra-google-web-client-id" content="">', encoding="utf-8")
            self.assertTrue(MODULE.configure(index, "123456789-example.apps.googleusercontent.com"))
            self.assertIn('content="123456789-example.apps.googleusercontent.com"', index.read_text(encoding="utf-8"))
            self.assertFalse(MODULE.configure(index, ""))
            self.assertIn('content=""', index.read_text(encoding="utf-8"))

    def test_rejects_invalid_client_id(self):
        with tempfile.TemporaryDirectory() as directory:
            index = Path(directory) / "index.html"
            index.write_text('<meta name="lopyra-google-web-client-id" content="">', encoding="utf-8")
            with self.assertRaises(ValueError):
                MODULE.configure(index, "not-a-google-client")


if __name__ == "__main__":
    unittest.main()
