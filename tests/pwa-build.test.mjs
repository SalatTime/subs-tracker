import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const build=await readFile(new URL("../scripts/build-web.mjs",import.meta.url),"utf8");
const serviceWorker=await readFile(new URL("../sw.js",import.meta.url),"utf8");
const android=await readFile(new URL("../.github/workflows/android.yml",import.meta.url),"utf8");
const core=await readFile(new URL("../.github/workflows/core-tests.yml",import.meta.url),"utf8");

test("complete PWA build creates icons before www is cleaned and staged",()=>{
 const generate=build.indexOf("scripts/make-icons.mjs");
 const clean=build.indexOf("await rm(out");
 const stage=build.indexOf('["index.html"');
 assert.ok(generate>=0 && clean>generate && stage>clean);
 assert.match(build,/icon-192\.png/);
 assert.match(build,/icon-512\.png/);
});
test("service worker core assets are produced by the same PWA build",()=>{
 assert.match(serviceWorker,/\.\/icon-192\.png/);
 assert.match(serviceWorker,/\.\/icon-512\.png/);
 assert.match(build,/execFileSync/);
});
test("Android and Core CI each run the same complete PWA build",()=>{
 assert.match(android,/Build complete offline PWA assets[\s\S]*?npm run build:web/);
 assert.doesNotMatch(android,/name: Generate PNG icon and splash sources/);
 assert.match(core,/Build complete offline PWA assets[\s\S]*?npm run build:web/);
});

test("staged PWA and Android shell embeds the exact source commit", () => {
  assert.match(build, /process\\.env\\.GITHUB_SHA/);
  assert.match(build, /rev-parse/);
  assert.match(build, /lopyra-build-commit/);
  assert.match(build, /Missing Lopyra build identity marker/);
});
