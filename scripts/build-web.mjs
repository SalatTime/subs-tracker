import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "www");

// Generate offline PWA icons before recreating the staging directory.
execFileSync(process.execPath, [path.join(root, "scripts/make-icons.mjs")], { cwd: root, stdio: "inherit" });

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const file of ["index.html", "manifest.webmanifest", "sw.js", "icon.svg", "logo.svg", "icon-192.png", "icon-512.png"]) {
  await cp(path.join(root, file), path.join(out, file));
}
await cp(path.join(root, "assets"), path.join(out, "assets"), { recursive: true });
await cp(path.join(root, "src"), path.join(out, "src"), { recursive: true });

// Stamp the exact source commit into the staged app shell for APK/PWA traceability.
let buildCommit = process.env.GITHUB_SHA || "";
if (!/^[0-9a-f]{40}$/i.test(buildCommit)) {
  try {
    buildCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  } catch {
    buildCommit = "development";
  }
}
const stagedIndex = path.join(out, "index.html");
const stagedHtml = await readFile(stagedIndex, "utf8");
const buildIdentityMarker = '<meta name="lopyra-build-commit" content="">';
if (!stagedHtml.includes(buildIdentityMarker)) {
  throw new Error("Missing Lopyra build identity marker in index.html");
}
await writeFile(
  stagedIndex,
  stagedHtml.replace(buildIdentityMarker, \`<meta name="lopyra-build-commit" content="\${buildCommit}">\`),
  "utf8"
);
await build({ entryPoints: [path.join(root, "src/app.mjs")], bundle: true, format: "esm", platform: "browser", target: ["es2020"], outfile: path.join(out, "app.js") });
console.log("Copied and bundled Lopyra PWA files into www/");
