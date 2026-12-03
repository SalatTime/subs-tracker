import test from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_KEY,
  MAX_BACKUP_BYTES,
  decodeBackupContent,
  writeStorageAtomically,
  importSubscriptions,
  loadSubscriptions,
  parseSubscriptions,
  parseBackupSubscriptions,
  parseBackupDocument,
  saveSubscriptions,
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
  trialEndDate: null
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
      renewalDate: "2027-02-15T00:00:00.000Z"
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
    trialEndDate: null
  }]);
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
