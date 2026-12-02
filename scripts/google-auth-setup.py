#!/usr/bin/env python3
"""Configure Google OAuth and patch Capacitor Android Google Sign-In."""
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

AUTH_HELPER = """
    // LOPYRA_AUTH_ONLY_GOOGLE_LOGIN
    private boolean isLopyraAuthenticationOnlyScopes() {
        for (String scope : this.scopes) {
            if (!"openid".equals(scope)
                    && !"email".equals(scope)
                    && !"profile".equals(scope)) {
                return false;
            }
        }
        return true;
    }

"""

AUTH_SHORT_CIRCUIT = """                    // LOPYRA_AUTH_ONLY_GOOGLE_LOGIN: No Google API access token is needed.
                    // Return the ID token and basic profile directly, without AuthorizationClient.
                    if (GoogleProvider.this.mode == GoogleProviderLoginType.ONLINE &&
                            isLopyraAuthenticationOnlyScopes()) {
                        resultObj.put("profile", user);
                        resultObj.put("idToken", googleIdTokenCredential.getIdToken());
                        resultObj.put("responseType", "online");
                        response.put("result", resultObj);
                        persistState(googleIdTokenCredential.getIdToken(), null);
                        Log.i(LOG_TAG, "LOPYRA_OIDC_DIRECT_RESOLVE");
                        call.resolve(response);
                        return;
                    }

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

def patch_google_provider(path: Path) -> bool:
    if not path.is_file():
        raise FileNotFoundError(f"Capgo GoogleProvider.java not found: {path}")
    content = path.read_text(encoding="utf-8")
    changed = False

    required_imports = [
        "import android.os.CancellationSignal;",
        "import android.os.Handler;",
        "import android.os.Looper;",
        "import java.util.concurrent.atomic.AtomicBoolean;",
    ]
    for import_line in required_imports:
        if import_line not in content:
            package_match = re.search(r"(?m)^package [^;]+;\s*", content)
            if not package_match:
                raise ValueError("GoogleProvider.java has no recognizable package declaration.")
            content = content[:package_match.end()] + "\n\n" + import_line + content[package_match.end():]
            changed = True

    if "LOPYRA_AUTH_ONLY_GOOGLE_LOGIN" not in content:
        method_anchor = "    private void handleSignInResult(GetCredentialResponse result, PluginCall call) {"
        future_anchor = "                    ListenableFuture<AuthorizationResult> future = getAuthorizationResult(forceRefreshToken);"
        email_scope = 'uniqueScopes.add("https://www.googleapis.com/auth/userinfo.email");'
        profile_scope = 'uniqueScopes.add("https://www.googleapis.com/auth/userinfo.profile");'
        if (
            content.count(method_anchor) != 1
            or content.count(future_anchor) != 1
            or content.count(email_scope) != 1
            or content.count(profile_scope) != 1
        ):
            raise ValueError(
                "Unexpected @capgo/capacitor-social-login GoogleProvider.java structure or identity scopes; "
                "refusing to apply an unverified auth-flow patch."
            )

        # Use canonical OIDC identity scopes: no Google API access is requested.
        content = content.replace(email_scope, 'uniqueScopes.add("email");', 1)
        content = content.replace(profile_scope, 'uniqueScopes.add("profile");', 1)
        content = content.replace(method_anchor, AUTH_HELPER + method_anchor, 1)
        content = content.replace(future_anchor, AUTH_SHORT_CIRCUIT + future_anchor, 1)
        changed = True

    if "LOPYRA_CM_DIAGNOSTICS" not in content:
        original_callback = """        // Execute credential request
        Executor executor = Executors.newSingleThreadExecutor();
        credentialManager.getCredentialAsync(
            context,
            filteredRequest,
            null,
            executor,
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse result) {
                    handleSignInResult(result, call);
                }

                @Override
                public void onError(@NonNull GetCredentialException e) {
                    handleSignInError(e, call, config);
                }
            }
        );"""
        diagnostic_callback = """        // LOPYRA_CM_DIAGNOSTICS: expose each native stage and settle abandoned calls.
        final CancellationSignal lopyraCancellationSignal = new CancellationSignal();
        final AtomicBoolean lopyraCredentialCallSettled = new AtomicBoolean(false);
        final Handler lopyraHandler = new Handler(Looper.getMainLooper());
        final Runnable lopyraTimeout = new Runnable() {
            @Override
            public void run() {
                if (lopyraCredentialCallSettled.compareAndSet(false, true)) {
                    Log.e(LOG_TAG, "LOPYRA_CM_TIMEOUT after 60000ms");
                    lopyraCancellationSignal.cancel();
                    call.reject("Google sign-in timed out waiting for Google. Please try again.");
                }
            }
        };
        lopyraHandler.postDelayed(lopyraTimeout, 60000L);
        Log.i(LOG_TAG, "LOPYRA_CM_REQUEST_STARTED");

        Executor executor = Executors.newSingleThreadExecutor();
        credentialManager.getCredentialAsync(
            context,
            filteredRequest,
            lopyraCancellationSignal,
            executor,
            new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                @Override
                public void onResult(GetCredentialResponse result) {
                    if (!lopyraCredentialCallSettled.compareAndSet(false, true)) {
                        Log.w(LOG_TAG, "LOPYRA_CM_LATE_SUCCESS_IGNORED");
                        return;
                    }
                    lopyraHandler.removeCallbacks(lopyraTimeout);
                    Log.i(LOG_TAG, "LOPYRA_CM_CALLBACK_SUCCESS");
                    handleSignInResult(result, call);
                }

                @Override
                public void onError(@NonNull GetCredentialException e) {
                    if (!lopyraCredentialCallSettled.compareAndSet(false, true)) {
                        Log.w(LOG_TAG, "LOPYRA_CM_LATE_ERROR_IGNORED");
                        return;
                    }
                    lopyraHandler.removeCallbacks(lopyraTimeout);
                    Log.e(LOG_TAG, "LOPYRA_CM_CALLBACK_ERROR type=" + e.getClass().getSimpleName());
                    handleSignInError(e, call, config);
                }
            }
        );"""
        if content.count(original_callback) != 1:
            raise ValueError(
                "Unexpected @capgo/capacitor-social-login Credential Manager callback structure; "
                "refusing to add timeout/diagnostics."
            )
        content = content.replace(original_callback, diagnostic_callback, 1)
        changed = True

    path.write_text(content, encoding="utf-8")
    return changed

def patch_android(android: Path) -> bool:
    activities = sorted(android.rglob("MainActivity.java"))
    if len(activities) != 1:
        raise ValueError(f"Expected one MainActivity.java under {android}; found {len(activities)}.")
    activity_changed = patch_activity(activities[0])

    provider = (
        android.parent / "node_modules" / "@capgo" / "capacitor-social-login"
        / "android" / "src" / "main" / "java" / "ee" / "forgr"
        / "capacitor" / "social" / "login" / "GoogleProvider.java"
    )
    provider_changed = patch_google_provider(provider)
    return activity_changed or provider_changed

def main():
    if len(sys.argv) != 3:
        raise SystemExit("Usage: google-auth-setup.py configure index.html | patch-android android")
    action, target = sys.argv[1], Path(sys.argv[2])
    if action == "configure":
        enabled = configure(target, os.environ.get("GOOGLE_WEB_CLIENT_ID", ""))
        print("Google OAuth client configured." if enabled else "Google sign-in left disabled: GOOGLE_WEB_CLIENT_ID is empty.")
    elif action == "patch-android":
        changed = patch_android(target)
        print("Applied Lopyra Google Sign-In activity and ID-token flow patches." if changed else "Google Sign-In patches already present.")
    else:
        raise SystemExit("Unknown action: " + action)

if __name__ == "__main__":
    main()
