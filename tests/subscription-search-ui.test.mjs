import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SUPPORTED_LOCALES, hasTranslation, translate } from "../src/i18n/messages.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("the subscriptions screen exposes a searchable, accessible local list control", async () => {
  const html = await read("index.html");
  assert.match(html, /<input id="subscriptionSearch" type="search"/);
  assert.match(html, /id="subscriptionSearch"[^>]*dir="auto"/);
  assert.match(html, /class="subscription-search-wrap"/);
});

test("subscription search and category filtering are combined without changing stored records", async () => {
  const app = await read("src/app.mjs");
  assert.match(app, /\$\("subscriptionSearch"\)\.addEventListener\("input", \(\) => render\(\)\)/);
  assert.match(app, /const normalizedQuery = searchQuery\.toLocaleLowerCase\(getIntlLocale\(locale\)\)/);
  assert.match(app, /const matchesCategory = !categoryFilter \|\| effectiveCategory\(item\) === categoryFilter/);
  assert.match(app, /const matchesSearch = !normalizedQuery/);
  assert.match(app, /return matchesCategory && matchesSearch/);
  assert.match(app, /\$\("clearFilter"\)\.addEventListener/);
});

test("subscription search labels and empty states are translated in all six locales", () => {
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of [
      "subscriptionSearchLabel",
      "subscriptionSearchPlaceholder",
      "subscriptionSearchEmptyTitle",
      "subscriptionSearchEmptyBody"
    ]) {
      assert.equal(hasTranslation(key, locale), true, `${locale} is missing ${key}`);
      assert.notEqual(translate(key, locale), key);
    }
  }
});

test("the subscriptions search remains a purely local feature", async () => {
  const app = await read("src/app.mjs");
  assert.doesNotMatch(app, /subscriptionSearch[^\n]*(?:fetch\(|XMLHttpRequest|navigator\.sendBeacon)/);
  assert.match(app, /item\.name\.toLocaleLowerCase\(getIntlLocale\(locale\)\)\.includes\(normalizedQuery\)/);
});
