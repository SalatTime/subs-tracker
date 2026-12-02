import test from "node:test";
import assert from "node:assert/strict";
import { addDays, getBillingOccurrence, getCalendarGrid, getEventsForMonth } from "../src/domain/calendar.mjs";

test("monthly recurrence preserves the original day across short months", () => {
  assert.equal(getBillingOccurrence("2027-01-31", "month", 1), "2027-02-28");
  assert.equal(getBillingOccurrence("2027-01-31", "month", 2), "2027-03-31");
});

test("yearly recurrence handles leap days", () => {
  assert.equal(getBillingOccurrence("2024-02-29", "year", 1), "2025-02-28");
  assert.equal(getBillingOccurrence("2024-02-29", "year", 4), "2028-02-29");
});

test("weekly recurrence and day offsets use calendar days", () => {
  assert.equal(getBillingOccurrence("2027-01-01", "week", 2), "2027-01-15");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
});

test("calendar grid is six Monday-first weeks", () => {
  const grid = getCalendarGrid(2027, 1);
  assert.equal(grid.length, 42);
  assert.equal(new Date(grid[0] + "T00:00:00Z").getUTCDay(), 1);
});

test("calendar displays a trial event instead of duplicating the same-day first renewal", () => {
  const events = getEventsForMonth([{
    id: "sub-1", name: "Video", price: 10, currency: "EUR", cycle: "month",
    date: "2027-01-31", category: "entertainment", trialEndDate: "2027-02-28"
  }], 2027, 1);
  assert.deepEqual(events.map((event) => [event.date, event.kind]), [["2027-02-28", "trial"]]);
});
