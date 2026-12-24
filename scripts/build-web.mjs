import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "www");

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

for (const file of ["index.html", "manifest.webmanifest", "sw.js", "icon.svg", "logo.svg"]) {
  await cp(path.join(root, file), path.join(out, file));
}
await cp(path.join(root, "assets"), path.join(out, "assets"), { recursive: true });
await cp(path.join(root, "src"), path.join(out, "src"), { recursive: true });
// Framework7 UI layer: core CSS (navbar, toolbar/tabbar, buttons, blocks) + the extra
// components Lopyra uses, combined into one LTR and one RTL stylesheet. Copied locally so
// the Capacitor app works offline (no CDN).
const f7 = path.join(root, "node_modules/framework7");
const f7Out = path.join(out, "vendor/framework7");
await mkdir(f7Out, { recursive: true });
const F7_COMPONENTS = ["card"];
for (const [suffix, name] of [["", "framework7.css"], ["-rtl", "framework7-rtl.css"]]) {
  const parts = [await readFile(path.join(f7, "framework7" + suffix + ".css"), "utf8")];
  for (const component of F7_COMPONENTS) {
    parts.push(await readFile(path.join(f7, "components", component, component + suffix + ".css"), "utf8"));
  }
  await writeFile(path.join(f7Out, name), parts.join("\n"));
}
await cp(path.join(f7, "LICENSE"), path.join(f7Out, "LICENSE"));

await build({ entryPoints: [path.join(root, "src/app.mjs")], bundle: true, format: "esm", platform: "browser", target: ["es2020"], outfile: path.join(out, "app.js") });
console.log("Copied and bundled Lopyra PWA files into www/");
