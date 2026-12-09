import test from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_KEY,
  BUDGET_KEY,
  LOCALE_KEY,
  MAX_BACKUP_BYTES,
  SUPPORTED_LOCALES,
  decodeBackupContent,
  writeStorageAtomically,
  importSubscriptions,
  importBackupDocument,
  applyBackupDocument,
  loadSubscriptions,
  parseSubscriptions,
  parseBackupSubscriptions,
  parseBackupDocument,
  normalizeBackupBudget,
  normalizeBackupLocale,
  saveSubscriptions,
  deleteSubscription,
  validateSubscription
} from "../src/storage/subscriptions.mjs";

const valid = {
  id: "sub-1",
  name: "Music",
  price: 9.99,
  currency: "DZD",
  cycle: "month",
  date: "2027-01-31",
  category: "other",
  trialEndDate: null,
  channel: "unknown",
  manageUrl: null,
  cancelUrl: null
};

function memoryStorage(initial = null) {
  let value = initial;
  return {
    getItem(key) {
      assert.equal(key, STORAGE_KEY);
      return value;
    },
    setItem(key, next) {
      assert.equal(key, STORAGE_KEY);
      value = next;
    },
    removeItem(key) {
      assert.equal(key, STORAGE_KEY);
      value = null;
    },
    value() {
      return value;
    }
  };
}

test("subscription validation normalizes name and numeric price", () => {
  assert.deepEqual(validateSubscription({ ...valid, name: "  Music  ", price: "9.99" }), valid);
});

test("subscription validation rejects malformed records", () => {
  const invalidCases = [
    { ...valid, id: "" },
    { ...valid, name: " " },
    { ...valid, name: "x".repeat(51) },
    { ...valid, price: 0 },
    { ...valid, currency: "XYZ" },
    { ...valid, cycle: "daily" },
    { ...valid, date: "2027-02-29" },
    { ...valid, date: "2027-13-01" },
    { ...valid, category: "invalid" },
    { ...valid, trialEndDate: "2027-02-30" }
  ];
  for (const item of invalidCases) assert.throws(() => validateSubscription(item));
});

test("parsing requires a JSON array and validates every entry", () => {
  assert.deepEqual(parseSubscriptions(JSON.stringify([valid])), [valid]);
  assert.throws(() => parseSubscriptions("{broken"), SyntaxError);
  assert.throws(() => parseSubscriptions(JSON.stringify({ ...valid })), TypeError);
  assert.throws(() => parseSubscriptions(JSON.stringify([{ ...valid, price: -2 }])));
});

test("missing local data loads as an empty list", () => {
  assert.deepEqual(loadSubscriptions(memoryStorage()), []);
});

test("save and load round-trip validated subscription data", () => {
  const storage = memoryStorage();
  assert.deepEqual(saveSubscriptions(storage, [valid]), [valid]);
  assert.deepEqual(loadSubscriptions(storage), [valid]);
});

test("save validates all records before writing", () => {
  const storage = memoryStorage();
  assert.throws(() => saveSubscriptions(storage, [valid, { ...valid, id: "" }]));
  assert.equal(storage.value(), null);
});

test("backup import restores validated records", () => {
  const storage = memoryStorage(JSON.stringify([{ ...valid, id: "old" }]));
  const imported = importSubscriptions(storage, JSON.stringify([valid]));
  assert.deepEqual(imported, [valid]);
  assert.deepEqual(loadSubscriptions(storage), [valid]);
});

test("invalid backup import leaves existing data unchanged", () => {
  const storage = memoryStorage(JSON.stringify([valid]));
  assert.throws(() => importSubscriptions(storage, JSON.stringify([{ ...valid, price: -1 }])));
  assert.deepEqual(loadSubscriptions(storage), [valid]);
  assert.throws(() => importSubscriptions(storage, "{invalid json"));
  assert.deepEqual(loadSubscriptions(storage), [valid]);
});

test("backup import supports an empty list to clear subscriptions", () => {
  const storage = memoryStorage(JSON.stringify([valid]));
  assert.deepEqual(importSubscriptions(storage, "[]"), []);
  assert.deepEqual(loadSubscriptions(storage), []);
});

test("backup import rejects duplicate subscription ids", () => {
  const storage = memoryStorage(JSON.stringify([valid]));
  assert.throws(
    () => importSubscriptions(storage, JSON.stringify([valid, { ...valid, name: "Duplicate" }])),
    /duplicate subscription ids/
  );
  assert.deepEqual(loadSubscriptions(storage), [valid]);
});

