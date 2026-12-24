import test from "node:test";
import assert from "node:assert/strict";
import { addDays, getBillingOccurrence, getCalendarGrid, getEventsForMonth, getFirstOccurrenceOnOrAfter } from "../src/domain/calendar.mjs";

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

test("December 2026 keeps six rows from 30 November to 10 January", () => {
  const grid = getCalendarGrid(2026, 11);
  assert.equal(grid.length, 42);
  assert.equal(grid[0], "2026-11-30");
  assert.equal(grid[41], "2027-01-10");
});

test("calendar displays a trial event instead of duplicating the same-day first renewal", () => {
  const events = getEventsForMonth([{
    id: "sub-1", name: "Video", price: 10, currency: "EUR", cycle: "month",
    date: "2027-01-31", category: "entertainment", trialEndDate: "2027-02-28"
  }], 2027, 1);
  assert.deepEqual(events.map((event) => [event.date, event.kind]), [["2027-02-28", "trial"]]);
});

test("old recurring start dates project only the requested month instead of throwing", () => {
  const oldWeekly = {
    id: "old-weekly", name: "Legacy weekly", price: 5, currency: "USD", cycle: "week",
    date: "1990-01-01", category: "other", trialEndDate: null
  };
  const oldMonthly = {
    id: "old-monthly", name: "Legacy monthly", price: 5, currency: "USD", cycle: "month",
    date: "1990-01-31", category: "other", trialEndDate: null
  };
  const weeklyEvents = getEventsForMonth([oldWeekly], 2026, 11);
  assert.deepEqual(weeklyEvents.map((event) => event.date),
    ["2026-12-07", "2026-12-14", "2026-12-21", "2026-12-28"]);
  const monthlyEvents = getEventsForMonth([oldMonthly], 2026, 11);
  assert.deepEqual(monthlyEvents.map((event) => event.date), ["2026-12-31"]);
});

test("the occurrence search starts near the target date and never skips a matching renewal", () => {
  assert.ok(getFirstOccurrenceOnOrAfter("1990-01-01", "week", "2026-12-01") > 1900);
  const occurrence = getFirstOccurrenceOnOrAfter("2027-01-31", "month", "2027-02-01");
  assert.equal(occurrence, 0);
  assert.equal(getBillingOccurrence("2027-01-31", "month", occurrence + 1), "2027-02-28");
});
