import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const app=readFileSync(new URL("../src/app.mjs",import.meta.url),"utf8");
const start=html.indexOf("/* Red Orbit — donut-first compact Home");
const css=html.slice(start,html.indexOf("</style>",start));
test("donut segments animate smoothly from real subscription shares",()=>{
 assert.match(css,/donut-segment\{[^}]*transition:stroke-dasharray/);
 assert.match(app,/stroke-dasharray/);assert.match(css,/@keyframes orbit-glow/);
});
test("ambient glow animation is finite",()=>{assert.match(css,/orbit-glow 3\.8s ease-in-out 2/);assert.doesNotMatch(css,/infinite/);});
test("reduced-motion disables non-essential motion",()=>assert.match(css,/@media\(prefers-reduced-motion:reduce\)[\s\S]*animation:none!important;transition:none!important/));