test("backup import accepts legacy wrapper and field aliases", () => {
  const legacy = {
    subscriptions: [{
      uuid: "legacy-1",
      serviceName: "Video",
      amount: "12.50",
      currencyCode: "dzd",
      billingCycle: "monthly",
      renewalDate: "2027-02-15T00:00:00.000Z",
      trialExpiryDate: "2027-02-10T00:00:00.000Z"
    }]
  };
  assert.deepEqual(parseBackupSubscriptions(JSON.stringify(legacy)), [{
    id: "legacy-1",
    name: "Video",
    price: 12.5,
    currency: "DZD",
    cycle: "month",
    date: "2027-02-15",
    category: "other",
    trialEndDate: "2027-02-10",
    channel: "unknown",
    manageUrl: null,
    cancelUrl: null
  }]);
});

test("legacy numeric trial timestamps normalize to date-only", () => {
  const imported = parseBackupSubscriptions(JSON.stringify({
    items: [{ ...valid, trialEndDate: Date.UTC(2027, 1, 10) }]
  }));
  assert.equal(imported[0].trialEndDate, "2027-02-10");
});

test("backup import accepts legacy services array and generates missing ids", () => {
  const legacy = { services: [{
    title: "Cloud",
    cost: 5,
    currency: "EUR",
    frequency: "annually",
    nextPaymentDate: "2027-06-01"
  }] };
  const imported = parseBackupSubscriptions(JSON.stringify(legacy));
  assert.equal(imported.length, 1);
  assert.equal(imported[0].id, "imported-0");
  assert.equal(imported[0].cycle, "year");
  assert.equal(imported[0].date, "2027-06-01");
});

test("legacy import rejects records with missing required billing data", () => {
  assert.throws(
    () => parseBackupSubscriptions(JSON.stringify({ items: [{ name: "Broken" }] }))
  );
});

test("backup document accepts a bare subscription array without app or version metadata", () => {
  const document = parseBackupDocument(JSON.stringify([valid]));
  assert.deepEqual(document.subscriptions, [valid]);
  assert.equal(document.hasBudget, false);
  assert.equal(document.locale, undefined);
});

test("backup document accepts legacy items even when envelope metadata is absent or foreign", () => {
  const document = parseBackupDocument(JSON.stringify({
    app: "LegacySubscriptions",
    version: 7,
    items: [{
      id: "legacy-items-1",
      name: "Video",
      price: 7.5,
      currency: "EUR",
      cycle: "month",
      date: "2027-04-10"
    }]
  }));
  assert.equal(document.subscriptions.length, 1);
  assert.equal(document.subscriptions[0].id, "legacy-items-1");
});

test("backup document accepts data.services and nested backup metadata", () => {
  const document = parseBackupDocument(JSON.stringify({
    data: {
      services: [{
        uuid: "legacy-service-1",
        service: "Cloud",
        amount: 4,
        currency: "DZD",
        interval: "monthly",
        billingDate: "2027-05-12"
      }],
      budget: { amount: 80, currency: "DZD" },
      locale: "ar"
    }
  }));
  assert.equal(document.subscriptions.length, 1);
  assert.equal(document.subscriptions[0].name, "Cloud");
  assert.equal(document.hasBudget, true);
  assert.deepEqual(document.budget, { amount: 80, currency: "DZD" });
  assert.equal(document.locale, "ar");
});

test("backup document rejects malformed JSON and unsupported or invalid subscription lists", () => {
  assert.throws(() => parseBackupDocument("{broken"), SyntaxError);
  assert.throws(() => parseBackupDocument(JSON.stringify({ app: "Lopyra", version: 1 })), TypeError);
  assert.throws(() => parseBackupDocument(JSON.stringify({ items: [{ ...valid, price: -1 }] })));
});

test("subscription validation preserves category and optional free trial date", () => {
  assert.deepEqual(validateSubscription({ ...valid, category: "entertainment", trialEndDate: "2027-02-01" }), {
    ...valid, category: "entertainment", trialEndDate: "2027-02-01"
  });
});

test("legacy records migrate with safe defaults for category and trial date", () => {
  const migrated = parseSubscriptions(JSON.stringify([{ ...valid, category: undefined, trialEndDate: undefined }]));
  assert.equal(migrated[0].category, "other");
  assert.equal(migrated[0].trialEndDate, null);
});


