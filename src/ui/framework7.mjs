import { FRAMEWORK7_THEME_CLASS, framework7RootClasses, framework7StylesheetFor } from "./theme.mjs";

let started = false;

// Applies the Framework7 Material theme classes and keeps `.dark` in sync with the OS.
export function initFramework7() {
  if (started) return;
  started = true;
  const root = document.documentElement;
  const media = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null;
  const sync = () => {
    root.classList.remove(FRAMEWORK7_THEME_CLASS, "dark");
    root.classList.add(...framework7RootClasses({ dark: Boolean(media?.matches) }));
  };
  sync();
  media?.addEventListener?.("change", sync);
  document.getElementById("app")?.classList.add("framework7-root");
}

export function applyFramework7Direction(direction) {
  const link = document.getElementById("framework7Stylesheet");
  if (!link) return;
  const href = framework7StylesheetFor(direction);
  if (link.getAttribute("href") !== href) link.setAttribute("href", href);
}

export function scrollPageToTop() {
  const content = document.getElementById("pageContent");
  if (content) content.scrollTo({ top: 0, behavior: "smooth" });
  else window.scrollTo({ top: 0, behavior: "smooth" });
}
