import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
test("touch targets for primary action, settings and sheet close meet 48px",()=>{
 assert.match(html,/add-subscription-button\{[^}]*min-height:56px/);
 assert.match(html,/sheet-close\{[^}]*width:48px;height:48px/);
 assert.match(html,/quiet-action\{min-height:48px/);
});
test("subscription focus indication and reduced motion are present",()=>{
 assert.match(html,/subscription-row:focus-visible/);
 assert.match(html,/prefers-reduced-motion:reduce/);
});
