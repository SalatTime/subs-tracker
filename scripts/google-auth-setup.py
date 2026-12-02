#!/usr/bin/env python3
"""Configure Google OAuth and patch Capacitor MainActivity for Google Sign-In."""
import html
import os
import re
import sys
from pathlib import Path

CLIENT_ID = re.compile(r"^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$")
META = re.compile(r'(<meta\s+name="lopyra-google-web-client-id"\s+content=")[^"]*("\s*/?>)')
IMPORTS = [
    "import android.content.Intent;",
    "import android.util.Log;",
    "import com.getcapacitor.Plugin;",
    "import com.getcapacitor.PluginHandle;",
    "import ee.forgr.capacitor.social.login.GoogleProvider;",
    "import ee.forgr.capacitor.social.login.ModifiedMainActivityForSocialLoginPlugin;",
    "import ee.forgr.capacitor.social.login.SocialLoginPlugin;",
]
METHODS = """
    @Override
    public void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode >= GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MIN &&
                requestCode < GoogleProvider.REQUEST_AUTHORIZE_GOOGLE_MAX) {
            PluginHandle handle = getBridge().getPlugin("SocialLogin");
            if (handle == null) {
                Log.i("Google Activity Result", "SocialLogin login handle is null");
                return;
            }
            Plugin plugin = handle.getInstance();
            if (!(plugin instanceof SocialLoginPlugin)) {
                Log.i("Google Activity Result", "SocialLogin plugin instance is not SocialLoginPlugin");
                return;
            }
            ((SocialLoginPlugin) plugin).handleGoogleLoginIntent(requestCode, data);
        }
    }

    @Override
    public void IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin() {}
"""

def configure(index: Path, client_id: str) -> bool:
    if not index.is_file():
        raise FileNotFoundError(f"index.html not found: {index}")
    value = client_id.strip()
    if value and not CLIENT_ID.fullmatch(value):
        raise ValueError("GOOGLE_WEB_CLIENT_ID is not a valid Google Web OAuth client ID.")
    content = index.read_text(encoding="utf-8")
    matches = list(META.finditer(content))
    if len(matches) != 1:
        raise ValueError("Expected exactly one Google OAuth client ID meta tag.")
    replacement = matches[0].group(1) + html.escape(value, quote=True) + matches[0].group(2)
    changed = META.sub(lambda _: replacement, content, count=1)
    if changed != content:
        index.write_text(changed, encoding="utf-8")
    return bool(value)

def patch_activity(path: Path) -> bool:
    content = path.read_text(encoding="utf-8")
    if "ModifiedMainActivityForSocialLoginPlugin" in content:
        if "handleGoogleLoginIntent" in content and "IHaveModifiedTheMainActivityForTheUseWithSocialLoginPlugin" in content:
            return False
        raise ValueError("MainActivity has a partial Google Sign-In patch.")
    package = re.search(r"(?m)^package [^;]+;\s*", content)
    cls = re.compile(r"(public\s+class\s+MainActivity\s+extends\s+BridgeActivity)(\s*\{)")
    if not package or not cls.search(content):
        raise ValueError("Unexpected generated Capacitor MainActivity structure.")
    content = content[:package.end()] + "\n" + "\n".join(IMPORTS) + "\n" + content[package.end():]
    content = cls.sub(lambda m: m.group(1) + " implements ModifiedMainActivityForSocialLoginPlugin" + m.group(2), content, count=1)
    end = content.rfind("}")
    if end < 0:
        raise ValueError("MainActivity has no closing class brace.")
    content = content[:end] + METHODS + "\n" + content[end:]
    path.write_text(content, encoding="utf-8")
    return True

def patch_android(android: Path) -> bool:
    activities = sorted(android.rglob("MainActivity.java"))
    if len(activities) != 1:
        raise ValueError(f"Expected one MainActivity.java under {android}; found {len(activities)}.")
    return patch_activity(activities[0])

def main():
    if len(sys.argv) != 3:
        raise SystemExit("Usage: google-auth-setup.py configure index.html | patch-android android")
    action, target = sys.argv[1], Path(sys.argv[2])
    if action == "configure":
        enabled = configure(target, os.environ.get("GOOGLE_WEB_CLIENT_ID", ""))
        print("Google OAuth client configured." if enabled else "Google sign-in left disabled: GOOGLE_WEB_CLIENT_ID is empty.")
    elif action == "patch-android":
        changed = patch_android(target)
        print("Added Google Sign-In activity callback." if changed else "Google Sign-In callback already present.")
    else:
        raise SystemExit("Unknown action: " + action)

if __name__ == "__main__":
    main()
