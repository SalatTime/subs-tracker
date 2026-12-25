import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
const app=await readFile(new URL("../src/app.mjs",import.meta.url),"utf8");
test("main action and sheet buttons have accessible touch targets",()=>{
 assert.match(html,/add-subscription-button\{[^}]*min-height:56px/);
 assert.match(html,/sheet-close\{[^}]*width:48px;height:48px/);
 assert.match(html,/quiet-action\{min-height:48px/);
});
test("keyboard focus and chart segment keyboard access are enabled",()=>{
 assert.match(html,/button:focus-visible/);assert.match(app,/tabindex="0" role="button"/);
 assert.match(html,/prefers-reduced-motion:reduce/);
});
