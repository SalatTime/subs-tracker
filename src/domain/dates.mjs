function toOrdinal(value) {
  if (typeof value !== "string" || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) {
    throw new RangeError("Date must use the YYYY-MM-DD format.");
  }
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new RangeError("Date must be a real calendar date.");
  }
  return Date.UTC(year, month - 1, day) / 86400000;
}

export function daysBetweenDateOnly(fromDate, toDate) {
  return toOrdinal(toDate) - toOrdinal(fromDate);
}

export function daysUntilDate(targetDate, todayDate) {
  return daysBetweenDateOnly(todayDate, targetDate);
}
