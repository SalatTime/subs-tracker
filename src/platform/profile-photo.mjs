const readySrcByImage = new WeakMap();
const tokenByImage = new WeakMap();

export function profilePhotoSources(localPhoto, googlePhoto) {
  const sources = [];
  for (const candidate of [localPhoto, googlePhoto]) {
    if (typeof candidate === "string" && candidate.trim() && !sources.includes(candidate)) {
      sources.push(candidate);
    }
  }
  return sources;
}

export function nextProfilePhotoIndex(sources, index) {
  if (!Array.isArray(sources)) return -1;
  const next = Number(index) + 1;
  return Number.isInteger(next) && next >= 0 && next < sources.length ? next : -1;
}

function setSource(image, src) {
  if (image.getAttribute?.("src") === src) {
    if (image.complete && image.naturalWidth > 0) return true;
    // Restart a URL that previously failed instead of leaving a dead frame.
    image.removeAttribute("src");
  }
  image.src = src;
  return false;
}

// Keeps the initials visible until an image really loads: the control is never blank,
// fails over through the sources in order, and ignores callbacks from older renders.
export function renderProfilePhoto({ image, initials, localPhoto = null, googlePhoto = null }) {
  const sources = profilePhotoSources(localPhoto, googlePhoto);
  if (!image || !initials) return { sources, ready: false };
  const token = (tokenByImage.get(image) || 0) + 1;
  tokenByImage.set(image, token);
  initials.hidden = false;

  if (!sources.length) {
    readySrcByImage.delete(image);
    image.hidden = true;
    image.removeAttribute("src");
    image.onload = null;
    image.onerror = null;
    return { sources, ready: false };
  }

  const readySrc = readySrcByImage.get(image);
  if (readySrc && sources.includes(readySrc) && image.getAttribute?.("src") === readySrc && !image.hidden) {
    initials.hidden = true;
    return { sources, ready: true };
  }

  readySrcByImage.delete(image);
  const load = (index) => {
    const src = sources[index];
    image.hidden = true;
    image.onload = () => {
      if (tokenByImage.get(image) !== token) return;
      if (image.getAttribute?.("src") !== src) return;
      readySrcByImage.set(image, src);
      image.hidden = false;
      initials.hidden = true;
    };
    image.onerror = () => {
      if (tokenByImage.get(image) !== token) return;
      const next = nextProfilePhotoIndex(sources, index);
      if (next >= 0) {
        load(next);
      } else {
        readySrcByImage.delete(image);
        image.hidden = true;
        initials.hidden = false;
      }
    };
    if (setSource(image, src)) image.onload();
  };
  load(0);
  return { sources, ready: false };
}
