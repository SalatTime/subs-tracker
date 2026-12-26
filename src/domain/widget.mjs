function safeText(value, fallback, maxLength) {
  const text = typeof value === "string" ? value : "";
  const normalized = text.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return Array.from(normalized || fallback).slice(0, maxLength).join("");
}

export function buildWidgetSnapshot(input = {}) {
  return {
    monthlyLabel: safeText(input.monthlyLabel, "MONTHLY SPEND", 48),
    monthlyValue: safeText(input.monthlyValue, "—", 64),
    nextLabel: safeText(input.nextLabel, "NEXT RENEWAL", 48),
    nextValue: safeText(input.nextValue, "—", 96)
  };
}
