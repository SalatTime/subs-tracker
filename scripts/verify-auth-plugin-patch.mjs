#!/usr/bin/env node
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

const projectPackage = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
assert.equal(projectPackage.dependencies?.["capacitor-auth-manager"], "3.2.2",
  "The native patch is pinned to capacitor-auth-manager 3.2.2.");
assert.equal(projectPackage.devDependencies?.["patch-package"], "8.0.1",
  "patch-package must remain pinned to the verified version.");
assert.equal(projectPackage.scripts?.postinstall, "patch-package",
  "npm install must apply the checked-in patch automatically.");

const pluginPackage = JSON.parse(await readFile(
  new URL("../node_modules/capacitor-auth-manager/package.json", import.meta.url), "utf8"
));
assert.equal(pluginPackage.version, "3.2.2", "Installed auth plugin version does not match the patch.");

const java = await readFile(new URL(
  "../node_modules/capacitor-auth-manager/android/src/main/java/com/aoneahsan/capacitor_auth_manager/CapacitorAuthManagerPlugin.java",
  import.meta.url
), "utf8");
for (const marker of [
  'private static final String DIAGNOSTIC_TAG = "LopyraAuthNative";',
  'options.getString("diagnosticCorrelationId")',
  '"native-activity-launch-requested"',
  '"native-result-received"',
  '"native-plugin-call-resolve"',
  '"native-plugin-call-reject"',
  "activity_result_code="
]) {
  assert.ok(java.includes(marker), `Installed native auth patch is missing marker: ${marker}`);
}

const patch = await readFile(new URL("../patches/capacitor-auth-manager+3.2.2.patch", import.meta.url), "utf8");
assert.ok(patch.includes("CapacitorAuthManagerPlugin.java"), "Committed patch file is missing.");
assert.ok(patch.includes('"native-result-received"'), "Committed patch does not contain native result instrumentation.");

// Pin the exact committed patch object. This is Git's SHA-1 over the canonical blob header + bytes.
const patchBytes = Buffer.from(patch, "utf8");
const patchBlobSha = createHash("sha1")
  .update(`blob ${patchBytes.length}\0`)
  .update(patchBytes)
  .digest("hex");
assert.equal(
  patchBlobSha,
  "954e71c93b75178511e50eb4b5874359b452ce3d",
  "The committed capacitor-auth-manager patch differs from the reviewed patch."
);

// Record the actual installed Java source digest in CI logs in addition to the semantic marker checks.
const installedSourceSha256 = createHash("sha256").update(java, "utf8").digest("hex");
assert.equal(
  installedSourceSha256,
  "fdb09306d4e0697faa935ac529d9919d3e9a1dd65b2815f6a1e54e3c05cff4d5",
  "Installed capacitor-auth-manager Java source differs from the verified patched source.",
);
console.log(
  `Verified: capacitor-auth-manager@3.2.2 patch applied; patch_git_blob_sha1=${patchBlobSha}; installed_java_sha256=${installedSourceSha256}`
);
