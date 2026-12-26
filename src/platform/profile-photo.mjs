const stateByImage = new WeakMap();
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

// Keeps the initials visible until an image really loads. A same-source request already
// in flight is reused, a successfully shown image is kept, and stale callbacks are ignored.
export function renderProfilePhoto({ image, initials, localPhoto = null, googlePhoto = null }) {
  const sources = profilePhotoSources(localPhoto, googlePhoto);
  if (!image || !initials) return { sources, ready: false };

  initials.hidden = false;
  const sourceKey = JSON.stringify(sources);
  const previous = stateByImage.get(image);

  if (previous?.sourceKey === sourceKey) {
    if (previous.readySrc && image.getAttribute?.("src") === previous.readySrc && !image.hidden) {
      initials.hidden = true;
      return { sources, ready: true };
    }
    if (previous.loadingSrc && image.getAttribute?.("src") === previous.loadingSrc && !image.complete) {
      image.hidden = true;
      return { sources, ready: false, loading: true };
    }
    if (previous.failed) {
      image.hidden = true;
      initials.hidden = false;
      return { sources, ready: false };
    }
  }

  const token = (tokenByImage.get(image) || 0) + 1;
  tokenByImage.set(image, token);

  if (!sources.length) {
    stateByImage.delete(image);
    image.hidden = true;
    image.removeAttribute("src");
    image.onload = null;
    image.onerror = null;
    return { sources, ready: false };
  }

  const state = { sourceKey, readySrc: null, loadingSrc: null, failed: false };
  stateByImage.set(image, state);

  const load = (index) => {
    const src = sources[index];
    state.loadingSrc = src;
    image.hidden = true;
    initials.hidden = false;

    image.onload = () => {
      if (tokenByImage.get(image) !== token || stateByImage.get(image) !== state) return;
      if (image.getAttribute?.("src") !== src) return;
      state.readySrc = src;
      state.loadingSrc = null;
      image.hidden = false;
      initials.hidden = true;
    };
    image.onerror = () => {
      if (tokenByImage.get(image) !== token || stateByImage.get(image) !== state) return;
      if (image.getAttribute?.("src") !== src) return;
      state.loadingSrc = null;
      const next = nextProfilePhotoIndex(sources, index);
      if (next >= 0) {
        load(next);
      } else {
        state.failed = true;
        image.hidden = true;
        initials.hidden = false;
      }
    };

    if (image.getAttribute?.("src") === src) {
      if (image.complete && image.naturalWidth > 0) {
        image.onload();
      } else if (image.complete) {
        // A completed failed request may be retried when the source list changes.
        image.removeAttribute("src");
        image.src = src;
      }
      // If the same request is still in flight, leave it running.
    } else {
      image.src = src;
    }
  };

  load(0);
  return { sources, ready: false, loading: true };
}
