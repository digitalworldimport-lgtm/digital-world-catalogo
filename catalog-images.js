// Retry transient product image failures without reloading the catalog.
(() => {
  "use strict";
  const states = new WeakMap();
  const selector = ".zoomPhoto img, .detailZoom img, .detailThumbnails img";
  const delays = [400, 1200];

  document.addEventListener("error", event => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.matches(selector)) return;
    const src = image.getAttribute("src");
    if (!src) return;
    let state = states.get(image);
    if (!state || state.last !== src) {
      state = { original: src, last: src, attempts: 0 };
      states.set(image, state);
    }
    if (state.attempts >= delays.length) {
      image.dataset.imageFailed = "true";
      return;
    }
    const delay = delays[state.attempts++];
    setTimeout(() => {
      if (!image.isConnected || image.getAttribute("src") !== state.last) return;
      let next = state.original;
      try {
        const url = new URL(next, document.baseURI);
        if (url.origin === location.origin) {
          url.searchParams.set("_dw_retry", String(state.attempts));
          next = url.href;
        }
      } catch {}
      state.last = next;
      image.setAttribute("src", next);
    }, delay);
  }, true);

  document.addEventListener("load", event => {
    const image = event.target;
    if (!(image instanceof HTMLImageElement) || !image.matches(selector)) return;
    states.delete(image);
    delete image.dataset.imageFailed;
  }, true);
})();