test("backup decoder accepts exactly 2 MiB and rejects one byte over", () => {
  const exact = "[]" + " ".repeat(MAX_BACKUP_BYTES - 2);
  const exactBytes = new TextEncoder().encode(exact);
  assert.equal(exactBytes.byteLength, MAX_BACKUP_BYTES);
  assert.deepEqual(parseBackupDocument(exactBytes.buffer).subscriptions, []);
  const oversizedBytes = new Uint8Array(MAX_BACKUP_BYTES + 1);
  oversizedBytes.set(exactBytes);
  oversizedBytes[oversizedBytes.length - 1] = 0x20;
  assert.throws(() => parseBackupDocument(oversizedBytes.buffer), RangeError);
  assert.throws(() => parseBackupDocument(exact + " "), RangeError);
});

test("backup decoder rejects empty text and empty binary files", () => {
  assert.throws(() => decodeBackupContent(""), SyntaxError);
  assert.throws(() => parseBackupDocument("   "), SyntaxError);
  assert.throws(() => parseBackupDocument(new ArrayBuffer(0)), SyntaxError);
});

test("backup decoder strips a UTF-8 BOM", () => {
  const payload = new TextEncoder().encode(JSON.stringify([valid]));
  const bytes = new Uint8Array(3 + payload.length);
  bytes.set([0xEF, 0xBB, 0xBF], 0);
  bytes.set(payload, 3);
  assert.deepEqual(parseBackupDocument(bytes.buffer).subscriptions, [valid]);
});

test("backup decoder accepts UTF-16 LE and BE BOMs", () => {
  const source = "\uFEFF" + JSON.stringify([valid]);
  const utf16le = Buffer.from(source, "utf16le");
  assert.deepEqual(parseBackupDocument(utf16le).subscriptions, [valid]);
  const utf16be = Buffer.from(utf16le);
  for (let index = 0; index < utf16be.length; index += 2) {
    const first = utf16be[index];
    utf16be[index] = utf16be[index + 1];
    utf16be[index + 1] = first;
  }
  assert.deepEqual(parseBackupDocument(utf16be).subscriptions, [valid]);
});

test("backup document accepts nested data.subscriptions and data.items independently", () => {
  const subscriptions = parseBackupDocument(JSON.stringify({ data: { subscriptions: [valid] } }));
  const items = parseBackupDocument(JSON.stringify({ data: { items: [{ ...valid, id: "nested-item" }] } }));
  assert.deepEqual(subscriptions.subscriptions, [valid]);
  assert.equal(items.subscriptions[0].id, "nested-item");
});

test("backup import rejects invalid currency through the complete document parser", () => {
  const invalidCurrency = { ...valid, currency: "XYZ" };
  assert.throws(
    () => parseBackupDocument(JSON.stringify({ data: { subscriptions: [invalidCurrency] } })),
    /currency/i
  );
});

test("multi-key backup import restores all previous values when a write fails", () => {
  const values = new Map([
    [STORAGE_KEY, JSON.stringify([valid])],
    ["lopyra.budget.v1", JSON.stringify({ amount: 25, currency: "DZD" })],
    ["lopyra.locale.v1", "ar"]
  ]);
  let failOnce = true;
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (key === "lopyra.budget.v1" && failOnce) {
        failOnce = false;
        throw new Error("simulated quota failure");
      }
      values.set(key, String(value));
    },
    removeItem(key) { values.delete(key); }
  };
  const before = [...values.entries()];
  assert.throws(() => writeStorageAtomically(storage, [
    [STORAGE_KEY, JSON.stringify([{ ...valid, id: "new" }])],
    ["lopyra.budget.v1", JSON.stringify({ amount: 100, currency: "EUR" })],
    ["lopyra.locale.v1", "fr"]
  ]), /simulated quota failure/);
  assert.deepEqual([...values.entries()], before);
});

test("multi-key storage transaction validates all keys before writing", () => {
  const storage = memoryStorage(JSON.stringify([valid]));
  assert.throws(() => writeStorageAtomically(storage, [
    [STORAGE_KEY, "[]"],
    [STORAGE_KEY, "[]"]
  ]), /duplicate keys/);
  assert.deepEqual(loadSubscriptions(storage), [valid]);
});


