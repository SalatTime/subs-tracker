import test from "node:test";
import assert from "node:assert/strict";
import {
  SUPPORTED_LOCALES, MESSAGE_KEYS, hasTranslation, resolveLocale, translate, getDirection, getIntlLocale
} from "../src/i18n/messages.mjs";

test("six locales resolve regional variants", () => {
  assert.deepEqual(SUPPORTED_LOCALES, ["en", "ar", "fr", "es", "de", "pt"]);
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

test("Turkish is not a user-facing locale and falls back to English", () => {
  assert.equal(SUPPORTED_LOCALES.includes("tr"), false);
  assert.equal(resolveLocale("tr-TR"), "en");
  assert.equal(translate("tagline", "tr"), translate("tagline", "en"));
});

test("Arabic remains RTL and other languages remain LTR", () => {
  assert.equal(getDirection("ar"), "rtl");
  for (const locale of ["en", "fr", "es", "de", "pt"]) assert.equal(getDirection(locale), "ltr");
});

test("locale-aware currency formatting is defined", () => {
  assert.equal(getIntlLocale("ar"), "ar-DZ");
  assert.equal(getIntlLocale("fr"), "fr-DZ");
  assert.equal(getIntlLocale("de"), "de-DE");
});

test("privacy copy discloses local-only data and Google profile/avatar contact", () => {
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of ["welcomePrivacy", "googleAccountDescription", "backupDescription"]) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
    }
  }
  assert.match(translate("welcomePrivacy", "en"), /Google/);
  assert.match(translate("welcomePrivacy", "en"), /not synced to the cloud/);
  assert.match(translate("googleAccountDescription", "en"), /profile photo/);
  assert.match(translate("googleAccountDescription", "en"), /not uploaded/);
  assert.match(translate("backupDescription", "en"), /manual copy/);
  assert.match(translate("backupDescription", "en"), /does not upload/);
});

test("management link copy is complete and Arabic RTL labels are present", () => {
  const keys = [
    "channelLabel", "channelGooglePlay", "channelApple", "channelProvider", "channelCarrier", "channelUnknown",
    "managementTitle", "managementManage", "managementCancel", "managementOpenHelp",
    "managementChannelGooglePlay", "managementChannelApple", "managementChannelProvider",
    "managementChannelCarrier", "managementChannelUnknown", "managementLoginNote",
    "managementFallbackManual", "managementFallbackHelp", "managementCustomUnverified",
    "managementStale", "managementPlayNote", "managementAppleNote", "managementCarrierNote",
    "customLinkSummary", "manageUrlLabel", "cancelUrlLabel", "invalidLink"
  ];
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of keys) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
    }
  }
  assert.match(translate("managementManage", "ar"), /إدارة/);
  assert.match(translate("managementCancel", "ar"), /إلغاء/);
  assert.match(translate("managementLoginNote", "en"), /does not cancel/);
  assert.match(translate("managementStale", "en"), /\{date\}/);
});

test("delete subscription copy is present in every locale with a name placeholder", () => {
  for (const locale of SUPPORTED_LOCALES) {
    for (const key of ["deleteSubscription", "deleteConfirm", "deleteSuccess", "deleteError"]) {
      assert.equal(hasTranslation(key, locale), true, locale + " missing " + key);
    }
    assert.match(translate("deleteConfirm", locale), /\{name\}/, locale + " deleteConfirm missing {name}");
  }
});
