import { assertValidCycle, assertValidPrice } from "../domain/billing.mjs";
import { normalizePurchaseChannel, validateExternalUrl } from "../domain/service-links.mjs";

export const STORAGE_KEY = "lopyra.subscriptions.v1";
export const BUDGET_KEY = "lopyra.budget.v1";
export const LOCALE_KEY = "lopyra.locale.v1";
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
export const SUPPORTED_CURRENCIES = Object.freeze(["USD", "EUR", "GBP", "DZD", "MAD", "TND", "CAD"]);
export const SUPPORTED_LOCALES = Object.freeze(["en", "ar", "fr", "es", "de", "pt"]);
export const SUBSCRIPTION_CATEGORIES = Object.freeze(["entertainment", "productivity", "cloud", "gaming", "social", "education", "health", "other"]);

function isDateOnly(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function validateSubscription(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Subscription must be an object.");
  }

  if (typeof input.id !== "string" || input.id.trim().length === 0 || input.id.length > 100) {
    throw new TypeError("Subscription id must be a non-empty string up to 100 characters.");
  }

  if (typeof input.name !== "string" || input.name.trim().length === 0 || input.name.trim().length > 50) {
    throw new TypeError("Subscription name must contain 1 to 50 characters.");
  }

  const price = assertValidPrice(input.price);
  const cycle = assertValidCycle(input.cycle);
  if (!SUPPORTED_CURRENCIES.includes(input.currency)) {
    throw new RangeError("Unsupported subscription currency.");
  }
  if (!isDateOnly(input.date)) {
    throw new RangeError("Subscription renewal date must be a real YYYY-MM-DD date.");
  }
  const category = input.category || "other";
  if (!SUBSCRIPTION_CATEGORIES.includes(category)) {
    throw new RangeError("Unsupported subscription category.");
  }
  const trialEndDate = input.trialEndDate || null;
  if (trialEndDate !== null && !isDateOnly(trialEndDate)) {
    throw new RangeError("Trial end date must be a real YYYY-MM-DD date.");
  }
  const channel = normalizePurchaseChannel(input.channel);
  const manageUrl = input.manageUrl ? validateExternalUrl(input.manageUrl).url : null;
  const cancelUrl = input.cancelUrl ? validateExternalUrl(input.cancelUrl).url : null;

  return {
    id: input.id.trim(),
    name: input.name.trim(),
    price,
    currency: input.currency,
    cycle,
    date: input.date,
    category,
    trialEndDate,
    channel,
    manageUrl,
    cancelUrl
  };
}

export function parseSubscriptions(serialized) {
  let value;
  try {
    value = JSON.parse(serialized);
  } catch {
    throw new SyntaxError("Saved subscription data is not valid JSON.");
  }
  if (!Array.isArray(value)) {
    throw new TypeError("Saved subscription data must be an array.");
  }
  const subscriptions = value.map(validateSubscription);
  const ids = new Set();
  for (const subscription of subscriptions) {
    if (ids.has(subscription.id)) {
      throw new TypeError("Backup contains duplicate subscription ids.");
    }
    ids.add(subscription.id);
  }
  return subscriptions;
}

function unwrapBackup(value) {
  if (Array.isArray(value)) return value;
  if (!value || typeof value !== "object") {
    throw new TypeError("Backup must contain a subscription list.");
  }
  for (const key of ["subscriptions", "items", "services", "data"]) {
    if (Array.isArray(value[key])) return value[key];
  }
  if (value.data && typeof value.data === "object") {
    for (const key of ["subscriptions", "items", "services"]) {
      if (Array.isArray(value.data[key])) return value.data[key];
    }
  }
  throw new TypeError("Backup does not contain a supported subscription list.");
}

function normalizeLegacyDate(value) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) return value.slice(0, 10);
  return value;
}