test("multi-key rollback frees storage quota before restoring old values", () => {
  const values = new Map([
    [STORAGE_KEY, "s"],
    ["lopyra.budget.v1", "b"],
    ["lopyra.locale.v1", "ar"]
  ]);
  const maxCharacters = 20;
  const storage = {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      const next = new Map(values);
      next.set(key, String(value));
      const total = [...next.values()].reduce((sum, item) => sum + item.length, 0);
      if (total > maxCharacters) throw new Error("QuotaExceededError");
      values.set(key, String(value));
    },
    removeItem(key) { values.delete(key); }
  };
  const before = [...values.entries()];
  assert.throws(() => writeStorageAtomically(storage, [
    [STORAGE_KEY, "123456789012345"],
    ["lopyra.budget.v1", "1234567890"],
    ["lopyra.locale.v1", "fr"]
  ]), /QuotaExceededError/);
  assert.deepEqual([...values.entries()], before);
});

function multiKeyStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    entries() { return [...values.entries()].sort(([a], [b]) => a.localeCompare(b)); }
  };
}

const currentBudget = { amount: 50, currency: "DZD" };
const currentLocale = "en";

test("budget normalization accepts the exported v1 shape and rejects unsafe values", () => {
  assert.deepEqual(normalizeBackupBudget({ amount: 80, currency: "dzd" }), { amount: 80, currency: "DZD" });
  assert.deepEqual(normalizeBackupBudget({ amount: "12.5", currency: "EUR" }), { amount: 12.5, currency: "EUR" });
  for (const value of [
    null, undefined, "80", 80, [], { amount: -1, currency: "DZD" },
    { amount: "not-a-number", currency: "DZD" }, { amount: Infinity, currency: "DZD" },
    { amount: 80 }, { amount: 80, currency: "XYZ" }
  ]) {
    assert.throws(() => normalizeBackupBudget(value));
  }
});

test("locale normalization keeps only supported locales", () => {
  for (const locale of SUPPORTED_LOCALES) assert.equal(normalizeBackupLocale(locale), locale);
  assert.equal(normalizeBackupLocale("ar", "en"), "ar");
  assert.equal(normalizeBackupLocale("xx", "en"), "en");
  assert.equal(normalizeBackupLocale("tr", "en"), "en");
  assert.equal(normalizeBackupLocale(42, "fr"), "fr");
  assert.equal(normalizeBackupLocale(null), undefined);
});

test("every supported subscription wrapper parses to the same validated records", () => {
  const wrappers = [
    [valid],
    { subscriptions: [valid] },
    { items: [valid] },
    { services: [valid] },
    { data: [valid] },
    { data: { subscriptions: [valid] } },
    { data: { items: [valid] } },
    { data: { services: [valid] } }
  ];
  for (const wrapper of wrappers) {
    assert.deepEqual(parseBackupDocument(JSON.stringify(wrapper)).subscriptions, [valid]);
  }
});

test("backup document validates a root or nested budget before any write", () => {
  assert.deepEqual(parseBackupDocument(JSON.stringify({ subscriptions: [valid], budget: { amount: 10, currency: "eur" } })).budget,
    { amount: 10, currency: "EUR" });
  assert.deepEqual(parseBackupDocument(JSON.stringify({ data: { subscriptions: [valid], budget: { amount: 0, currency: "DZD" } } })).budget,
    { amount: 0, currency: "DZD" });
  for (const budget of [
    null, [], "80", { amount: -1, currency: "DZD" },
    { amount: 1, currency: "XYZ" }, { amount: "x", currency: "DZD" }
  ]) {
    assert.throws(() => parseBackupDocument(JSON.stringify({ subscriptions: [valid], budget })));
  }
});

test("unsupported locale metadata is ignored while supported locale metadata is kept", () => {
  assert.equal(parseBackupDocument(JSON.stringify({ subscriptions: [valid], locale: "xx" })).locale, undefined);
  assert.equal(parseBackupDocument(JSON.stringify({ subscriptions: [valid], locale: "ar" })).locale, "ar");
});

test("unsupported envelope metadata is ignored when a subscription list exists", () => {
  const parsed = parseBackupDocument(JSON.stringify({
    app: "Another tracker",
    version: 99,
    exportedAt: "not-a-date",
    extra: { ignored: true },
    subscriptions: [valid]
  }));
  assert.deepEqual(parsed.subscriptions, [valid]);
  assert.equal(parsed.budget, undefined);
  assert.equal(parsed.locale, undefined);
});

