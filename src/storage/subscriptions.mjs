import { assertValidCycle, assertValidPrice } from "../domain/billing.mjs";

export const STORAGE_KEY = "lopyra.subscriptions.v1";
export const SUPPORTED_CURRENCIES = Object.freeze(["USD", "EUR", "GBP", "DZD", "MAD", "TND", "CAD"]);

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

  return {
    id: input.id.trim(),
    name: input.name.trim(),
    price,
    currency: input.currency,
    cycle,
    date: input.date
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

export function importSubscriptions(storage, serialized) {
  const imported = parseSubscriptions(serialized);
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
