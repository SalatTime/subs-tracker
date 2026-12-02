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

    def test_patches_main_activity_and_is_idempotent(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "MainActivity.java"
            path.write_text(
                "package com.salattime.lopyra;\n\nimport com.getcapacitor.BridgeActivity;\n\npublic class MainActivity extends BridgeActivity {}\n",
                encoding="utf-8",
            )
            self.assertTrue(MODULE.patch_activity(path))
            patched = path.read_text(encoding="utf-8")
            self.assertIn("implements ModifiedMainActivityForSocialLoginPlugin", patched)
            self.assertIn("handleGoogleLoginIntent(requestCode, data)", patched)
            self.assertFalse(MODULE.patch_activity(path))

    def test_patches_v783_google_provider_for_identity_only_login(self):
        source = """public class GoogleProvider {
    private void initializeScopes() {
        uniqueScopes.add("https://www.googleapis.com/auth/userinfo.email");
        uniqueScopes.add("https://www.googleapis.com/auth/userinfo.profile");
        uniqueScopes.add("openid");
    }
    private void handleSignInResult(GetCredentialResponse result, PluginCall call) {
        GoogleIdTokenCredential googleIdTokenCredential = GoogleIdTokenCredential.createFrom(credential.getData());
                    ListenableFuture<AuthorizationResult> future = getAuthorizationResult(forceRefreshToken);
    }
}
"""
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "GoogleProvider.java"
            path.write_text(source, encoding="utf-8")
            self.assertTrue(MODULE.patch_google_provider(path))
            patched = path.read_text(encoding="utf-8")
            self.assertIn("LOPYRA_AUTH_ONLY_GOOGLE_LOGIN", patched)
            self.assertIn("isLopyraAuthenticationOnlyScopes()", patched)
            self.assertIn('resultObj.put("idToken", googleIdTokenCredential.getIdToken())', patched)
            self.assertIn("call.resolve(response)", patched)
            self.assertIn('uniqueScopes.add("email");', patched)
            self.assertIn('uniqueScopes.add("profile");', patched)
            self.assertIn('uniqueScopes.add("openid");', patched)
            self.assertNotIn("https://www.googleapis.com/auth/userinfo.email", patched)
            self.assertNotIn("https://www.googleapis.com/auth/userinfo.profile", patched)
            self.assertFalse(MODULE.patch_google_provider(path))

if __name__ == "__main__":
    unittest.main()
