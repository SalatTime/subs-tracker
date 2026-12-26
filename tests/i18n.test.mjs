import test from "node:test";
import assert from "node:assert/strict";
import {
  SUPPORTED_LOCALES, MESSAGE_KEYS, hasTranslation, resolveLocale, translate, getDirection, getIntlLocale
} from "../src/i18n/messages.mjs";

test("seven locales resolve regional variants", () => {
  assert.deepEqual(SUPPORTED_LOCALES, ["en", "ar", "fr", "es", "de", "pt", "tr"]);
  assert.equal(resolveLocale("fr-DZ"), "fr");
  assert.equal(resolveLocale("pt-BR"), "pt");
  assert.equal(resolveLocale("xx-ZZ"), "en");
});

test("every interface string is present in every supported language", () => {
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of MESSAGE_KEYS) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
      assert.ok(translate(key, locale).length > 0);
    }
  }
});

test("Google sign-in diagnostic strings are translated in all seven locales", () => {
  const keys = ["googleErrorDetails", "googleCopyErrorDetails", "googleErrorDetailsCopied"];
  assert.deepEqual(SUPPORTED_LOCALES, ["en", "ar", "fr", "es", "de", "pt", "tr"]);
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of keys) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
      const text = translate(key, locale).trim();
      assert.ok(text.length > 0, locale + " has an empty " + key);
      assert.notEqual(text, key, locale + " returned the raw key for " + key);
    }
  }
});

test("Arabic remains RTL and other languages remain LTR", () => {
  assert.equal(getDirection("ar"), "rtl");
  for (const locale of ["en", "fr", "es", "de", "pt", "tr"]) assert.equal(getDirection(locale), "ltr");
});

test("locale-aware currency formatting is defined", () => {
  assert.equal(getIntlLocale("ar"), "ar-DZ");
  assert.equal(getIntlLocale("fr"), "fr-DZ");
  assert.equal(getIntlLocale("de"), "de-DE");
});
