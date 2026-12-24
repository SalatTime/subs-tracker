export function nextCycleIndex(current, key, rtl, length) {
  if (current < 0 || length < 1) return null;
  if (key === "Home") return 0;
  if (key === "End") return length - 1;
  const step = key === "ArrowRight" ? (rtl ? -1 : 1)
    : key === "ArrowLeft" ? (rtl ? 1 : -1)
      : key === "ArrowDown" ? 1
        : key === "ArrowUp" ? -1
          : 0;
  if (!step) return null;
  return (current + step + length) % length;
}
