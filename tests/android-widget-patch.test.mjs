import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const patcher = fileURLToPath(new URL("../scripts/patch-android-widget.py", import.meta.url));

test("Android widget patcher installs the native receiver and Capacitor bridge idempotently", () => {
  const root = mkdtempSync(join(tmpdir(), "lopyra-widget-"));
  try {
    const android = join(root, "android");
    const javaDir = join(android, "app/src/main/java/com/example/lopyra");
    const manifestDir = join(android, "app/src/main");
    mkdirSync(javaDir, { recursive: true });
    writeFileSync(join(javaDir, "MainActivity.java"), `package com.example.lopyra;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {}
`);
    writeFileSync(join(manifestDir, "AndroidManifest.xml"), `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:label="Lopyra">
  </application>
</manifest>
`);

    for (let run = 0; run < 2; run += 1) {
      const result = spawnSync("python3", [patcher, android], { encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr || result.stdout);
    }

    const activity = readFileSync(join(javaDir, "MainActivity.java"), "utf8");
    const manifest = readFileSync(join(manifestDir, "AndroidManifest.xml"), "utf8");
    const provider = readFileSync(join(javaDir, "LopyraWidgetProvider.java"), "utf8");
    const plugin = readFileSync(join(javaDir, "LopyraWidgetPlugin.java"), "utf8");
    const widgetInfo = readFileSync(join(android, "app/src/main/res/xml/lopyra_widget_info.xml"), "utf8");
    const widgetLayout = readFileSync(join(android, "app/src/main/res/layout/lopyra_widget.xml"), "utf8");

    assert.match(activity, /registerPlugin\(LopyraWidgetPlugin\.class\)/);
    assert.match(plugin, /@CapacitorPlugin\(name = "LopyraWidget"\)/);
    assert.match(provider, /R\.layout\.lopyra_widget/);
    assert.match(widgetInfo, /android:widgetCategory="home_screen"/);
    assert.match(widgetLayout, /@\+id\/widget_monthly_value/);
    const remoteViewTags = [...widgetLayout.matchAll(/<([A-Za-z][A-Za-z0-9.]*)\b/g)].map((match) => match[1]);
    assert.ok(remoteViewTags.every((tag) => ["LinearLayout", "TextView"].includes(tag)),
      `Unsupported RemoteViews element found: ${remoteViewTags.join(", ")}`);
    assert.doesNotMatch(widgetLayout, /<View(?:\s|>)/);
    assert.match(widgetInfo, /android:minWidth="180dp"/);
    assert.match(widgetInfo, /android:minHeight="110dp"/);
    assert.equal((manifest.match(/LopyraWidgetProvider/g) || []).length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
