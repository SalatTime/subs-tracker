import test from "node:test";
import assert from "node:assert/strict";
import {
  STORAGE_KEY,
  importSubscriptions,
  loadSubscriptions,
  parseSubscriptions,
  saveSubscriptions,
  validateSubscription
} from "../src/storage/subscriptions.mjs";

const valid = {
  id: "sub-1",
  name: "Music",
  price: 9.99,
  currency: "DZD",
  cycle: "month",
  date: "2027-01-31"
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
    { ...valid, date: "2027-13-01" }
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
