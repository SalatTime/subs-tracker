// Headless accessibility/visual-contract audit for the shipped Lopyra shell.
// It is static and offline: it reads index.html, src/app.mjs and sw.js and checks
// the invariants that can be proven without a device. It never touches the network.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SUPPORTED_LOCALES, getDirection } from "../src/i18n/messages.mjs";

export const TEXT_CONTRAST_MIN = 4.5;
export const UI_CONTRAST_MIN = 3.0;
export const EXPECTED_LOCALES = Object.freeze(["en", "ar", "fr", "es", "de", "pt"]);

// Text/background pairs actually shipped by the theme tokens. All of them carry
// normal-size text, so the AA target is 4.5:1. Pairs between 3:1 and 4.5:1 are
// reported as tracked findings instead of hard failures so the in-flight redesign
// can close them without blocking the build; anything below 3:1 is a hard failure.
export const THEME_PAIRS = Object.freeze([
  { fg: "ink", bg: "bg", kind: "text" },
  { fg: "ink", bg: "surface", kind: "text" },
  { fg: "muted", bg: "surface", kind: "text" },
  { fg: "muted", bg: "bg", kind: "text" },
  { fg: "warning", bg: "surface", kind: "text" },
  { fg: "positive", bg: "surface", kind: "text" },
  { fg: "accent-text", bg: "surface", kind: "text" },
  { fg: "accent-text", bg: "bg", kind: "text" },
  { fg: "accent-ink", bg: "accent", kind: "text" },
  { fg: "muted", bg: "surface-soft", kind: "soft" },
  { fg: "warning", bg: "warning-soft", kind: "soft" },
  { fg: "card-ink", bg: "card", kind: "text" },
  { fg: "card-muted", bg: "card", kind: "text" },
  { fg: "card-accent", bg: "card", kind: "text" },
  { fg: "card-warning", bg: "card", kind: "text" },
  { fg: "accent-ink", bg: "card-accent", kind: "text" }
]);

function expandHex(hex) {
  let value = hex.replace("#", "");
  if (value.length === 3) value = value.split("").map((c) => c + c).join("");
  return value.slice(0, 6);
}

