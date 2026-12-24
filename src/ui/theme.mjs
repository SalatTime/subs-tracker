// Pure helpers for the Framework7 theme layer (DOM-free so they can be unit-tested).
// Lopyra uses Framework7's CSS (Material theme) without its JS runtime, so the app bundle
// stays small and the existing vanilla-JS screens keep their own logic.
export const FRAMEWORK7_STYLESHEETS = Object.freeze({
  ltr: "vendor/framework7/framework7.css",
  rtl: "vendor/framework7/framework7-rtl.css"
});

export const FRAMEWORK7_THEME_CLASS = "md";

export function framework7StylesheetFor(direction) {
  return direction === "rtl" ? FRAMEWORK7_STYLESHEETS.rtl : FRAMEWORK7_STYLESHEETS.ltr;
}

export function framework7RootClasses({ dark = false } = {}) {
  return dark ? [FRAMEWORK7_THEME_CLASS, "dark"] : [FRAMEWORK7_THEME_CLASS];
}
