import { monthlyEquivalent } from "./billing.mjs";

const SORTS = Object.freeze(["renewal", "name", "amount"]);

function searchableText(item) {
  return [item.name, item.category, item.currency, item.cycle].filter(Boolean).join(" ").toLocaleLowerCase();
}

export function filterSubscriptions(subscriptions, query = "") {
  const needle = String(query).trim().toLocaleLowerCase();
  if (!needle) return [...subscriptions];
  return subscriptions.filter((item) => searchableText(item).includes(needle));
}

export function sortSubscriptions(subscriptions, sort = "renewal", locale = "en") {
  const mode = SORTS.includes(sort) ? sort : "renewal";
  const collator = new Intl.Collator(locale, { sensitivity: "base" });
  return [...subscriptions].sort((a, b) => {
    if (mode === "name") return collator.compare(a.name, b.name) || a.date.localeCompare(b.date);
    if (mode === "amount") {
      return a.currency.localeCompare(b.currency) ||
        monthlyEquivalent(b.price, b.cycle) - monthlyEquivalent(a.price, a.cycle) ||
        collator.compare(a.name, b.name);
    }
    return a.date.localeCompare(b.date) || collator.compare(a.name, b.name);
  });
}

export function prepareSubscriptionList(subscriptions, { query = "", sort = "renewal", locale = "en" } = {}) {
  return sortSubscriptions(filterSubscriptions(subscriptions, query), sort, locale);
}