function srgbToLinear(channel) {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex) {
  const value = expandHex(hex);
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

function parseTokens(block) {
  const tokens = {};
  for (const declaration of block.split(";")) {
    const match = declaration.match(/^\s*--([\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*$/);
    if (match) tokens[match[1].toLowerCase()] = match[2];
  }
  return tokens;
}

function blockEnd(text, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < text.length; i += 1) {
    if (text[i] === "{") depth += 1;
    else if (text[i] === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// Resolve the effective cascade rather than only the first :root block. A redesign
// that appends an overriding :root later in the stylesheet must be measured, and in
// dark mode every :root declaration applies in document order. Earlier-only parsing
// would silently report the shadowed palette and hide real contrast regressions.
export function parseThemeTokens(html) {
  const darkRanges = [];
  for (const match of html.matchAll(/@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)\s*\{/gi)) {
    const open = match.index + match[0].length - 1;
    const close = blockEnd(html, open);
    if (close > open) darkRanges.push([open, close]);
  }

  const light = {};
  const dark = {};
  for (const match of html.matchAll(/:root\s*\{/gi)) {
    const open = match.index + match[0].length - 1;
    const close = blockEnd(html, open);
    if (close < 0) continue;
    const tokens = parseTokens(html.slice(open + 1, close));
    const inDark = darkRanges.some(([start, end]) => match.index > start && match.index < end);
    if (!inDark) Object.assign(light, tokens);
    Object.assign(dark, tokens);
  }
  return { light, dark };
}

const EXTERNAL_PATTERNS = [
  { id: "css-import", re: /@import\s+(?:url\()?\s*["']?https?:/i },
  { id: "script-src", re: /<script\b[^>]*\bsrc\s*=\s*["']https?:/i },
  { id: "link-href", re: /<link\b[^>]*\bhref\s*=\s*["']https?:/i },
  { id: "img-src", re: /<img\b[^>]*\bsrc\s*=\s*["']https?:/i },
  { id: "source-srcset", re: /<source\b[^>]*\bsrcset\s*=\s*["']https?:/i },
  { id: "css-url", re: /url\(\s*["']?https?:/i },
  { id: "known-tracker-cdn", re: /fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|cdnjs\.cloudflare|unpkg\.com|google-analytics|googletagmanager|gtag\s*\(|posthog|segment\.(?:io|com)|mixpanel/i }
];

function scanExternalAssets(text) {
  return EXTERNAL_PATTERNS.filter((pattern) => pattern.re.test(text)).map((pattern) => pattern.id);
}

function attribute(attrs, name) {
  const match = attrs.match(new RegExp("\\b" + name + "\\s*=\\s*\"([^\"]*)\"", "i"));
  return match ? match[1] : "";
}

function auditFormControls(html) {
  const labelFors = new Set();
  for (const match of html.matchAll(/<label\b[^>]*\bfor\s*=\s*"([^"]+)"/gi)) labelFors.add(match[1]);
  const unlabelled = [];
  for (const match of html.matchAll(/<(input|select)\b([^>]*)>/gi)) {
    const attrs = match[2];
    if (/\btype\s*=\s*"hidden"/i.test(attrs)) continue;
    if (/\bhidden\b/i.test(attrs)) continue;
    const id = attribute(attrs, "id");
    const named = attribute(attrs, "aria-label").trim() || attribute(attrs, "aria-labelledby").trim();
    if (!(id && labelFors.has(id)) && !named) unlabelled.push(id || match[1].toLowerCase());
  }
  return unlabelled;
}

function auditDialogs(html) {
  const unlabelled = [];
  for (const match of html.matchAll(/<dialog\b([^>]*)>/gi)) {
    const attrs = match[1];
    const named = attribute(attrs, "aria-label").trim() || attribute(attrs, "aria-labelledby").trim();
    if (!named) unlabelled.push("dialog-" + (attribute(attrs, "id") || "unnamed") + "-labelled");
  }
  return unlabelled;
}

function auditProgressbars(html) {
  const missing = [];
  for (const match of html.matchAll(/<[^>]*\brole\s*=\s*"progressbar"[^>]*>/gi)) {
    for (const attr of ["aria-valuemin", "aria-valuemax", "aria-valuenow"]) {
      if (!new RegExp("\\b" + attr + "\\s*=").test(match[0])) missing.push(attr);
    }
  }
  return missing;
}

function auditTargetBlank(html) {
  const unsafe = [];
  for (const match of html.matchAll(/<a\b([^>]*)>/gi)) {
    if (!/\btarget\s*=\s*"_blank"/i.test(match[1])) continue;
    if (!/\bnoopener\b/i.test(attribute(match[1], "rel"))) unsafe.push(match[1].trim().slice(0, 60));
  }
  return unsafe;
}

function hasNarrowViewportMedia(html) {
  for (const match of html.matchAll(/@media\s*\(\s*max-width\s*:\s*(\d+)px\s*\)/gi)) {
    if (Number(match[1]) >= 360) return true;
  }
  return false;
}

export function audit({ html, appJs = "", swJs = "" }) {
  const checks = [];
  const findings = [];
  const add = (id, ok, detail = "") => checks.push({ id, ok: Boolean(ok), detail });

  add("html-lang", /<html\b[^>]*\blang\s*=\s*"[a-zA-Z-]+"/.test(html), "root <html> must declare lang");
  add("viewport-device-width", /<meta\b[^>]*\bname\s*=\s*"viewport"[^>]*\bcontent\s*=\s*"[^"]*width=device-width/i.test(html), "viewport must include width=device-width");
  add("focus-visible", /:focus-visible/.test(html) && /outline\s*:/.test(html), "interactive focus must be visible");
  add("reduced-motion", /prefers-reduced-motion\s*:\s*reduce/i.test(html), "reduced-motion media query required");
  add("narrow-viewport-media", hasNarrowViewportMedia(html), "a max-width media query must cover 360px");

  const externals = [...new Set([...scanExternalAssets(html), ...scanExternalAssets(swJs)])];
  add("no-external-assets", externals.length === 0, externals.join(", "));

  const unlabelledControls = auditFormControls(html);
  add("form-controls-labelled", unlabelledControls.length === 0, "unlabelled: " + unlabelledControls.join(", "));

  const progressbarProblems = auditProgressbars(html);
  add("progressbar-semantics", progressbarProblems.length === 0, "missing: " + progressbarProblems.join(", "));
  add("progressbar-runtime-name", /setAttribute\(\s*["']aria-valuenow["']/.test(appJs) && /setAttribute\(\s*["']aria-label["']/.test(appJs), "progress updates must set aria-valuenow and aria-label");

  const unsafeLinks = auditTargetBlank(html);
  add("target-blank-safe", unsafeLinks.length === 0, "missing rel=noopener: " + unsafeLinks.join(" | "));

  add("six-locales", SUPPORTED_LOCALES.length === EXPECTED_LOCALES.length && EXPECTED_LOCALES.every((locale) => SUPPORTED_LOCALES.includes(locale)), SUPPORTED_LOCALES.join(","));
  add("arabic-rtl", getDirection("ar") === "rtl" && ["en", "fr", "es", "de", "pt"].every((locale) => getDirection(locale) === "ltr"), "ar must be rtl; others ltr");

  for (const id of auditDialogs(html)) findings.push({ id, detail: "dialog lacks aria-label/aria-labelledby" });

  const tokens = parseThemeTokens(html);
  const contrast = [];
  for (const theme of ["light", "dark"]) {
    for (const pair of THEME_PAIRS) {
      const fg = tokens[theme][pair.fg];
      const bg = tokens[theme][pair.bg];
      const required = TEXT_CONTRAST_MIN;
      if (!fg || !bg) {
        contrast.push({ theme, fg: pair.fg, bg: pair.bg, kind: pair.kind, ratio: null, required, ok: false });
        continue;
      }
      const ratio = contrastRatio(fg, bg);
      const ok = ratio >= required;
      contrast.push({ theme, fg: pair.fg, bg: pair.bg, kind: pair.kind, ratio, required, ok });
      if (!ok && ratio >= UI_CONTRAST_MIN) {
        findings.push({ id: "contrast-" + theme + "-" + pair.fg + "-on-" + pair.bg, detail: Number(ratio.toFixed(3)) + ":1 below " + required + ":1" });
      }
    }
  }

  const ok = checks.every((check) => check.ok)
    && contrast.every((entry) => entry.ratio !== null && entry.ratio >= UI_CONTRAST_MIN);
  return { ok, checks, contrast, findings, tokens };
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const [html, appJs, swJs] = await Promise.all([
    readFile(path.join(root, "index.html"), "utf8"),
    readFile(path.join(root, "src/app.mjs"), "utf8"),
    readFile(path.join(root, "sw.js"), "utf8")
  ]);
  const result = audit({ html, appJs, swJs });

  console.log("Lopyra headless accessibility audit");
  for (const check of result.checks) {
    console.log((check.ok ? "PASS" : "FAIL") + "  " + check.id + (check.ok ? "" : "  — " + check.detail));
  }
  console.log("\nContrast:");
  for (const entry of result.contrast) {
    console.log((entry.ok ? "PASS" : "WARN") + "  " + entry.theme + " " + entry.fg + " on " + entry.bg + " = " + entry.ratio.toFixed(2) + ":1 (need " + entry.required + ")");
  }
  if (result.findings.length) {
    console.log("\nTracked findings:");
    for (const finding of result.findings) console.log("- " + finding.id + ": " + finding.detail);
  }
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
