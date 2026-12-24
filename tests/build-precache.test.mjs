import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const www = path.join(root, "www");

test("service worker precache URLs exist in the web build", async () => {
  execFileSync(process.execPath, [path.join(root, "scripts/build-web.mjs")], { cwd: root, stdio: "pipe" });
  const sw = await readFile(path.join(root, "sw.js"), "utf8");
  const urls = new Set([...sw.matchAll(/"((?:\.\/|\/)[^"']*)"/g)].map((match) => match[1]));
  assert.ok(urls.has("./app.css"), "app.css must stay precached");
  for (const url of urls) {
    const relative = url.replace(/^\.?\//, "");
    const file = path.join(www, relative || "index.html");
    await assert.doesNotReject(access(file), "precache target missing from build: " + url);
  }
});
