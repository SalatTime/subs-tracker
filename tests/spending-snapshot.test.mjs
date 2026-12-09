import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { summarizeSpending } from "../src/domain/finance.mjs";
import { buildSpendingSnapshotModel } from "../src/ui/spending-snapshot.mjs";
import { SUPPORTED_LOCALES, translate } from "../src/i18n/messages.mjs";

const app = readFileSync(new URL("../src/app.mjs", import.meta.url), "utf8");

test("snapshot keeps each currency total in its own group", () => {
  const summaries = summarizeSpending([
    { price: 20, cycle: "month", currency: "DZD", category: "entertainment" },
    { price: 10, cycle: "month", currency: "DZD", category: "productivity" },
    { price: 6, cycle: "month", currency: "EUR", category: "cloud" }
  ]);
  const model = buildSpendingSnapshotModel(summaries);
  assert.equal(model.empty, false);
  assert.equal(model.groups.length, 2);
  assert.equal(model.groups.find((group) => group.currency === "DZD").total, 30);
  assert.equal(model.groups.find((group) => group.currency === "EUR").total, 6);
});

test("snapshot exposes an explicit empty state when there are no subscriptions", () => {
  const model = buildSpendingSnapshotModel(summarizeSpending([]));
  assert.equal(model.empty, true);
  assert.deepEqual(model.groups, []);
});

test("snapshot preserves category grouping and monthly amounts within a currency", () => {
  const summaries = summarizeSpending([
    { price: 12, cycle: "month", currency: "DZD", category: "entertainment" },
    { price: 8, cycle: "month", currency: "DZD", category: "entertainment" },
    { price: 15, cycle: "month", currency: "DZD", category: "productivity" }
  ]);
  const dzd = buildSpendingSnapshotModel(summaries).groups[0];
  assert.equal(dzd.total, 35);
  assert.deepEqual(dzd.categories.map(({ category, amount }) => ({ category, amount })), [
    { category: "entertainment", amount: 20 },
    { category: "productivity", amount: 15 }
  ]);
  assert.equal(dzd.categories[0].share, 20 / 35);
});

test("a single subscription produces one currency and one full-share category", () => {
  const model = buildSpendingSnapshotModel(summarizeSpending([
    { price: 9, cycle: "month", currency: "DZD", category: "other" }
  ]));
  assert.equal(model.groups.length, 1);
  assert.equal(model.groups[0].categories.length, 1);
  assert.equal(model.groups[0].categories[0].share, 1);
});

test("spending snapshot copy is present in every supported locale", () => {
  const keys = [
    "spendingSnapshotTitle",
    "spendingSnapshotDescription",
    "spendingSnapshotEmpty",
    "spendingSnapshotCategories",
    "spendingSnapshotBudget",
    "spendingSnapshotChartLabel"
  ];
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of keys) {
      const value = translate(key, locale);
      assert.ok(typeof value === "string" && value.length > 0 && value !== key,
        `${locale} is missing ${key}`);
    }
  }
});

test("saving a budget refreshes both spending views and only commits after storage succeeds", () => {
  assert.match(app,
    /localStorage\.setItem\(BUDGET_KEY, JSON\.stringify\(nextBudget\)\);[\s\S]*?budget = nextBudget;[\s\S]*?renderSpendingInsights\(\);[\s\S]*?renderSpendingSnapshot\(\)/);
});