test("backup document rejects duplicate ids across every wrapper", () => {
  const duplicate = [valid, { ...valid, name: "Duplicate" }];
  for (const wrapper of [duplicate, { items: duplicate }, { data: { services: duplicate } }]) {
    assert.throws(() => parseBackupDocument(JSON.stringify(wrapper)), /duplicate subscription ids/);
  }
});

test("exported v1 backup applies subscriptions, budget and locale atomically", () => {
  const storage = multiKeyStorage({
    [STORAGE_KEY]: JSON.stringify([{ ...valid, id: "old" }]),
    [BUDGET_KEY]: JSON.stringify(currentBudget),
    [LOCALE_KEY]: currentLocale
  });
  const envelope = JSON.stringify({
    app: "Lopyra",
    version: 1,
    createdAt: "2026-12-08T00:00:00.000Z",
    locale: "ar",
    budget: { amount: 120, currency: "EUR" },
    subscriptions: [valid]
  });
  const applied = importBackupDocument(storage, envelope, { currentBudget, currentLocale });
  assert.deepEqual(applied.subscriptions, [valid]);
  assert.deepEqual(applied.budget, { amount: 120, currency: "EUR" });
  assert.equal(applied.locale, "ar");
  assert.deepEqual(loadSubscriptions(storage), [valid]);
  assert.deepEqual(JSON.parse(storage.getItem(BUDGET_KEY)), { amount: 120, currency: "EUR" });
  assert.equal(storage.getItem(LOCALE_KEY), "ar");
});

test("a backup without a budget or locale keeps the current values", () => {
  const storage = multiKeyStorage();
  const applied = importBackupDocument(storage, JSON.stringify([valid]), { currentBudget, currentLocale: "fr" });
  assert.deepEqual(applied.budget, currentBudget);
  assert.equal(applied.locale, "fr");
});

test("an unsupported locale in a valid backup keeps the current locale", () => {
  const storage = multiKeyStorage();
  const applied = importBackupDocument(storage, JSON.stringify({ subscriptions: [valid], locale: "xx" }),
    { currentBudget, currentLocale: "de" });
  assert.equal(applied.locale, "de");
});

test("every rejected import leaves subscriptions, budget and locale unchanged", () => {
  const initial = {
    [STORAGE_KEY]: JSON.stringify([valid]),
    [BUDGET_KEY]: JSON.stringify(currentBudget),
    [LOCALE_KEY]: "ar"
  };
  const rejected = [
    "{broken",
    "",
    "null",
    JSON.stringify({ app: "Lopyra", version: 1 }),
    JSON.stringify({ items: [{ ...valid, price: -1 }] }),
    JSON.stringify({ subscriptions: [valid], budget: { amount: -5, currency: "DZD" } }),
    JSON.stringify({ subscriptions: [valid], budget: { amount: 5, currency: "XYZ" } }),
    JSON.stringify([valid, { ...valid, name: "Duplicate" }]),
    JSON.stringify({ data: { subscriptions: [{ ...valid, date: "2027-02-29" }] } }),
    JSON.stringify({ subscriptions: [{ ...valid, manageUrl: "http://billing.example.com/manage" }] }),
    JSON.stringify({ subscriptions: [{ ...valid, cancelUrl: "javascript:alert(1)" }] }),
    JSON.stringify({ subscriptions: [valid], padding: "x".repeat(MAX_BACKUP_BYTES) })
  ];
  for (const serialized of rejected) {
    const storage = multiKeyStorage(initial);
    const before = storage.entries();
    assert.throws(() => importBackupDocument(storage, serialized, { currentBudget, currentLocale: "ar" }));
    assert.deepEqual(storage.entries(), before, "rejected import mutated storage: " + serialized.slice(0, 40));
  }
});

test("applyBackupDocument refuses a malformed parsed document before writing", () => {
  const storage = multiKeyStorage({ [STORAGE_KEY]: JSON.stringify([valid]) });
  const before = storage.entries();
  assert.throws(() => applyBackupDocument(storage, { subscriptions: "nope" }, { currentBudget, currentLocale }));
  assert.throws(() => applyBackupDocument(storage, null, { currentBudget, currentLocale }));
  assert.deepEqual(storage.entries(), before);
});

