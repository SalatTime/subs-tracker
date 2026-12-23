import Framework7 from "framework7/bundle";
import "framework7/css/bundle";

// Framework7's click handler calls preventDefault on every anchor. Treating all
// anchors as external keeps the existing skip link and management links native.
const EXTERNAL_LINKS = "a[href]";

export function initFramework7Shell() {
  const root = document.getElementById("app");
  if (!root) return null;
  return new Framework7({
    el: root,
    theme: "md",
    darkMode: false,
    router: false,
    clicks: { externalLinks: EXTERNAL_LINKS },
    touch: { tapHold: false }
  });
}
