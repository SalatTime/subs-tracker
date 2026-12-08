export const SERVICE_LINK_DIRECTORY_VERSION = "2026-12-08";
export const LINK_FRESHNESS_DAYS = 365;
export const GOOGLE_PLAY_SUBSCRIPTIONS_URL = "https://play.google.com/store/account/subscriptions";
export const APPLE_SUBSCRIPTIONS_URL = "https://apps.apple.com/account/subscriptions";

export const PURCHASE_CHANNELS = Object.freeze([
  Object.freeze({ id: "google-play", labelKey: "channelGooglePlay" }),
  Object.freeze({ id: "apple-app-store", labelKey: "channelApple" }),
  Object.freeze({ id: "provider-website", labelKey: "channelProvider" }),
  Object.freeze({ id: "carrier-third-party", labelKey: "channelCarrier" }),
  Object.freeze({ id: "unknown", labelKey: "channelUnknown" })
]);
export const PURCHASE_CHANNEL_IDS = Object.freeze(PURCHASE_CHANNELS.map((channel) => channel.id));

const DIRECTORY = Object.freeze([
  Object.freeze({
    id: "netflix",
    names: ["netflix"],
    origins: ["https://help.netflix.com"],
    manageUrl: "https://help.netflix.com/en/node/407",
    cancelUrl: "https://help.netflix.com/en/node/407",
    helpUrl: "https://help.netflix.com/en/node/407",
    lastVerified: "2026-12-08"
  }),
  Object.freeze({
    id: "youtube-premium",
    names: ["youtube premium", "youtube"],
    origins: ["https://www.youtube.com"],
    manageUrl: "https://www.youtube.com/paid_memberships",
    cancelUrl: "https://www.youtube.com/paid_memberships",
    helpUrl: "https://www.youtube.com/paid_memberships",
    lastVerified: "2026-12-08"
  }),
  Object.freeze({
    id: "spotify",
    names: ["spotify"],
    origins: ["https://support.spotify.com"],
    manageUrl: "https://support.spotify.com/us/article/cancel-premium/",
    cancelUrl: "https://support.spotify.com/us/article/cancel-premium/",
    helpUrl: "https://support.spotify.com/us/article/cancel-premium/",
    lastVerified: "2026-12-08"
  }),
  Object.freeze({
    id: "microsoft-365",
    names: ["microsoft 365", "microsoft", "office 365"],
    origins: ["https://account.microsoft.com"],
    manageUrl: "https://account.microsoft.com/services",
    cancelUrl: "https://account.microsoft.com/services",
    helpUrl: "https://account.microsoft.com/services",
    lastVerified: "2026-12-08"
  }),
  Object.freeze({
    id: "disney-plus",
    names: ["disney+", "disney plus", "disney"],
    origins: ["https://help.disneyplus.com"],
    manageUrl: "https://help.disneyplus.com/article/disneyplus-cancel",
    cancelUrl: "https://help.disneyplus.com/article/disneyplus-cancel",
    helpUrl: "https://help.disneyplus.com/article/disneyplus-cancel",
    lastVerified: "2026-12-08"
  }),
  Object.freeze({
    id: "max",
    names: ["max", "hbo max"],
    origins: ["https://www.hbomax.com", "https://help.max.com"],
    manageUrl: "https://www.hbomax.com/subscription",
    cancelUrl: "https://help.max.com/",
    helpUrl: "https://help.max.com/",
    lastVerified: "2026-12-08"
  })
]);

const CHANNEL_ALIASES = Object.freeze({
  "google-play": "google-play",
  "google play": "google-play",
  google: "google-play",
  play: "google-play",
  "apple-app-store": "apple-app-store",
  "app store": "apple-app-store",
  apple: "apple-app-store",
  ios: "apple-app-store",
  "provider-website": "provider-website",
  "provider website": "provider-website",
  website: "provider-website",
  provider: "provider-website",
  direct: "provider-website",
  "carrier-third-party": "carrier-third-party",
  carrier: "carrier-third-party",
  telecom: "carrier-third-party",
  "third party": "carrier-third-party",
  "third-party": "carrier-third-party",
  unknown: "unknown"
});

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLocaleLowerCase("en")
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ");
}

