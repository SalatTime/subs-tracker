import test from "node:test";
import assert from "node:assert/strict";
import { SUPPORTED_LOCALES, hasTranslation, translate } from "../src/i18n/messages.mjs";
test("Red Orbit labels are translated in every supported locale",()=>{
 const keys=["chartTitle","chartCurrencyLabel","chartCurrencyHint","chartEmptyTitle","chartEmptyBody","chartSelectHint","chartShareLabel","addLabel","profilePhotoChange","profileSettingsTitle","toolsOpenHint","subscriptionListHint"];
 for(const locale of SUPPORTED_LOCALES)for(const key of keys){assert.equal(hasTranslation(key,locale),true,locale+" "+key);assert.ok(translate(key,locale).length>0);}
});
