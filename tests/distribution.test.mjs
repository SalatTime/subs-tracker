import test from "node:test";
import assert from "node:assert/strict";
import { groupMonthlyDistribution } from "../src/domain/distribution.mjs";
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e);
test("monthly, weekly and yearly charges become monthly equivalents",()=>{
 const g=groupMonthlyDistribution([{id:"m",price:12,currency:"USD",cycle:"month"},{id:"w",price:6,currency:"USD",cycle:"week"},{id:"y",price:120,currency:"USD",cycle:"year"}]);
 near(g[0].total,12+6*52/12+120/12);
});
test("currencies stay separate and are never implicitly converted",()=>{
 const g=groupMonthlyDistribution([{id:"u",price:12,currency:"USD",cycle:"month"},{id:"d",price:500,currency:"DZD",cycle:"month"}]);
 assert.equal(g.length,2);assert.equal(g.find(x=>x.currency==="USD").total,12);assert.equal(g.find(x=>x.currency==="DZD").total,500);
});
test("ring shares add to 100 percent within each currency",()=>{
 const g=groupMonthlyDistribution([{id:"a",price:15,currency:"USD",cycle:"month"},{id:"b",price:10,currency:"USD",cycle:"month"}]);
 near(g[0].items.reduce((s,x)=>s+x.share,0),100);
});
test("empty subscriptions return no groups",()=>assert.deepEqual(groupMonthlyDistribution([]),[]));
