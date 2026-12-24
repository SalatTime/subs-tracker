import { access, cp, mkdir, rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "www");

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const file of ["index.html", "manifest.webmanifest", "sw.js", "icon.svg", "logo.svg", "icon-192.png", "icon-512.png"]) {
  await cp(path.join(root, file), path.join(out, file));
}
await cp(path.join(root, "assets"), path.join(out, "assets"), { recursive: true });
await cp(path.join(root, "src"), path.join(out, "src"), { recursive: true });
await build({ entryPoints: [path.join(root, "src/app.mjs")], bundle: true, format: "esm", platform: "browser", target: ["es2020"], outfile: path.join(out, "app.js") });
await access(path.join(out, "app.css"));
console.log("Copied and bundled Lopyra PWA files into www/");
