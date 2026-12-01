import test from "node:test";
import assert from "node:assert/strict";
import { daysBetweenDateOnly, daysUntilDate } from "../src/domain/dates.mjs";

test("date-only differences use calendar days", () => {
  assert.equal(daysBetweenDateOnly("2026-12-01", "2026-12-02"), 1);
  assert.equal(daysBetweenDateOnly("2026-12-02", "2026-12-01"), -1);
});

test("date-only differences handle leap days", () => {
  assert.equal(daysBetweenDateOnly("2024-02-28", "2024-03-01"), 2);
});

test("days until a renewal may be negative, zero, or positive", () => {
  assert.equal(daysUntilDate("2026-12-03", "2026-12-02"), 1);
  assert.equal(daysUntilDate("2026-12-02", "2026-12-02"), 0);
  assert.equal(daysUntilDate("2026-12-01", "2026-12-02"), -1);
});

test("invalid calendar dates are rejected", () => {
  assert.throws(() => daysUntilDate("2027-02-29", "2027-02-01"), RangeError);
});
