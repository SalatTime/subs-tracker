const MAX_PHOTO_URL_LENGTH = 2048;
const MAX_JWT_PAYLOAD_LENGTH = 8192;

function httpsUrl(value) {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text || text.length > MAX_PHOTO_URL_LENGTH) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" && url.hostname ? text : null;
  } catch {
    return null;
  }
}

function base64UrlJson(payload) {
  const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  if (typeof atob === "function") {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
    return typeof TextDecoder === "function" ? new TextDecoder().decode(bytes) : binary;
  }
  if (typeof Buffer !== "undefined") return Buffer.from(padded, "base64").toString("utf8");
  return "";
}

// The ID token is decoded, never verified or treated as authorization: only the standard
// Google profile claims are read as display fallbacks. The token is never copied into the
// returned profile and never persisted or logged.
function idTokenClaims(credential) {
  const idToken = credential?.idToken;
  if (typeof idToken !== "string") return null;
  const payload = idToken.split(".")[1];
  if (!payload || payload.length > MAX_JWT_PAYLOAD_LENGTH) return null;
  try {
    const claims = JSON.parse(base64UrlJson(payload));
    return claims && typeof claims === "object" ? claims : null;
  } catch {
    return null;
  }
}

function providerPhotos(user) {
  if (!Array.isArray(user?.providerData)) return [];
  const googleFirst = [...user.providerData].sort(
    (left, right) => Number(left?.providerId !== "google.com") - Number(right?.providerId !== "google.com")
  );
  return googleFirst.flatMap((provider) => [provider?.photoURL, provider?.photoUrl]);
}

function text(value, limit) {
  return typeof value === "string" ? value.slice(0, limit) : "";
}

export function normalizeGoogleProfile(result) {
  const user = result?.user;
  if (!result?.credential?.idToken || !user?.uid) {
    const error = new Error("Google identity is incomplete. Check the Android OAuth client and signing certificate.");
    error.code = "GOOGLE_IDENTITY_INCOMPLETE";
    throw error;
  }
  const claims = idTokenClaims(result.credential);
  const photoCandidate = [
    user.photoURL,
    user.photoUrl,
    ...providerPhotos(user),
    result.additionalUserInfo?.profile?.picture,
    result.profile?.picture,
    claims?.picture
  ].find((value) => httpsUrl(value)) || null;
  return {
    id: String(user.uid).slice(0, 256),
    name: text(user.displayName, 160) || text(claims?.name, 160),
    email: text(user.email, 254) || text(claims?.email, 254),
    imageUrl: httpsUrl(photoCandidate),
    connectedAt: new Date().toISOString()
  };
}
