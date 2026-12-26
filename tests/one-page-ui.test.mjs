import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SUPPORTED_LOCALES,hasTranslation,translate,getDirection } from "../src/i18n/messages.mjs";
const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
const app=await readFile(new URL("../src/app.mjs",import.meta.url),"utf8");
const googleAuth=await readFile(new URL("../src/platform/google-auth.mjs",import.meta.url),"utf8");
const androidWorkflow=await readFile(new URL("../.github/workflows/android.yml",import.meta.url),"utf8");
test("Home is donut-first, simple and has no subscription side rail",()=>{
 assert.match(html,/id="subscriptionDonut"/);assert.match(html,/class="[^"]*distribution-card/);
 assert.match(html,/id="add" class="add-subscription-button"/);assert.doesNotMatch(html,/class="subscription-sidebar"/);
 assert.match(html,/<nav class="bottom-nav" id="bottomNav" aria-label="Main navigation">/);
 assert.doesNotMatch(html,/#bottomNav\{display:none!important\}/);
 assert.match(html,/\.orbit-ui \.bottom-nav \.nav-button\.active/);
 assert.ok(html.includes("#list .item{border-color:#E3E3E8;background:#FFFFFF;color:#111114"));
 assert.match(html,/#list \.item\{border-color:#E3E3E8;background:#FFFFFF;color:#111114/);
 assert.match(app,/button\.classList\.toggle\("active",active\)/);
});
test("Red Orbit retains distinct system light and dark themes",()=>{
 assert.ok(html.includes("@media(prefers-color-scheme:light)"));
 assert.ok(html.includes("@media(prefers-color-scheme:dark)"));
 assert.match(html,/--orbit-bg:#F4F4F6/);
 assert.match(html,/--orbit-bg:#09090B/);
 assert.match(html,/\.orbit-ui \.bottom-nav \.nav-button\.active/);
});
test("Android build identity placeholder is embedded in the app shell",()=>{
 assert.match(html,/<meta name="lopyra-build-commit" content="">/);
});
test("Android APK build embeds and verifies the exact source commit",()=>{
 assert.ok(androidWorkflow.includes("LOPYRA_BUILD_COMMIT: ${{ github.sha }}"));
 assert.ok(androidWorkflow.includes("www/index.html"));
 assert.ok(androidWorkflow.includes("assets/public/index.html"));
 assert.ok(androidWorkflow.includes("Verify APK embeds the exact source commit"));
});
test("all supporting features remain reachable from Settings",()=>{
 for(const id of ["toolsDialog","upcomingPanel","calendarView","calendarFiveDays","calendarGrid","insightsPanel","insightsView","budgetAmount","remindersPanel","exportBackup","googleAccountPanel","language","welcomeDialog","editor","form"])assert.match(html,new RegExp('id="'+id+'"'),id);
});
test("ring and list use actual saved subscription records",()=>{
 assert.match(app,/groupMonthlyDistribution\(items\)/);assert.match(app,/data-segment-id=/);
 assert.match(app,/function selectSubscription\(id\)/);assert.match(app,/renderSelectedSubscription\(\)/);
 assert.match(app,/saveSubscriptions\(localStorage, items\.filter/);
});
test("calendar and billing retain existing domain logic",async()=>{assert.match(app,/getEventsForMonth\(items/);const distribution=await readFile(new URL("../src/domain/distribution.mjs",import.meta.url),"utf8");assert.match(distribution,/monthlyEquivalent\(item\.price,item\.cycle\)/);});
test("photo stays local and excluded from backup",()=>{
 assert.match(app,/const PROFILE_PHOTO_KEY = "lopyra\.profile\.photo\.v1"/);assert.match(app,/const side = 256/);
 assert.match(app,/localStorage\.setItem\(PROFILE_PHOTO_KEY, photoData\)/);
 const backup=app.slice(app.indexOf("function downloadBackup()"),app.indexOf('$("exportBackup").addEventListener'));
 assert.match(backup,/subscriptions: items/);assert.doesNotMatch(backup,/PROFILE_PHOTO_KEY|profilePhoto/);
});
test("new copy is translated and Arabic remains RTL",()=>{
 for(const l of SUPPORTED_LOCALES)for(const k of ["chartTitle","chartCurrencyLabel","chartCurrencyHint","chartEmptyTitle","chartEmptyBody","chartSelectHint","chartShareLabel","profilePhotoChange","profileSettingsTitle","toolsOpenHint","subscriptionListHint"]){assert.equal(hasTranslation(k,l),true,l+" "+k);assert.ok(translate(k,l).length);}
 assert.equal(getDirection("ar"),"rtl");
});

test("Red Orbit sheets support pointer drag-to-dismiss",()=>{
 assert.match(html, /class="sheet-grabber"/);
 assert.match(html, /touch-action:none/);
 assert.match(app, /function installSheetDrag\(dialog\)/);
 assert.match(app, /setPointerCapture\(pointerId\)/);
 assert.match(app, /pointercancel/);
 assert.match(app, /dialog\.close\(\)/);
});
test("the exact approved image is used for the PWA and in-app brand marks",()=>{
 assert.match(html, /src="icon-192\.png"/);
 assert.match(html, /src="icon-512\.png"/);
 assert.match(html, /href="icon-192\.png"/);
});
test("Google failures retain a safe native error code for diagnosis",()=>{
 assert.match(app, /statusNode\.dataset\.authError = code/);
 assert.match(app, /message \+ " · " \+ code/);
});

test("tools sheet can be closed through early Android pointer and keyboard handlers",()=>{
 assert.match(html,/id="closeTools"/);
 assert.match(app,/function closeToolsFromInteraction\(event\)/);
 assert.match(app,/document\.addEventListener\("pointerup", closeToolsFromInteraction, true\)/);
 assert.match(app,/document\.addEventListener\("click", closeToolsFromInteraction, true\)/);
 assert.match(app,/if \(!dialog\?\.open\) return/);
 assert.match(app,/dialog\.close\(\)/);
});
test("Google sign-in leaves Android flow selection to capacitor-auth-manager",()=>{
 assert.doesNotMatch(googleAuth,/androidFlow\s*:/);
 assert.doesNotMatch(googleAuth,/ANDROID_SIGN_IN_FLOWS/);
 assert.match(googleAuth,/auth\.signIn\(AuthProvider\.GOOGLE\)/);
 assert.match(app,/googleAuthErrorReport\(error\)/);
 assert.match(app,/copyGoogleDiagnostic\("settings"\)/);
 assert.match(html,/id="googleAccountDiagnostic"/);
 assert.match(html,/id="welcomeDiagnostic"/);
});

test("Red Orbit controls meet Android 48dp targets and visible contrast",()=>{
 const css=html.slice(html.lastIndexOf("/* Red Orbit"),html.lastIndexOf("</style>"));
 assert.match(css,/\.orbit-profile-button\{width:48px;height:48px;flex-basis:48px\}/);
 assert.match(css,/\.currency-switch select,\.settings-language select\{min-height:48px\}/);
 assert.match(css,/\.calendar-nav\{width:48px;height:48px;min-width:48px\}/);
 assert.match(css,/\.orbit-ui \.tools-disclosure \.primary,\.orbit-ui #editor \.primary,\.orbit-ui \.selected-actions button\{color:#0F0F0F\}/);
 assert.match(css,/#6F6D7E/);
});


test("tools sheet has direct close and native cancel dismissal paths", () => {
  assert.match(app, /toolsCloseButton\.addEventListener\("pointerup", dismissTools\)/);
  assert.match(app, /toolsCloseButton\.addEventListener\("click", dismissTools\)/);
  assert.match(app, /addEventListener\("cancel",[\s\S]*?event\.currentTarget\.close\(\)/);
  assert.match(html, /id="closeTools"/);
});
