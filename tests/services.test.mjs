import test from "node:test";
import assert from "node:assert/strict";
import { SERVICE_SUGGESTIONS, searchServiceSuggestions, serviceForName, effectiveCategory } from "../src/domain/services.mjs";

test("popular service suggestions include the requested social and video services", () => {
  const names = SERVICE_SUGGESTIONS.map((service) => service.name);
  assert.ok(names.includes("YouTube Premium"));
  assert.ok(names.includes("Facebook"));
  assert.ok(names.includes("Netflix"));
  assert.ok(names.includes("Spotify"));
});

test("every service suggestion has a unique id, name, icon, and color", () => {
  const ids = new Set();
  for (const service of SERVICE_SUGGESTIONS) {
    assert.ok(service.id && service.name && service.icon && service.color);
    assert.ok(!ids.has(service.id), "duplicate service id: " + service.id);
    ids.add(service.id);
  }
});

test("service suggestions can be searched by name and common aliases", () => {
  assert.deepEqual(searchServiceSuggestions("facebook").map((service) => service.id), ["facebook"]);
  assert.deepEqual(searchServiceSuggestions("yt").map((service) => service.id), ["youtube-premium"]);
  assert.deepEqual(searchServiceSuggestions("insta").map((service) => service.id), ["instagram"]);
});

test("empty service search returns the full suggestions list", () => {
  assert.equal(searchServiceSuggestions("").length, SERVICE_SUGGESTIONS.length);
});

test("service names resolve case-insensitively and unknown names stay unknown", () => {
  assert.equal(serviceForName("netflix").id, "netflix");
  assert.equal(serviceForName("NETFLIX").id, "netflix");
  assert.equal(serviceForName("Unlisted service"), null);
});

test("effective category keeps explicit choices and fills in known service defaults", () => {
  assert.equal(effectiveCategory({ name: "Netflix", category: "other" }), "entertainment");
  assert.equal(effectiveCategory({ name: "Netflix" }), "entertainment");
  assert.equal(effectiveCategory({ name: "Netflix", category: "health" }), "health");
  assert.equal(effectiveCategory({ name: "Unlisted", category: "other" }), "other");
});