function normalizeLegacySubscription(input, index) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Backup contains an invalid subscription record.");
  }
  const first = (...values) => values.find((value) => value !== undefined && value !== null && value !== "");
  const name = first(input.name, input.service, input.title, input.serviceName);
  const price = first(input.price, input.amount, input.cost, input.value);
  const currency = String(first(input.currency, input.currencyCode, "USD")).toUpperCase();
  const rawCycle = String(first(input.cycle, input.billingCycle, input.interval, input.frequency, "month")).toLowerCase();
  const cycleAliases = {
    weekly: "week", week: "week", every_week: "week",
    monthly: "month", month: "month", every_month: "month",
    yearly: "year", annually: "year", annual: "year", year: "year", every_year: "year"
  };
  const rawDate = first(input.date, input.renewalDate, input.nextRenewalDate, input.nextPaymentDate, input.billingDate);
  const date = normalizeLegacyDate(rawDate);
  const id = first(input.id, input.uuid, input.subscriptionId, "imported-" + index);
  return validateSubscription({
    id: String(id),
    name,
    price,
    currency,
    cycle: cycleAliases[rawCycle] || rawCycle,
    date,
    category: input.category,
    trialEndDate: normalizeLegacyDate(first(input.trialEndDate, input.freeTrialEnds, input.trialExpiryDate, null)),
    channel: first(input.channel, input.billingChannel, input.purchaseChannel, "unknown"),
    manageUrl: first(input.manageUrl, input.managementUrl, null),
    cancelUrl: first(input.cancelUrl, input.cancellationUrl, null)
  });
}

export function decodeBackupContent(content) {
  let text;
  if (typeof content === "string") {
    if (new TextEncoder().encode(content).byteLength > MAX_BACKUP_BYTES) {
      throw new RangeError("Backup file is too large.");
    }
    text = content.charCodeAt(0) === 0xFEFF ? content.slice(1) : content;
  } else if (content instanceof ArrayBuffer || ArrayBuffer.isView(content)) {
    const bytes = content instanceof ArrayBuffer
      ? new Uint8Array(content)
      : new Uint8Array(content.buffer, content.byteOffset, content.byteLength);
    if (bytes.byteLength > MAX_BACKUP_BYTES) throw new RangeError("Backup file is too large.");
    let encoding = "utf-8";
    let payload = bytes;
    if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
      encoding = "utf-16le";
      payload = bytes.subarray(2);
    } else if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
      encoding = "utf-16be";
      payload = bytes.subarray(2);
    } else if (bytes.length >= 3 && bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF) {
      payload = bytes.subarray(3);
    }
    try {
      text = new TextDecoder(encoding, { fatal: true }).decode(payload);
    } catch {
      throw new SyntaxError("Backup file text encoding is not supported or is malformed.");
    }
  } else {
    throw new TypeError("Backup content must be text or an ArrayBuffer.");
  }
  if (!text.trim()) throw new SyntaxError("Backup file is empty.");
  return text;
}

function parseBackupJson(serialized) {
  const text = decodeBackupContent(serialized);
  try {
    return JSON.parse(text);
  } catch {
    throw new SyntaxError("Backup file is not valid JSON.");
  }
}

export function writeStorageAtomically(storage, entries) {
  if (!storage || typeof storage.getItem !== "function" ||
      typeof storage.setItem !== "function" || typeof storage.removeItem !== "function") {
    throw new TypeError("A storage object with getItem, setItem and removeItem is required.");
  }
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new TypeError("A non-empty list of storage entries is required.");
  }
  const seen = new Set();
  const normalized = entries.map((entry) => {
    if (!Array.isArray(entry) || entry.length !== 2 || typeof entry[0] !== "string" ||
        (entry[1] !== null && typeof entry[1] !== "string")) {
      throw new TypeError("Each storage entry must contain a key and a string or null value.");
    }
    if (seen.has(entry[0])) throw new TypeError("Storage transaction contains duplicate keys.");
    seen.add(entry[0]);
    return [entry[0], entry[1]];
  });
  const previous = normalized.map(([key]) => [key, storage.getItem(key)]);
  try {
    for (const [key, value] of normalized) {
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, value);
    }
  } catch (error) {
    const rollbackErrors = [];
    // Clear every value written by this operation first. This frees any quota consumed
    // by a larger partial import before restoring the previous values.
    for (const [key] of [...normalized].reverse()) {
      try {
        storage.removeItem(key);
      } catch (rollbackError) {
        rollbackErrors.push({ key, phase: "clear", name: rollbackError?.name || "Error" });
      }
    }
    for (const [key, value] of previous) {
      if (value === null) continue;
      try {
        storage.setItem(key, value);
      } catch (rollbackError) {
        rollbackErrors.push({ key, phase: "restore", name: rollbackError?.name || "Error" });
      }
    }
    if (rollbackErrors.length) {
      const failure = new Error("Storage transaction failed and rollback was incomplete.", { cause: error });
      failure.rollbackErrors = rollbackErrors;
      throw failure;
    }
    throw error;
  }
}

function normalizeBackupValue(value) {
  const records = unwrapBackup(value);
  const imported = records.map(normalizeLegacySubscription);
  const ids = new Set();
  for (const item of imported) {
    if (ids.has(item.id)) throw new TypeError("Backup contains duplicate subscription ids.");
    ids.add(item.id);
  }
  return imported;
}

