import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { SUPPORTED_LOCALES, translate } from "../src/i18n/messages.mjs";

const root = path.resolve(import.meta.dirname, "..");

async function srcFiles(directory = path.join(root, "src")) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await srcFiles(target));
    else if (entry.isFile() && /\.(mjs|js)$/.test(entry.name)) files.push(target);
  }
  return files;
}

async function sourceFiles() {
  return [
    path.join(root, "index.html"),
    path.join(root, "sw.js"),
    path.join(root, "manifest.webmanifest"),
    ...await srcFiles()
  ];
}

test("the remote Google avatar is requested without a referrer", async () => {
  const html = await readFile(path.join(root, "index.html"), "utf8");
  const avatar = html.match(/<img[^>]*id="googleAccountAvatar"[^>]*>/);
  assert.ok(avatar, "googleAccountAvatar element is missing");
  assert.match(avatar[0], /referrerpolicy="no-referrer"/);
});

test("shipped source contains no analytics, trackers, cloud sync or paid SDKs", async () => {
  const forbidden = [
    /firebase/i, /supabase/i, /googletagmanager/i, /google-analytics/i, /gtag\(/i,
    /segment\.io/i, /mixpanel/i, /sentry\.io/i, /amplitude/i, /appsflyer/i,
    /revenuecat/i, /stripe\.com/i, /paddle\.com/i, /cloud\.google\.com/i
  ];
  for (const file of await sourceFiles()) {
    const text = await readFile(file, "utf8");
    for (const pattern of forbidden) {
      assert.doesNotMatch(text, pattern, `${path.relative(root, file)} matched ${pattern}`);
    }
  }
});

test("application source does not open its own network connections", async () => {
  const networkPrimitives = [
    /\bfetch\s*\(/,
    /new\s+XMLHttpRequest\b/,
    /\bsendBeacon\s*\(/,
    /new\s+WebSocket\b/
  ];
  for (const file of await srcFiles()) {
    const text = await readFile(file, "utf8");
    for (const pattern of networkPrimitives) {
      assert.doesNotMatch(text, pattern, `${path.relative(root, file)} opened a network connection`);
    }
  }
});


test("backup export warns in every language about data and settings it does not include", async () => {
  const html = await readFile(path.join(root, "index.html"), "utf8");
  const fallback = html.match(/<p id="backupDescription"[^>]*>([\s\S]*?)<\/p>/)?.[1] || "";
  assert.match(fallback, /subscriptions/i);
  assert.match(fallback, /budget/i);
  assert.match(fallback, /language/i);
  assert.match(fallback, /reminder/i);
  assert.match(fallback, /Android/i);
  assert.match(fallback, /Google/i);
  assert.match(fallback, /not included/i);

  const required = {
    en: [/subscriptions/i, /budget/i, /language/i, /reminder/i, /android/i, /google/i, /does not include/i],
    ar: [/الاشتراكات/, /الميزانية/, /اللغة/, /التذكير/, /android/i, /google/i, /لا يشمل/],
    fr: [/abonnements/i, /budget/i, /langue/i, /rappel/i, /android/i, /google/i, /ne sont pas inclus/i],
    es: [/suscripciones/i, /presupuesto/i, /idioma/i, /recordatorios/i, /android/i, /google/i, /no incluye/i],
    de: [/abos/i, /budget/i, /sprache/i, /erinnerungs/i, /android/i, /google/i, /nicht enthalten/i],
    pt: [/subscrições/i, /orçamento/i, /idioma/i, /lembretes/i, /android/i, /google/i, /não inclui/i]
  };
  assert.deepEqual([...SUPPORTED_LOCALES].sort(), Object.keys(required).sort());
  for (const locale of SUPPORTED_LOCALES) {
    const notice = translate("backupDescription", locale);
    for (const pattern of required[locale]) {
      assert.match(notice, pattern, locale + " backup disclosure is missing " + pattern);
    }
  }
});
