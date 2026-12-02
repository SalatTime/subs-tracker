import test from "node:test";
import assert from "node:assert/strict";
import {
  SUPPORTED_LOCALES,
  MESSAGE_KEYS,
  hasTranslation,
  getDirection,
  getIntlLocale,
  resolveLocale,
  translate
} from "../src/i18n/messages.mjs";

test("supported locales include the seven app languages", () => {
  assert.deepEqual(SUPPORTED_LOCALES, ["en", "ar", "fr", "es", "de", "pt", "tr"]);
});

test("locale tags and regional variants resolve correctly", () => {
  assert.equal(resolveLocale("ar-DZ"), "ar");
  assert.equal(resolveLocale("fr-DZ"), "fr");
  assert.equal(resolveLocale("es-MX"), "es");
  assert.equal(resolveLocale("de-AT"), "de");
  assert.equal(resolveLocale("pt-BR"), "pt");
  assert.equal(resolveLocale("tr-TR"), "tr");
  assert.equal(resolveLocale("en-US"), "en");
});

test("unsupported languages safely fall back to English", () => {
  assert.equal(resolveLocale("it-IT"), "en");
  assert.equal(translate("add", "it"), "＋ Add");
});

test("all interface messages exist in every supported language", () => {
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of MESSAGE_KEYS) {
      assert.equal(hasTranslation(key, locale), true, locale + " is missing " + key);
      assert.ok(translate(key, locale).length > 0, locale + " has an empty " + key);
    }
  }
});

test("direction follows the selected locale", () => {
  assert.equal(getDirection("ar"), "rtl");
  for (const locale of ["en", "fr", "es", "de", "pt", "tr"]) {
    assert.equal(getDirection(locale), "ltr");
  }
});

test("currency and date formatting locales are defined", () => {
  assert.equal(getIntlLocale("ar"), "ar-DZ");
  assert.equal(getIntlLocale("fr"), "fr-DZ");
  assert.equal(getIntlLocale("pt"), "pt-PT");
  assert.equal(getIntlLocale("unknown"), "en-US");
});