test("subscription schema defaults purchase channel and custom links without losing old backups", () => {
  const migrated = validateSubscription({ ...valid, channel: undefined, manageUrl: undefined, cancelUrl: undefined });
  assert.equal(migrated.channel, "unknown");
  assert.equal(migrated.manageUrl, null);
  assert.equal(migrated.cancelUrl, null);
  assert.deepEqual(parseBackupSubscriptions(JSON.stringify([valid])), [valid]);
});

test("subscription schema normalizes purchase channel aliases", () => {
  assert.equal(validateSubscription({ ...valid, channel: "Google Play" }).channel, "google-play");
  assert.equal(validateSubscription({ ...valid, channel: "ios" }).channel, "apple-app-store");
  assert.equal(validateSubscription({ ...valid, channel: "provider website" }).channel, "provider-website");
  assert.equal(validateSubscription({ ...valid, channel: "telecom" }).channel, "carrier-third-party");
  assert.equal(validateSubscription({ ...valid, channel: "unexpected" }).channel, "unknown");
});

test("subscription schema accepts HTTPS custom links and rejects unsafe links", () => {
  const stored = validateSubscription({
    ...valid,
    channel: "provider-website",
    manageUrl: "https://billing.example.com/manage",
    cancelUrl: "https://billing.example.com/cancel"
  });
  assert.equal(stored.manageUrl, "https://billing.example.com/manage");
  assert.equal(stored.cancelUrl, "https://billing.example.com/cancel");

  for (const value of [
    "http://billing.example.com/manage",
    "javascript:alert(1)",
    "data:text/html,hello",
    "https://user:pass@billing.example.com/manage",
    "https://localhost/manage",
    "https://127.0.0.1/manage"
  ]) {
    assert.throws(() => validateSubscription({ ...valid, manageUrl: value }), undefined, value);
  }
});

test("legacy backups map billing channel and custom link aliases", () => {
  const imported = parseBackupSubscriptions(JSON.stringify({
    services: [{
      title: "Streaming",
      cost: 10,
      currency: "USD",
      frequency: "monthly",
      nextPaymentDate: "2027-04-01",
      billingChannel: "Google Play",
      managementUrl: "https://billing.example.com/manage",
      cancellationUrl: "https://billing.example.com/cancel"
    }]
  }));
  assert.equal(imported[0].channel, "google-play");
  assert.equal(imported[0].manageUrl, "https://billing.example.com/manage");
  assert.equal(imported[0].cancelUrl, "https://billing.example.com/cancel");
});

test("v1 export round-trips channel and custom links", () => {
  const record = {
    ...valid,
    channel: "provider-website",
    manageUrl: "https://billing.example.com/manage",
    cancelUrl: "https://billing.example.com/cancel"
  };
  const document = parseBackupDocument(JSON.stringify({
    app: "Lopyra",
    version: 1,
    subscriptions: [record],
    budget: currentBudget,
    locale: "en"
  }));
  assert.deepEqual(document.subscriptions, [record]);
  assert.equal(document.subscriptions[0].channel, "provider-website");
});

test("deleteSubscription removes the matching record and persists the rest", () => {
  const keep = { ...valid, id: "keep", name: "Keep" };
  const drop = { ...valid, id: "drop", name: "Drop" };
  const storage = memoryStorage(JSON.stringify([keep, drop]));
  const result = deleteSubscription(storage, "drop");
  assert.equal(result.removed, true);
  assert.deepEqual(result.subscriptions.map((item) => item.id), ["keep"]);
  assert.deepEqual(loadSubscriptions(storage).map((item) => item.id), ["keep"]);
});

test("deleteSubscription on an unknown id leaves stored data unchanged", () => {
  const storage = memoryStorage(JSON.stringify([valid]));
  const result = deleteSubscription(storage, "missing");
  assert.equal(result.removed, false);
  assert.deepEqual(result.subscriptions, [valid]);
  assert.deepEqual(loadSubscriptions(storage), [valid]);
});

test("deleteSubscription requires a non-empty id and usable storage", () => {
  const storage = memoryStorage(JSON.stringify([valid]));
  assert.throws(() => deleteSubscription(storage, ""), TypeError);
  assert.throws(() => deleteSubscription(storage, "   "), TypeError);
  assert.throws(() => deleteSubscription(storage, 42), TypeError);
  assert.throws(() => deleteSubscription(null, "sub-1"), TypeError);
});
