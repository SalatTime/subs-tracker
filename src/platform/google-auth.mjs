import { Capacitor } from "@capacitor/core";
import { normalizeGoogleProfile } from "./google-profile.mjs";
export { normalizeGoogleProfile } from "./google-profile.mjs";

export const GOOGLE_PROFILE_KEY = "lopyra.google.profile.v1";
const META = 'meta[name="lopyra-google-web-client-id"]';
const CLIENT_ID = /^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;
let configuredClientId = "";
let authManagerPromise = null;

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

async function authManager() {
  if (!isGoogleSignInSupported()) throw new Error("Google sign-in requires the Android app.");
  const clientId = webClientId();
  if (!CLIENT_ID.test(clientId)) throw new Error("Google Web OAuth client ID is not configured.");
  if (authManagerPromise && configuredClientId === clientId) return authManagerPromise;

  configuredClientId = clientId;
  authManagerPromise = (async () => {
    const { auth, AuthProvider } = await import("capacitor-auth-manager");
    auth.configure({
      providers: {
        [AuthProvider.GOOGLE]: {
          clientId,
          serverClientId: clientId,
          scopes: ["openid", "email", "profile"],
          // Legacy GoogleSignIn account chooser first; Credential Manager is the fallback.
          androidFlow: "auto"
        }
      },
      // Only non-secret profile metadata is saved by Lopyra; native credentials stay in memory.
      persistence: "memory",
      enableLogging: false
    });
    await auth.prepare(AuthProvider.GOOGLE);
    return { auth, AuthProvider };
  })().catch((error) => {
    if (configuredClientId === clientId) {
      configuredClientId = "";
      authManagerPromise = null;
    }
    throw error;
  });
  return authManagerPromise;
}

export async function signInWithGoogle(storage = localStorage) {
  const { auth, AuthProvider } = await authManager();
  const result = await auth.signIn(AuthProvider.GOOGLE);
  const profile = normalizeGoogleProfile(result);
  storage.setItem(GOOGLE_PROFILE_KEY, JSON.stringify(profile));
  return profile;
}

export async function signOutWithGoogle(storage = localStorage) {
  try {
    if (isGoogleSignInSupported() && isGoogleSignInConfigured()) {
      const { auth, AuthProvider } = await authManager();
      await auth.signOut({ provider: AuthProvider.GOOGLE });
    }
  } finally { storage.removeItem(GOOGLE_PROFILE_KEY); }
}
