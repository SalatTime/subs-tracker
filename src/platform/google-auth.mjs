import { Capacitor } from "@capacitor/core";
import { normalizeGoogleProfile } from "./google-profile.mjs";
export { normalizeGoogleProfile } from "./google-profile.mjs";

export const GOOGLE_PROFILE_KEY = "lopyra.google.profile.v1";
export const GOOGLE_AUTH_DIAGNOSTIC_SCHEMA = "lopyra.google-auth-error.v1";
const META = 'meta[name="lopyra-google-web-client-id"]';
const CLIENT_ID = /^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;
let configuredClientId = "";
let authManagerPromise = null;

// The diagnostic must be safe to paste into a support message. Keep the native name, code and
// message (including the package/signing SHA-1 the plugin already adds to configuration errors),
// but remove credentials, account identifiers and OAuth client identifiers.
const REDACTIONS = [
  [/\b\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com\b/g, "[redacted-client-id]"],
  [/\bGOCSPX-[A-Za-z0-9_-]+\b/g, "[redacted-client-secret]"],
  [/\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\b/g, "[redacted-token]"],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, "Bearer [redacted]"],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[redacted-email]"],
  [/(\b(?:id|access|refresh)[-_]?token\b["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1[redacted]"],
  [/(\btoken\b["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1[redacted]"],
  [/(\bserverAuthCode\b["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1[redacted]"],
  [/(\b(?:authorization|password|client[-_]?secret|secret|api[-_]?key)\b["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1[redacted]"],
  [/(\b(?:uid|account[-_]?id|user[-_]?id)\b["']?\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;]+)/gi, "$1[redacted]"]
];

function authDiagnostic(stage, error = null) {
  try {
    if (!error) {
      console.info("[Lopyra Google Auth]", stage);
      return;
    }
    const diagnostic = buildGoogleAuthDiagnostic(stage, error);
    console.info("[Lopyra Google Auth]", stage, {
      name: diagnostic.name,
      code: diagnostic.code,
      message: diagnostic.message
    });
  } catch {
    // Diagnostics must never affect authentication.
  }
}

function scrubText(value, limit) {
  let text = typeof value === "string" ? value : String(value ?? "");
  for (const [pattern, replacement] of REDACTIONS) text = text.replace(pattern, replacement);
  return text
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

export function buildGoogleAuthDiagnostic(stage, error = null) {
  const source = error && typeof error === "object" ? error : null;
  return {
    schema: GOOGLE_AUTH_DIAGNOSTIC_SCHEMA,
    stage: scrubText(stage || "unknown", 32) || "unknown",
    name: scrubText(source?.name || "Error", 64) || "Error",
    code: scrubText(source?.code || "unknown", 64) || "unknown",
    message: scrubText(source?.message || (error == null ? "" : String(error)), 900) || "No error message"
  };
}

export function formatGoogleAuthDiagnostic(diagnostic) {
  if (!diagnostic || typeof diagnostic !== "object") return "";
  // Rebuild from only the four known fields so a pre-attached object cannot inject
  // unsanitized text, a fake schema, or extra keys into a support report.
  let fields = {};
  try {
    fields = {
      stage: diagnostic.stage,
      name: diagnostic.name,
      code: diagnostic.code,
      message: diagnostic.message
    };
  } catch {
    // A hostile getter must not prevent the caller from showing an error.
  }
  const safe = buildGoogleAuthDiagnostic(fields.stage, fields);
  return [
    "Lopyra Google sign-in error",
    "schema: " + safe.schema,
    "stage: " + safe.stage,
    "name: " + safe.name,
    "code: " + safe.code,
    "message: " + safe.message
  ].join("\n");
}

export function googleAuthErrorReport(error) {
  let attached = null;
  try {
    attached = error?.lopyraDiagnostic;
  } catch {
    // Ignore a hostile diagnostic property and build a fresh report from the error.
  }
  return formatGoogleAuthDiagnostic(
    attached && typeof attached === "object" ? attached : buildGoogleAuthDiagnostic("unknown", error)
  );
}

function withGoogleAuthDiagnostic(error, stage) {
  const diagnostic = buildGoogleAuthDiagnostic(stage, error);
  if (error && (typeof error === "object" || typeof error === "function")) {
    try {
      error.lopyraDiagnostic = diagnostic;
      return error;
    } catch {
      // A frozen error still gets a readable report from googleAuthErrorReport().
    }
  }
  const wrapped = new Error(diagnostic.message);
  wrapped.name = diagnostic.name;
  wrapped.code = diagnostic.code;
  wrapped.lopyraDiagnostic = diagnostic;
  return wrapped;
}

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
    authDiagnostic("manager-import-start");
    const { auth, AuthProvider } = await import("capacitor-auth-manager");
    auth.configure({
      providers: {
        [AuthProvider.GOOGLE]: {
          clientId,
          serverClientId: clientId,
          scopes: ["openid", "email", "profile"]
          // No androidFlow option. 3.2.2's documented "auto" default runs legacy GoogleSignIn
          // first and falls back to Credential Manager when that fails (except a cancel). Pinning
          // Credential Manager first is the 3.0.0 behaviour the package changelog says failed on
          // Play-installed builds before any account picker appeared.
        }
      },
      // Only non-secret profile metadata is saved by Lopyra; native credentials stay in memory.
      persistence: "memory",
      enableLogging: false
    });
    authDiagnostic("prepare-start");
    await auth.prepare(AuthProvider.GOOGLE);
    authDiagnostic("prepare-complete");
    return { auth, AuthProvider };
  })().catch((error) => {
    authDiagnostic("prepare-failed", error);
    if (configuredClientId === clientId) {
      configuredClientId = "";
      authManagerPromise = null;
    }
    throw error;
  });
  return authManagerPromise;
}

export async function signInWithGoogle(storage = localStorage) {
  let stage = "setup";
  try {
    const { auth, AuthProvider } = await authManager();
    stage = "native-sign-in";
    authDiagnostic("sign-in-start");
    // One call and no per-call flow override: the plugin owns its safe legacy -> Credential
    // Manager fallback, so Lopyra must not open a second picker or reorder the flows itself.
    const result = await auth.signIn(AuthProvider.GOOGLE);
    authDiagnostic("native-result-received");
    stage = "profile";
    const profile = normalizeGoogleProfile(result);
    stage = "storage";
    storage.setItem(GOOGLE_PROFILE_KEY, JSON.stringify(profile));
    authDiagnostic("profile-saved");
    return profile;
  } catch (error) {
    authDiagnostic("sign-in-failed", error);
    // Recreate the native bridge on the next explicit retry after a failed flow.
    configuredClientId = "";
    authManagerPromise = null;
    throw withGoogleAuthDiagnostic(error, stage);
  }
}

export async function signOutWithGoogle(storage = localStorage) {
  try {
    if (isGoogleSignInSupported() && isGoogleSignInConfigured()) {
      const { auth, AuthProvider } = await authManager();
      authDiagnostic("sign-out-start");
      await auth.signOut({ provider: AuthProvider.GOOGLE });
      authDiagnostic("sign-out-complete");
    }
  } catch (error) {
    authDiagnostic("sign-out-failed", error);
    throw withGoogleAuthDiagnostic(error, "sign-out");
  } finally {
    storage.removeItem(GOOGLE_PROFILE_KEY);
  }
}
