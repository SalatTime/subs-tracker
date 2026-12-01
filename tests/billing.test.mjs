import test from "node:test";
import assert from "node:assert/strict";
import { annualEquivalent, assertValidCycle, assertValidPrice, monthlyEquivalent } from "../src/domain/billing.mjs";

test("monthly billing keeps its price unchanged", () => {
  assert.equal(monthlyEquivalent(12.5, "month"), 12.5);
});

test("yearly billing is divided across twelve months", () => {
  assert.equal(monthlyEquivalent(120, "year"), 10);
});

test("weekly billing is annualized using 52 weeks", () => {
  assert.equal(monthlyEquivalent(12, "week"), 52);
});

test("annual equivalent reverses the monthly estimate", () => {
  assert.equal(annualEquivalent(120, "year"), 120);
  assert.equal(annualEquivalent(12, "week"), 624);
});

test("price validation rejects zero, negative, and non-finite values", () => {
  for (const value of [0, -1, NaN, Infinity, -Infinity, "not-a-price", true, null, []]) {
    assert.throws(() => assertValidPrice(value), RangeError);
  }
});

test("price validation accepts positive numeric strings", () => {
  assert.equal(assertValidPrice("19.99"), 19.99);
});

test("cycle validation only accepts supported billing cycles", () => {
  for (const cycle of ["week", "month", "year"]) {
    assert.equal(assertValidCycle(cycle), cycle);
  }
  assert.throws(() => assertValidCycle("daily"), RangeError);
});
