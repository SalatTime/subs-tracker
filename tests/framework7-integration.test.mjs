import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "esbuild";

const root = path.resolve(import.meta.dirname, "..");
const read = (file) => readFile(path.join(root, file), "utf8");

const pkg = JSON.parse(await read("package.json"));
const lock = JSON.parse(await read("package-lock.json"));
const html = await read("index.html");
const shell = await read("src/ui/framework7-shell.mjs");
const app = await read("src/app.mjs");
const sw = await read("sw.js");
const buildScript = await read("scripts/build-web.mjs");

test("framework7 is an exact production dependency", () => {
  assert.equal(pkg.dependencies.framework7, "9.4.0");
  assert.equal(lock.packages[""].dependencies.framework7, "9.4.0");
  assert.equal(lock.packages["node_modules/framework7"].version, "9.4.0");
  assert.equal(lock.packages["node_modules/framework7"].license, "MIT");
});

test("the app boots a Material Framework7 shell with routing and link handling disabled", () => {
  assert.match(shell, /from "framework7\/bundle"/);
  assert.match(shell, /import "framework7\/css\/bundle"/);
  assert.match(shell, /theme: "md"/);
  assert.match(shell, /router: false/);
  assert.match(shell, /darkMode: false/);
  assert.match(shell, /externalLinks: EXTERNAL_LINKS/);
  assert.match(shell, /el: root/);
  assert.match(app, /import \{ initFramework7Shell, getFramework7 \} from "\.\/ui\/framework7-shell\.mjs"/);
  assert.equal(app.split("initFramework7Shell();").length - 1, 1);
  assert.match(app, /initFramework7Shell\(\);\s*setActiveView\("overview"\)/);
  assert.match(app, /initFramework7Components\(\);/);
});

test("the existing shell keeps its IDs inside a Framework7 app view page", () => {
  assert.match(html, /<link rel="stylesheet" href="\.\/app\.css">/);
  assert.ok(html.indexOf('href="./app.css"') < html.indexOf("<style>"));
  assert.match(html, /<div id="app">/);
  assert.match(html, /<div class="view view-main">/);
  assert.match(html, /<div class="page">/);
  assert.match(html, /<div class="page-content">/);
  for (const view of ["overview", "subscriptions", "calendar", "insights", "settings"]) {
    assert.match(html, new RegExp('data-view="' + view + '"'));
  }
  assert.match(html, /id="bottomNav" aria-label="Main navigation"/);
  assert.match(html, /id="overviewView"/);
  assert.match(html, /id="settingsView"/);
});

test("the shell keeps the black and solar-yellow identity instead of Framework7 defaults", () => {
  assert.match(html, /#app\.framework7-root\{height:auto/);
  assert.match(html, /#app > \.view > \.page > \.page-content\{height:auto/);
  assert.match(html, /input\[type\],select,textarea\{/);
  assert.match(html, /select\{appearance:auto\}/);
  assert.match(html, /\.button\{width:auto/);
  assert.match(html, /\.welcome-google-button\{width:100%\}/);
  assert.match(html, /--accent:#F5D547/);
  assert.match(html, /--card:#171717/);
  assert.match(html, /--f7-theme-color:#F5D547/);
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)\{\.ripple-wave\{animation:none/);
});

test("Framework7 styles are precached offline and never fetched remotely", () => {
  const core = sw.slice(sw.indexOf("const CORE = ["), sw.indexOf("];", sw.indexOf("const CORE = [")));
  assert.ok(core.includes('"./app.css"'), "app.css must be precached");
  assert.match(sw, /"\/app\.css"/);
  assert.match(buildScript, /await access\(path\.join\(out, "app\.css"\)\)/);
  assert.doesNotMatch(html, /<link\b[^>]*href="https?:/i);
  assert.doesNotMatch(shell, /https?:\/\//);
});

test("esbuild emits the bundled Framework7 CSS locally", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "lopyra-f7-"));
  try {
    await build({
      entryPoints: [path.join(root, "src/app.mjs")],
      bundle: true,
      format: "esm",
      platform: "browser",
      target: ["es2020"],
      outfile: path.join(dir, "app.js"),
      logLevel: "silent"
    });
    const css = await readFile(path.join(dir, "app.css"), "utf8");
    const js = await readFile(path.join(dir, "app.js"), "utf8");
    assert.match(css, /\.framework7-root/);
    assert.match(css, /--f7-theme-color/);
    assert.doesNotMatch(css, /@import\s+(?:url\()?\s*["']?https?:/i);
    assert.doesNotMatch(css, /url\(\s*["']?https?:/i);
    assert.match(js, /Framework7/);
    assert.doesNotMatch(js, /from\s*["']https?:/i);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