function isDateOnly(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

export function normalizePurchaseChannel(value) {
  return CHANNEL_ALIASES[normalizeText(value)] || "unknown";
}

export function validateExternalUrl(raw, { allowedOrigins = null } = {}) {
  if (typeof raw !== "string" || raw.trim().length === 0 || raw.length > 2048) {
    throw new TypeError("A non-empty HTTPS URL up to 2048 characters is required.");
  }
  let parsed;
  try {
    parsed = new URL(raw.trim());
  } catch {
    throw new TypeError("The link is not a valid URL.");
  }
  if (parsed.protocol !== "https:") throw new TypeError("Only HTTPS links are allowed.");
  if (parsed.username || parsed.password) throw new TypeError("Links with credentials are not allowed.");
  const host = parsed.hostname.toLocaleLowerCase("en");
  if (!host || host === "localhost" || host.endsWith(".localhost") ||
      host === "0.0.0.0" || /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
      host.startsWith("[") || host.includes(":")) {
    throw new TypeError("Local, IP and malformed hosts are not allowed.");
  }
  if (allowedOrigins && !new Set(allowedOrigins).has(parsed.origin)) {
    throw new TypeError("The link origin is not in the verified allow-list.");
  }
  return { url: parsed.toString(), origin: parsed.origin, hostname: host };
}

function assertDirectoryEntry(entry) {
  if (!entry || typeof entry.id !== "string" || !Array.isArray(entry.names) || !Array.isArray(entry.origins) ||
      !isDateOnly(entry.lastVerified)) {
    throw new Error("Invalid service-link directory entry.");
  }
  for (const key of ["manageUrl", "cancelUrl", "helpUrl"]) {
    if (entry[key]) validateExternalUrl(entry[key], { allowedOrigins: entry.origins });
  }
}

for (const entry of DIRECTORY) assertDirectoryEntry(entry);

export function findServiceLinkEntry(serviceName) {
  const name = normalizeText(serviceName);
  if (!name) return null;
  return DIRECTORY.find((entry) => entry.names.some((candidate) => normalizeText(candidate) === name)) || null;
}

export function isLinkStale(lastVerified, now = new Date()) {
  if (!isDateOnly(lastVerified)) return true;
  const verifiedAt = Date.parse(`${lastVerified}T00:00:00Z`);
  const current = now instanceof Date ? now.getTime() : Date.parse(now);
  if (!Number.isFinite(current)) return true;
  return current - verifiedAt > LINK_FRESHNESS_DAYS * 24 * 60 * 60 * 1000;
}

function link(kind, url, { verified, lastVerified = null, source, stale = false }) {
  return {
    kind,
    url,
    verified,
    lastVerified,
    stale,
    source,
    external: true,
    labelKey: kind === "cancel" ? "managementCancel" : "managementManage"
  };
}

function directoryLink(kind, url, entry, now) {
  return link(kind, url, {
    verified: true,
    lastVerified: entry.lastVerified,
    source: "provider-directory",
    stale: isLinkStale(entry.lastVerified, now)
  });
}

function customLink(kind, raw, now) {
  try {
    const parsed = validateExternalUrl(raw);
    return link(kind, parsed.url, {
      verified: false,
      source: "custom",
      stale: false,
      lastVerified: null
    });
  } catch {
    return null;
  }
}

function manualFallback(messageKey, url = null, entry = null, now = new Date()) {
  return {
    kind: url ? "help" : "manual",
    url,
    verified: Boolean(url),
    lastVerified: entry?.lastVerified || null,
    stale: entry ? isLinkStale(entry.lastVerified, now) : false,
    source: entry ? "provider-directory" : "manual",
    external: Boolean(url),
    labelKey: url ? "managementOpenHelp" : null,
    messageKey
  };
}

/**
 * Resolves the management route from the recorded billing channel.
 * A provider-direct link is never used for a Play/Apple/carrier-billed record.
 */
export function resolveManagementLinks({
  serviceName = "",
  channel = "unknown",
  customManageUrl = "",
  customCancelUrl = "",
  now = new Date()
} = {}) {
  const normalizedChannel = normalizePurchaseChannel(channel);
  const entry = findServiceLinkEntry(serviceName);
  const result = {
    directoryVersion: SERVICE_LINK_DIRECTORY_VERSION,
    channel: normalizedChannel,
    service: entry ? { id: entry.id, lastVerified: entry.lastVerified } : null,
    primary: null,
    secondary: null,
    fallback: null,
    custom: false,
    notes: []
  };

  if (normalizedChannel === "google-play") {
    result.primary = link("manage", GOOGLE_PLAY_SUBSCRIPTIONS_URL, {
      verified: true,
      source: "google-play"
    });
    result.notes.push("google-play-center");
    return result;
  }

  if (normalizedChannel === "apple-app-store") {
    result.primary = link("manage", APPLE_SUBSCRIPTIONS_URL, {
      verified: true,
      source: "apple-app-store"
    });
    result.notes.push("apple-subscriptions-center");
    return result;
  }

  if (normalizedChannel === "carrier-third-party") {
    result.fallback = manualFallback("managementCarrierNote");
    result.notes.push("carrier-routing");
    return result;
  }

  const manage = customLink("manage", customManageUrl, now);
  const cancel = customLink("cancel", customCancelUrl, now);
  if (customManageUrl || customCancelUrl) {
    result.custom = Boolean(manage || cancel);
    result.primary = manage;
    result.secondary = cancel;
    result.notes.push("custom-link-unverified");
    if (normalizedChannel === "unknown") result.notes.push("channel-unknown");
    if (!manage && !cancel) result.fallback = manualFallback("managementFallbackManual");
    return result;
  }

  if (normalizedChannel === "provider-website" && entry) {
    result.primary = directoryLink("manage", entry.manageUrl, entry, now);
    result.secondary = directoryLink("cancel", entry.cancelUrl, entry, now);
    result.notes.push("provider-login-required");
    if (result.primary.stale) result.notes.push("link-stale");
    return result;
  }

  if (normalizedChannel === "unknown") {
    result.fallback = entry
      ? manualFallback("managementChooseChannel", entry.helpUrl, entry, now)
      : manualFallback("managementFallbackManual");
    result.notes.push("channel-unknown");
    return result;
  }

  result.fallback = entry
    ? manualFallback("managementFallbackHelp", entry.helpUrl, entry, now)
    : manualFallback("managementFallbackManual");
  return result;
}
