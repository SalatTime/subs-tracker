import { monthlyEquivalent } from "./billing.mjs";

export const FINANCE_CATEGORIES = Object.freeze([
  "entertainment", "productivity", "cloud", "gaming",
  "social", "education", "health", "other"
]);

export function summarizeSpending(subscriptions) {
  const currencies = new Map();
  for (const item of subscriptions) {
    const amount = monthlyEquivalent(item.price, item.cycle);
    if (!currencies.has(item.currency)) {
      currencies.set(item.currency, { currency: item.currency, total: 0, categories: new Map() });
    }
    const group = currencies.get(item.currency);
    const category = FINANCE_CATEGORIES.includes(item.category) ? item.category : "other";
    group.total += amount;
    group.categories.set(category, (group.categories.get(category) || 0) + amount);
  }
  return [...currencies.values()]
    .map((group) => ({
      currency: group.currency,
      total: group.total,
      categories: [...group.categories.entries()]
        .map(([category, amount]) => ({ category, amount, share: group.total > 0 ? amount / group.total : 0 }))
        .sort((a, b) => b.amount - a.amount)
    }))
    .sort((a, b) => b.total - a.total);
}

export function getCurrencyProjection(subscriptions, currency) {
  const group = summarizeSpending(subscriptions).find((entry) => entry.currency === currency);
  const monthly = group?.total || 0;
  return {
    currency: currency || null,
    monthly,
    yearly: monthly * 12,
    categories: group?.categories || []
  };
}

export function getBudgetStatus(subscriptions, budget) {
  const amount = Number(budget?.amount);
  const currency = budget?.currency;
  const group = summarizeSpending(subscriptions).find((entry) => entry.currency === currency);
  const spent = group?.total || 0;
  if (!Number.isFinite(amount) || amount <= 0 || !currency) {
    return { configured: false, currency: currency || null, budget: 0, spent, remaining: 0, percentage: 0, overBudget: false };
  }
  return {
    configured: true,
    currency,
    budget: amount,
    spent,
    remaining: amount - spent,
    percentage: Math.min(100, (spent / amount) * 100),
    overBudget: spent > amount
  };
}
