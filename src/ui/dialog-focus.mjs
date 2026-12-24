export function resolveReturnFocus(returnFocus, confirmed) {
  return typeof returnFocus === "function" ? returnFocus(Boolean(confirmed)) : returnFocus;
}
