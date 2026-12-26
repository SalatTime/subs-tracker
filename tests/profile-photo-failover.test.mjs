import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  nextProfilePhotoIndex,
  profilePhotoSources,
  renderProfilePhoto
} from "../src/platform/profile-photo.mjs";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const app = await readFile(new URL("../src/app.mjs", import.meta.url), "utf8");

function fakeImage() {
  const attributes = new Map();
  return {
    hidden: true,
    onload: null,
    onerror: null,
    complete: false,
    naturalWidth: 0,
    get src() { return attributes.get("src") ?? ""; },
    set src(value) { attributes.set("src", value); },
    getAttribute(name) { return attributes.has(name) ? attributes.get(name) : null; },
    setAttribute(name, value) { attributes.set(name, value); },
    removeAttribute(name) { attributes.delete(name); }
  };
}

const load = (image) => {
  image.complete = true;
  image.naturalWidth = 64;
  image.onload();
};

test("sources keep the local photo first and never repeat a URL", () => {
  assert.deepEqual(profilePhotoSources(null, null), []);
  assert.deepEqual(profilePhotoSources("data:image/jpeg;base64,local", "https://google.example/a.png"), [
    "data:image/jpeg;base64,local",
    "https://google.example/a.png"
  ]);
  assert.deepEqual(profilePhotoSources("https://google.example/a.png", "https://google.example/a.png"), [
    "https://google.example/a.png"
  ]);
  assert.deepEqual(profilePhotoSources("  ", "https://google.example/a.png"), ["https://google.example/a.png"]);
});

test("nextProfilePhotoIndex walks the list and stops at the end", () => {
  const sources = ["a", "b"];
  assert.equal(nextProfilePhotoIndex(sources, 0), 1);
  assert.equal(nextProfilePhotoIndex(sources, 1), -1);
  assert.equal(nextProfilePhotoIndex([], 0), -1);
});

test("photo-only mode hides initials whenever a profile photo source exists", () => {
  const image = fakeImage();
  const initials = { hidden: false };
  renderProfilePhoto({ image, initials, localPhoto: "data:image/jpeg;base64,local", googlePhoto: "https://google.example/a.png" });
  assert.equal(initials.hidden, true);
  assert.equal(image.hidden, false);
  assert.equal(image.src, "data:image/jpeg;base64,local");

  load(image);
  assert.equal(image.hidden, false);
  assert.equal(initials.hidden, true);
});

test("fails over from the local photo to the Google photo without a blank control", () => {
  const image = fakeImage();
  const initials = { hidden: false };
  renderProfilePhoto({ image, initials, localPhoto: "data:image/jpeg;base64,local", googlePhoto: "https://google.example/a.png" });

  image.onerror();
  assert.equal(image.src, "https://google.example/a.png");
  assert.equal(initials.hidden, true);
  assert.equal(image.hidden, false);

  load(image);
  assert.equal(image.hidden, false);
  assert.equal(initials.hidden, true);
});

test("shows initials when every candidate fails", () => {
  const image = fakeImage();
  const initials = { hidden: false };
  renderProfilePhoto({ image, initials, localPhoto: "data:image/jpeg;base64,local", googlePhoto: "https://google.example/a.png" });

  image.onerror();
  image.onerror();
  assert.equal(image.hidden, true);
  assert.equal(initials.hidden, false);
});

test("shows initials when there is no photo at all", () => {
  const image = fakeImage();
  const initials = { hidden: true };
  renderProfilePhoto({ image, initials });
  assert.equal(initials.hidden, false);
  assert.equal(image.hidden, true);
  assert.equal(image.getAttribute("src"), null);
});

test("stale callbacks from an older render cannot change the current state", () => {
  const image = fakeImage();
  const initials = { hidden: false };
  renderProfilePhoto({ image, initials, localPhoto: "data:image/jpeg;base64,local" });
  const staleError = image.onerror;
  const staleLoad = image.onload;

  renderProfilePhoto({ image, initials, googlePhoto: "https://google.example/a.png" });
  staleError();
  staleLoad();
  assert.equal(image.src, "https://google.example/a.png");
  assert.equal(image.hidden, false);
  assert.equal(initials.hidden, true);

  load(image);
  assert.equal(image.hidden, false);
  assert.equal(initials.hidden, true);
});

test("a successfully shown photo is not restarted by a rerender", () => {
  const image = fakeImage();
  const initials = { hidden: false };
  const args = { image, initials, localPhoto: "data:image/jpeg;base64,local", googlePhoto: "https://google.example/a.png" };
  renderProfilePhoto(args);
  load(image);
  const shownHandler = image.onload;

  const result = renderProfilePhoto(args);
  assert.equal(result.ready, true);
  assert.equal(image.onload, shownHandler);
  assert.equal(image.src, "data:image/jpeg;base64,local");
  assert.equal(image.hidden, false);
  assert.equal(initials.hidden, true);
});


test("rerendering during an in-flight photo request does not restart it", () => {
  const image = fakeImage();
  const initials = { hidden: false };
  const args = { image, initials, localPhoto: "data:image/jpeg;base64,local", googlePhoto: "https://google.example/a.png" };
  renderProfilePhoto(args);
  const src = image.src;
  const loadHandler = image.onload;
  const errorHandler = image.onerror;

  const result = renderProfilePhoto(args);
  assert.equal(result.loading, true);
  assert.equal(image.src, src);
  assert.equal(image.onload, loadHandler);
  assert.equal(image.onerror, errorHandler);
  assert.equal(image.hidden, false);
  assert.equal(initials.hidden, true);
});

test("a newly selected local photo takes priority over an already loaded Google photo", () => {
  const image = fakeImage();
  const initials = { hidden: false };
  renderProfilePhoto({ image, initials, googlePhoto: "https://google.example/a.png" });
  load(image);
  assert.equal(image.hidden, false);

  renderProfilePhoto({
    image,
    initials,
    localPhoto: "data:image/jpeg;base64,new-local",
    googlePhoto: "https://google.example/a.png"
  });
  assert.equal(image.src, "data:image/jpeg;base64,new-local");
  assert.equal(image.hidden, false);
  assert.equal(initials.hidden, true);
  load(image);
  assert.equal(image.hidden, false);
  assert.equal(initials.hidden, true);
});

test("profile avatar grid displays only the active layer", () => {
  assert.match(html, /\.profile-photo-button \.profile-initials\[hidden\][\s\S]*?display:none!important/);
  assert.match(html, /\.profile-photo-button img\[hidden\][\s\S]*?display:none!important/);
});

test("header photo is wired through the failover helper and stays private", () => {
  assert.match(app, /renderProfilePhoto\(\{/);
  assert.match(app, /localPhoto,\s*googlePhoto: profile\?\.imageUrl \|\| null/);
  assert.match(html, /id="profilePhotoImage"[^>]*referrerpolicy="no-referrer"/);
  assert.match(app, /avatar\.onerror = \(\) => \{ avatar\.hidden = true; \}/);
});
