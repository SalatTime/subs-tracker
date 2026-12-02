import { Capacitor } from "@capacitor/core";
import { normalizeGoogleProfile } from "./google-profile.mjs";
export { normalizeGoogleProfile } from "./google-profile.mjs";

export const GOOGLE_PROFILE_KEY = "lopyra.google.profile.v1";
const META = 'meta[name="lopyra-google-web-client-id"]';
const CLIENT_ID = /^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;
let initializedClient = "";

function webClientId() {
  return typeof document === "undefined" ? "" : document.querySelector(META)?.content?.trim() || "";
}
export function isGoogleSignInSupported() { return Capacitor.isNativePlatform(); }
export function isGoogleSignInConfigured() { return CLIENT_ID.test(webClientId()); }


export function getGoogleProfile(storage = localStorage) {
  try {
    const p = JSON.parse(storage.getItem(GOOGLE_PROFILE_KEY) || "null");
    if (!p || typeof p !== "object" || typeof p.id !== "string" || !p.id) return null;
    return {
      id: p.id,
      name: typeof p.name === "string" ? p.name : "",
      email: typeof p.email === "string" ? p.email : "",
      imageUrl: typeof p.imageUrl === "string" && /^https:\/\//i.test(p.imageUrl) ? p.imageUrl : null,
      connectedAt: typeof p.connectedAt === "string" ? p.connectedAt : ""
    };
  } catch { return null; }
}

async function plugin() {
  if (!isGoogleSignInSupported()) throw new Error("Google sign-in requires the Android app.");
  const clientId = webClientId();
  if (!CLIENT_ID.test(clientId)) throw new Error("Google Web OAuth client ID is not configured.");
  const { SocialLogin } = await import("@capgo/capacitor-social-login");
  if (initializedClient !== clientId) {
    await SocialLogin.initialize({
      google: {
        webClientId: clientId,
        mode: "online",
        // Lopyra only needs the Google ID token and basic profile, not Google API access tokens.
        // Skipping the extra AuthorizationClient round-trip avoids Android login hangs.
        skipAuthOnlyAuthorizationAfterSignIn: true
      }
    });
    initializedClient = clientId;
  }
  return SocialLogin;
}

export async function signInWithGoogle(storage = localStorage) {
  const SocialLogin = await plugin();
  // The plugin's default OIDC scopes already provide openid, email and profile.
  // Do not request them again as custom scopes; no Gmail or other Google API access is needed.
  const response = await SocialLogin.login({ provider: "google" });
  if (response?.provider !== "google") throw new Error("Google sign-in did not return a Google account.");
  const profile = normalizeGoogleProfile(response.result);
  storage.setItem(GOOGLE_PROFILE_KEY, JSON.stringify(profile));
  return profile;
}

export async function signOutWithGoogle(storage = localStorage) {
  try {
    if (isGoogleSignInSupported() && isGoogleSignInConfigured()) {
      const SocialLogin = await plugin();
      await SocialLogin.logout({ provider: "google" });
    }
  } finally { storage.removeItem(GOOGLE_PROFILE_KEY); }
}
