import test from "node:test";
import assert from "node:assert/strict";
import { getDirection, resolveLocale, translate } from "../src/i18n/messages.mjs";

test("Arabic language tags resolve to Arabic", () => {
  assert.equal(resolveLocale("ar"), "ar");
  assert.equal(resolveLocale("ar-DZ"), "ar");
  assert.equal(resolveLocale("en-US"), "en");
});

test("unsupported languages safely fall back to English", () => {
  assert.equal(resolveLocale("fr-FR"), "en");
  assert.equal(translate("add", "fr"), "＋ Add");
});

test("translations exist for both supported locales", () => {
  assert.equal(translate("add", "en"), "＋ Add");
  assert.equal(translate("add", "ar"), "＋ إضافة");
  assert.equal(translate("monthly", "ar"), "شهري");
});

test("direction follows the selected locale", () => {
  assert.equal(getDirection("ar"), "rtl");
  assert.equal(getDirection("en"), "ltr");
});


test("service picker labels are translated in English and Arabic", () => {
  for (const key of ["serviceSuggestions", "serviceSearchLabel", "serviceSearchPlaceholder", "serviceCustom"]) {
    assert.notEqual(translate(key, "en"), key);
    assert.notEqual(translate(key, "ar"), key);
  }
});
