import test from "node:test";
import assert from "node:assert/strict";
import { summarizeSpending, getBudgetStatus } from "../src/domain/finance.mjs";

const subscriptions = [
  { price: 12, cycle: "month", currency: "DZD", category: "entertainment" },
  { price: 120, cycle: "year", currency: "DZD", category: "productivity" },
  { price: 5, cycle: "week", currency: "EUR", category: "cloud" }
];

test("monthly spending groups categories and never mixes currencies", () => {
  const summary = summarizeSpending(subscriptions);
  assert.equal(summary.length, 2);
  const dzd = summary.find((group) => group.currency === "DZD");
  assert.equal(dzd.total, 22);
  assert.equal(dzd.categories.length, 2);
});

test("budget status counts only the selected currency", () => {
  const status = getBudgetStatus(subscriptions, { amount: 30, currency: "DZD" });
  assert.equal(status.spent, 22);
  assert.equal(status.remaining, 8);
  assert.equal(status.overBudget, false);
});

test("budget status detects an exceeded limit and an unset budget", () => {
  assert.equal(getBudgetStatus(subscriptions, { amount: 10, currency: "DZD" }).overBudget, true);
  assert.equal(getBudgetStatus(subscriptions, null).configured, false);
});

test("insights use the same known-service category fallback as the subscription list", () => {
  const summary = summarizeSpending([
    { name: "Netflix", price: 10, cycle: "month", currency: "USD", category: "other" },
    { name: "Unlisted service", price: 5, cycle: "month", currency: "USD", category: "other" }
  ]);
  assert.deepEqual(summary[0].categories.map(({ category, amount }) => ({ category, amount })), [
    { category: "entertainment", amount: 10 },
    { category: "other", amount: 5 }
  ]);
});