export function parseBackupSubscriptions(serialized) {
  return normalizeBackupValue(parseBackupJson(serialized));
}

export function normalizeBackupBudget(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Backup budget must be an object.");
  }
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError("Backup budget amount must be a non-negative finite number.");
  }
  const currency = typeof input.currency === "string" ? input.currency.toUpperCase() : "";
  if (!SUPPORTED_CURRENCIES.includes(currency)) {
    throw new RangeError("Backup budget currency is not supported.");
  }
  return { amount, currency };
}

export function normalizeBackupLocale(value, fallback = undefined) {
  return typeof value === "string" && SUPPORTED_LOCALES.includes(value) ? value : fallback;
}

/**
 * Parses both current and legacy backup envelopes.
 * The subscription schema and an included budget are validated here, before any
 * caller can start writing storage. App/version metadata remains optional because
 * older supported exports did not always include those fields.
 */
export function parseBackupDocument(serialized) {
  const value = parseBackupJson(serialized);
  const metadata = Array.isArray(value) ? {} : value;
  if (!metadata || typeof metadata !== "object") {
    throw new TypeError("Backup must contain a subscription list.");
  }
  const nested = metadata.data && typeof metadata.data === "object" && !Array.isArray(metadata.data)
    ? metadata.data : {};
  const hasRootBudget = Object.prototype.hasOwnProperty.call(metadata, "budget");
  const hasNestedBudget = Object.prototype.hasOwnProperty.call(nested, "budget");
  const hasRootLocale = Object.prototype.hasOwnProperty.call(metadata, "locale");
  const hasNestedLocale = Object.prototype.hasOwnProperty.call(nested, "locale");
  const hasBudget = hasRootBudget || hasNestedBudget;
  const rawLocale = hasRootLocale ? metadata.locale : nested.locale;
  return {
    subscriptions: normalizeBackupValue(value),
    hasBudget,
    budget: hasBudget ? normalizeBackupBudget(hasRootBudget ? metadata.budget : nested.budget) : undefined,
    locale: normalizeBackupLocale(rawLocale)
  };
}

/**
 * Applies a document that has already been fully parsed and validated.
 * Callers can confirm with the user between parsing and this write; a rejected
 * document never reaches this function, so it cannot mutate existing data.
 */
export function applyBackupDocument(storage, document, { currentBudget, currentLocale } = {}) {
  if (!document || typeof document !== "object" || !Array.isArray(document.subscriptions)) {
    throw new TypeError("A parsed backup document is required.");
  }
  const importedBudget = document.hasBudget
    ? normalizeBackupBudget(document.budget)
    : normalizeBackupBudget(currentBudget);
  const importedLocale = normalizeBackupLocale(document.locale, normalizeBackupLocale(currentLocale, "en"));
  writeStorageAtomically(storage, [
    [STORAGE_KEY, JSON.stringify(document.subscriptions)],
    [BUDGET_KEY, JSON.stringify(importedBudget)],
    [LOCALE_KEY, importedLocale]
  ]);
  return { subscriptions: document.subscriptions, budget: importedBudget, locale: importedLocale };
}

export function importBackupDocument(storage, serialized, options = {}) {
  return applyBackupDocument(storage, parseBackupDocument(serialized), options);
}

export function importSubscriptions(storage, serialized) {
  const imported = parseBackupSubscriptions(serialized);
  return saveSubscriptions(storage, imported);
}

export function loadSubscriptions(storage) {
  if (!storage || typeof storage.getItem !== "function") {
    throw new TypeError("A storage object with getItem is required.");
  }
  const serialized = storage.getItem(STORAGE_KEY);
  return serialized === null ? [] : parseSubscriptions(serialized);
}

export function saveSubscriptions(storage, subscriptions) {
  if (!storage || typeof storage.setItem !== "function") {
    throw new TypeError("A storage object with setItem is required.");
  }
  if (!Array.isArray(subscriptions)) {
    throw new TypeError("Subscriptions must be an array.");
  }
  const normalized = subscriptions.map(validateSubscription);
  storage.setItem(STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function deleteSubscription(storage, id) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    throw new TypeError("A storage object with getItem and setItem is required.");
  }
  if (typeof id !== "string" || id.trim().length === 0) {
    throw new TypeError("A subscription id is required.");
  }
  const current = loadSubscriptions(storage);
  const next = current.filter((item) => item.id !== id);
  if (next.length === current.length) {
    return { removed: false, subscriptions: current };
  }
  return { removed: true, subscriptions: saveSubscriptions(storage, next) };
}
