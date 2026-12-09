function parseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new RangeError("Date must use YYYY-MM-DD.");
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new RangeError("Date must be a real calendar day.");
  }
  return date;
}

function dateKey(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateValue, days) {
  const date = parseDate(dateValue);
  date.setUTCDate(date.getUTCDate() + days);
  return dateKey(date);
}

/**
 * Returns an occurrence index at or just before the first billing date on or after
 * `targetDate`. Starting a projection here keeps old imported dates bounded instead
 * of walking every weekly/monthly/yearly occurrence since the original start.
 */
export function getFirstOccurrenceOnOrAfter(startDate, cycle, targetDate) {
  const start = parseDate(startDate);
  const target = parseDate(targetDate);
  let occurrence;
  if (cycle === "week") {
    occurrence = Math.floor((target.getTime() - start.getTime()) / (7 * 86400000));
  } else if (cycle === "month") {
    occurrence = (target.getUTCFullYear() - start.getUTCFullYear()) * 12 +
      (target.getUTCMonth() - start.getUTCMonth());
  } else if (cycle === "year") {
    occurrence = target.getUTCFullYear() - start.getUTCFullYear();
  } else {
    throw new RangeError("Unsupported billing cycle.");
  }
  return Math.max(0, occurrence - 1);
}

export function getBillingOccurrence(startDate, cycle, occurrence) {
  if (!Number.isInteger(occurrence) || occurrence < 0) {
    throw new RangeError("Occurrence must be a non-negative integer.");
  }
  const start = parseDate(startDate);
  if (cycle === "week") {
    start.setUTCDate(start.getUTCDate() + (occurrence * 7));
    return dateKey(start);
  }
  if (cycle === "month") {
    const targetMonth = start.getUTCMonth() + occurrence;
    const year = start.getUTCFullYear() + Math.floor(targetMonth / 12);
    const month = ((targetMonth % 12) + 12) % 12;
    const day = Math.min(start.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    return dateKey(new Date(Date.UTC(year, month, day)));
  }
  if (cycle === "year") {
    const year = start.getUTCFullYear() + occurrence;
    const month = start.getUTCMonth();
    const day = Math.min(start.getUTCDate(), new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    return dateKey(new Date(Date.UTC(year, month, day)));
  }
  throw new RangeError("Unsupported billing cycle.");
}

export function getCalendarGrid(year, month) {
  const first = new Date(Date.UTC(year, month, 1));
  const mondayOffset = (first.getUTCDay() + 6) % 7;
  const start = new Date(Date.UTC(year, month, 1 - mondayOffset));
  return Array.from({ length: 42 }, (_, index) => {
    const cell = new Date(start);
    cell.setUTCDate(start.getUTCDate() + index);
    return dateKey(cell);
  });
}

export function getEventsForMonth(subscriptions, year, month) {
  const start = dateKey(new Date(Date.UTC(year, month, 1)));
  const end = dateKey(new Date(Date.UTC(year, month + 1, 0)));
  const events = [];

  for (const item of subscriptions) {
    if (item.trialEndDate && item.trialEndDate >= start && item.trialEndDate <= end) {
      events.push({
        id: item.id + ":trial:" + item.trialEndDate,
        subscriptionId: item.id,
        name: item.name,
        date: item.trialEndDate,
        kind: "trial",
        price: item.price,
        currency: item.currency
      });
    }

    const firstOccurrence = getFirstOccurrenceOnOrAfter(item.date, item.cycle, start);
    for (let occurrence = firstOccurrence; occurrence < firstOccurrence + 1200; occurrence += 1) {
      const date = getBillingOccurrence(item.date, item.cycle, occurrence);
      if (date > end) break;
      if (date >= start && date !== item.trialEndDate) {
        events.push({
          id: item.id + ":renewal:" + date,
          subscriptionId: item.id,
          name: item.name,
          date,
          kind: "renewal",
          price: item.price,
          currency: item.currency
        });
      }
      if (occurrence === firstOccurrence + 1199) throw new RangeError("Too many billing occurrences to project.");
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}
