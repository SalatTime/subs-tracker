import test from "node:test";
import assert from "node:assert/strict";
import { SUPPORTED_LOCALES,hasTranslation,translate } from "../src/i18n/messages.mjs";
test("donut labels and Add action are translated in every locale",()=>{
 for(const locale of SUPPORTED_LOCALES)for(const key of ["chartMonthlyHint","chartSelectHint","chartShareLabel","addLabel"]){assert.equal(hasTranslation(key,locale),true,locale+" "+key);assert.ok(translate(key,locale).length>0);}
});
