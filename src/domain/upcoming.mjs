export function getUpcomingPayments(subscriptions, limit = 3) {
  const safeLimit = Number.isInteger(limit) && limit > 0 ? limit : 3;
  return [...subscriptions]
    .sort((a, b) => String(a.date).localeCompare(String(b.date)) ||
      String(a.name).localeCompare(String(b.name)))
    .slice(0, safeLimit);
}
