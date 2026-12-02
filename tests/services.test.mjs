import test from "node:test";
import assert from "node:assert/strict";
import { SERVICE_SUGGESTIONS, searchServiceSuggestions } from "../src/domain/services.mjs";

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
