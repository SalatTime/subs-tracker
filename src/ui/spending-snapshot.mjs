export function buildSpendingSnapshotModel(summaries) {
  const source = Array.isArray(summaries) ? summaries : [];
  const groups = source
    .filter((group) => group && typeof group.currency === "string" && group.currency.trim())
    .map((group) => {
      const totalValue = Number(group.total);
      const total = Number.isFinite(totalValue) ? totalValue : 0;
      const categories = (Array.isArray(group.categories) ? group.categories : [])
        .filter((entry) => entry && typeof entry === "object")
        .map((entry) => {
          const amountValue = Number(entry.amount);
          const amount = Number.isFinite(amountValue) ? amountValue : 0;
          const shareValue = Number(entry.share);
          const share = Number.isFinite(shareValue)
            ? Math.max(0, Math.min(1, shareValue))
            : total > 0 ? Math.max(0, Math.min(1, amount / total)) : 0;
          return {
            category: typeof entry.category === "string" && entry.category ? entry.category : "other",
            amount,
            share
          };
        })
        .sort((a, b) => b.amount - a.amount);
      return { currency: group.currency, total, categories };
    });
  return { empty: groups.length === 0, groups };
}
