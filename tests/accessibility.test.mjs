import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  audit,
  contrastRatio,
  parseThemeTokens,
  TEXT_CONTRAST_MIN,
  UI_CONTRAST_MIN,
  EXPECTED_LOCALES
} from "../scripts/a11y-audit.mjs";
import { SUPPORTED_LOCALES, getDirection } from "../src/i18n/messages.mjs";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => readFile(path.join(root, file), "utf8");

// The previously tracked M5 findings are closed by the Orbit Finance + Renewal
// Radar work (editor dialog label, light muted-on-surface-soft contrast). Any new
// finding now fails the regression guard below until it is documented here.
const KNOWN_FINDINGS = new Set();

async function loadAudit() {
  const [html, appJs, swJs] = await Promise.all([read("index.html"), read("src/app.mjs"), read("sw.js")]);
  return audit({ html, appJs, swJs });
}

test("headless accessibility audit passes every hard structural check", async () => {
  const result = await loadAudit();
  const failed = result.checks.filter((check) => !check.ok);
  assert.deepEqual(failed, [], "failed checks: " + failed.map((check) => check.id + " (" + check.detail + ")").join("; "));
  assert.equal(result.ok, true);
});

test("root document declares language, viewport, visible focus and reduced motion", async () => {
  const result = await loadAudit();
  const byId = new Map(result.checks.map((check) => [check.id, check]));
  for (const id of ["html-lang", "viewport-device-width", "focus-visible", "reduced-motion", "narrow-viewport-media"]) {
    assert.ok(byId.has(id), "missing check " + id);
    assert.equal(byId.get(id).ok, true, id + " failed");
  }
});

test("shipped shell makes no external asset, font or tracker requests", async () => {
  const result = await loadAudit();
  const check = result.checks.find((entry) => entry.id === "no-external-assets");
  assert.equal(check.ok, true, check.detail);
});

test("every visible form control has an accessible label", async () => {
  const result = await loadAudit();
  const check = result.checks.find((entry) => entry.id === "form-controls-labelled");
  assert.equal(check.ok, true, check.detail);
});

test("progress bars expose value semantics and a runtime accessible name", async () => {
  const result = await loadAudit();
  for (const id of ["progressbar-semantics", "progressbar-runtime-name"]) {
    assert.equal(result.checks.find((entry) => entry.id === id).ok, true, id);
  }
});

test("new-tab management links are opener-safe", async () => {
  const result = await loadAudit();
  assert.equal(result.checks.find((entry) => entry.id === "target-blank-safe").ok, true);
});

test("six locales remain and Arabic is the only RTL locale", () => {
  assert.deepEqual(SUPPORTED_LOCALES, EXPECTED_LOCALES);
  assert.equal(getDirection("ar"), "rtl");
  for (const locale of ["en", "fr", "es", "de", "pt"]) assert.equal(getDirection(locale), "ltr");
});

test("primary text/background pairs meet WCAG AA contrast", async () => {
  const result = await loadAudit();
  const failures = result.contrast.filter((entry) => entry.kind === "text" && entry.ratio !== null && entry.ratio < TEXT_CONTRAST_MIN);
  assert.deepEqual(failures, [], "below AA: " + failures.map((entry) => entry.theme + " " + entry.fg + "/" + entry.bg + " " + entry.ratio).join("; "));
});

test("no contrast pair falls below the non-text 3:1 floor", async () => {
  const result = await loadAudit();
  const failures = result.contrast.filter((entry) => entry.ratio === null || entry.ratio < UI_CONTRAST_MIN);
  assert.deepEqual(failures, []);
});

test("only documented M5 findings remain (regression guard)", async () => {
  const result = await loadAudit();
  const unexpected = result.findings.filter((finding) => !KNOWN_FINDINGS.has(finding.id));
  assert.deepEqual(unexpected, [], "unexpected findings: " + unexpected.map((finding) => finding.id).join(", "));
});

test("contrast math matches WCAG reference values", () => {
  assert.equal(contrastRatio("#000000", "#FFFFFF").toFixed(2), "21.00");
  assert.equal(contrastRatio("#FFFFFF", "#FFFFFF").toFixed(2), "1.00");
});

test("AA contrast is evaluated on the unrounded ratio", async () => {
  const [html, appJs, swJs] = await Promise.all([read("index.html"), read("src/app.mjs"), read("sw.js")]);
  const boundary = html.replace("--warning:#96610e;", "--warning:#9a6410;");
  assert.notEqual(boundary, html, "boundary token must exist in index.html");
  assert.ok(contrastRatio("#9a6410", "#fff2d4") < TEXT_CONTRAST_MIN, "4.4962:1 must not be treated as AA");
  const result = audit({ html: boundary, appJs, swJs });
  const entry = result.contrast.find((item) => item.theme === "light" && item.fg === "warning" && item.bg === "warning-soft");
  assert.equal(entry.ok, false);
  assert.ok(result.findings.some((finding) => finding.id === "contrast-light-warning-on-warning-soft"));
});

test("theme token parsing resolves a later :root override in the light cascade", () => {
  const html = '<style>:root{--bg:#111111;--muted:#222222}:root{--bg:#333333}</style>';
  const { light } = parseThemeTokens(html);
  assert.equal(light.bg, "#333333", "later :root must win");
  assert.equal(light.muted, "#222222", "unchanged token must persist");
});

test("theme token parsing merges dark overrides in document order", () => {
  const html =
    '<style>:root{--bg:#111111;--muted:#222222}' +
    "@media(prefers-color-scheme:dark){:root{--bg:#444444}}" +
    ":root{--muted:#555555}</style>";
  const { light, dark } = parseThemeTokens(html);
  assert.equal(light.bg, "#111111");
  assert.equal(light.muted, "#555555", "later light :root still wins in light mode");
  assert.equal(dark.bg, "#444444", "dark override must win in dark mode");
  assert.equal(dark.muted, "#555555", "a later light :root applies in dark mode too");
});
