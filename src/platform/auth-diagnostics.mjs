const SAFE_STAGES = new Set([
  "manager-import-start", "prepare-start", "prepare-complete", "prepare-failed",
  "js-preflight", "js-preflight-failed", "sign-in-start", "sign-in-timeout-possible-hang",
  "js-promise-resolve", "js-promise-reject", "profile-saved", "sign-in-failed",
  "sign-in-abandon-requested", "sign-in-abandoned", "sign-in-abandon-failed",
  "sign-in-abandon-unsupported", "sign-in-late-result-ignored",
  "native-sign-in-start", "native-link-start", "native-activity-launch-requested",
  "native-activity-launch-failed", "native-result-received",
  "native-plugin-call-resolve", "native-plugin-call-reject",
  "native-late-result-dropped", "native-sign-in-abandoned",
  "native-sign-in-quarantine-released", "native-sign-in-quarantine-retained",
  "sign-out-start", "sign-out-complete", "sign-out-failed"
]);
const SAFE_CORRELATION = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_AUTH_CODE = /^auth\/[a-z][a-z0-9-]{0,63}$/;
const SAFE_LOCAL_CODES = new Set([
  "AUTH_PREFLIGHT_FAILED", "GOOGLE_SIGN_IN_LOCALLY_DISABLED",
  "GOOGLE_SIGN_IN_ABANDONED", "GOOGLE_SIGN_IN_BUSY"
]);
const MAX_EVENTS = 60;
export const AUTH_SIGN_IN_TIMEOUT_MS = 60000;
const AUTH_PLUGIN_VERSION = "3.2.2";
const CAPACITOR_VERSION = "7.6.11";
const events = [];

export function createAuthCorrelationId(cryptoLike = globalThis.crypto) {
  if (cryptoLike && typeof cryptoLike.randomUUID === "function") return cryptoLike.randomUUID();
  const random = () => Math.floor(Math.random() * 0x10000).toString(16).padStart(4, "0");
  return random() + random() + "-" + random() + "-4" + random().slice(1) +
    "-" + (8 + Math.floor(Math.random() * 4)).toString(16) + random().slice(1) + "-" +
    random() + random() + random();
}

export function isAuthHangPotential(elapsedMs) {
  return Number.isFinite(elapsedMs) && elapsedMs >= AUTH_SIGN_IN_TIMEOUT_MS;
}

export function inspectGoogleAuthPreflight({ auth, nativePlugin, googleProvider }) {
  const result = {
    auth_manager_sign_in: typeof auth?.signIn === "function",
    native_plugin_sign_in: typeof nativePlugin?.signIn === "function",
    google_provider_available: googleProvider !== undefined && googleProvider !== null
  };
  result.ok = result.auth_manager_sign_in && result.native_plugin_sign_in && result.google_provider_available;
  return result;
}

export function sanitizeAuthDiagnosticEvent(event = {}) {
  const stage = SAFE_STAGES.has(event.stage) ? event.stage : "unknown-stage";
  const correlationId = SAFE_CORRELATION.test(String(event.correlation_id || ""))
    ? String(event.correlation_id) : "unknown";
  const safe = {
    stage,
    correlation_id: correlationId,
    timestamp: typeof event.timestamp === "string" && !Number.isNaN(Date.parse(event.timestamp))
      ? event.timestamp : new Date().toISOString()
  };
  if (Number.isFinite(event.elapsed_ms) && event.elapsed_ms >= 0 && event.elapsed_ms <= 600000) {
    safe.elapsed_ms = Math.round(event.elapsed_ms);
  }
  if (typeof event.error_name === "string" && /^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(event.error_name)) {
    safe.error_name = event.error_name;
  }
  if (typeof event.error_code === "string" &&
      (SAFE_AUTH_CODE.test(event.error_code) || SAFE_LOCAL_CODES.has(event.error_code))) {
    safe.error_code = event.error_code;
  }
  if (Number.isInteger(event.activity_result_code)) safe.activity_result_code = event.activity_result_code;
  return safe;
}

export function appendAuthDiagnosticEvent(event) {
  const safe = sanitizeAuthDiagnosticEvent(event);
  events.push(safe);
  if (events.length > MAX_EVENTS) events.splice(0, events.length - MAX_EVENTS);
  return safe;
}

export function getAuthDiagnosticEvents() {
  return events.map((event) => ({ ...event }));
}

export function clearAuthDiagnosticEvents() {
  events.length = 0;
}

function readMeta(name) {
  try { return document.querySelector('meta[name="' + name + '"]')?.content?.trim() || ""; }
  catch { return ""; }
}

export function getAndroidDeviceSummary(userAgent = globalThis.navigator?.userAgent || "") {
  const match = /Android\s+([0-9.]+);\s*([^;)\s]+)/i.exec(userAgent);
  return {
    android_version: match?.[1] || "unknown",
    device_model: match?.[2] || "unknown"
  };
}

export function buildAuthDiagnosticReport(options = {}) {
  const device = getAndroidDeviceSummary(options.userAgent);
  const selectedEvents = (options.events || events).slice(-MAX_EVENTS).map(sanitizeAuthDiagnosticEvent);
  const fallbackCorrelation = selectedEvents.length
    ? selectedEvents[selectedEvents.length - 1].correlation_id : "unknown";
  const signingSha1 = String(options.signingSha1 ?? readMeta("lopyra-ci-apk-signing-sha1") ?? "").toUpperCase();
  const safeSha1 = /^(?:[A-F0-9]{2}:){19}[A-F0-9]{2}$/.test(signingSha1) ? signingSha1 : "unavailable";
  const platform = ["android", "ios", "web"].includes(options.platform) ? options.platform : "unknown";
  return JSON.stringify({
    report_schema_version: 1,
    auth_plugin_version: AUTH_PLUGIN_VERSION,
    capacitor_version: CAPACITOR_VERSION,
    platform,
    android_version: options.androidVersion || device.android_version,
    device_model: options.deviceModel || device.device_model,
    ci_apk_signing_sha1: safeSha1,
    ci_apk_signing_sha1_status: safeSha1 === "unavailable" ? "not-embedded" : "embedded",
    oauth_configuration: options.oauthConfigured === true ? "configured" : "not-confirmed",
    redirect_uri_mode: "native-google-sdk; no custom redirect URI",
    android_oauth_client_requirement: "Register an Android OAuth client for this app's package and this APK's signing certificate SHA-1 in the same Google Cloud project as the Web OAuth client ID. Google OAuth uses the certificate SHA-1 fingerprint; SHA-256 is only an artifact-integrity diagnostic and is not accepted for OAuth registration. Google sign-in fails before the account chooser without it.",
    correlation_id: options.correlationId && SAFE_CORRELATION.test(options.correlationId)
      ? options.correlationId : fallbackCorrelation,
    events: selectedEvents
  }, null, 2);
}

export const GOOGLE_SIGN_IN_DISABLED_KEY = "lopyra.google.signin.disabled.v1";

export function isGoogleSignInLocallyEnabled(storage = globalThis.localStorage) {
  try { return storage?.getItem(GOOGLE_SIGN_IN_DISABLED_KEY) !== "1"; }
  catch { return true; }
}

export function setGoogleSignInLocallyEnabled(enabled, storage = globalThis.localStorage) {
  try {
    if (!storage) return false;
    if (enabled) storage.removeItem(GOOGLE_SIGN_IN_DISABLED_KEY);
    else storage.setItem(GOOGLE_SIGN_IN_DISABLED_KEY, "1");
    return true;
  } catch { return false; }
}
