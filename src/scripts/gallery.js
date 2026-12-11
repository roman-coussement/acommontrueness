const ARTWORK_FOLDER = "/artwork/optimized/";
const MANIFEST = "/artwork/gallery-artwork.json";
const IMAGE_EXT = /\.(jpg|jpeg|png|avif|webp|gif)$/i;
let disposeGallery = null;

export function initGallery() {
  const carousel = document.querySelector("#galleryCarousel");
  if (!(carousel instanceof HTMLElement)) return () => {};

  const controller = new AbortController();
  const cleanups = [];
  const frames = new Set();
  let active = true;
  let ready = false;
  let setWidth = 0;
  let scrollTimer = null;
  let pendingWheelDelta = 0;
  let isDown = false;
  let startX = 0;
  let startScroll = 0;
  let lastWheelFrame = 0;
  let middleStart = null;
  let dragTarget = 0;
  let wheelPending = false;
  let dragPending = false;

  function listen(target, event, handler, options) {
    target.addEventListener(event, handler, options);
    cleanups.push(() => target.removeEventListener(event, handler, options));
  }

  function frame(callback) {
    const id = requestAnimationFrame(() => {
      frames.delete(id);
      if (active) callback();
    });
    frames.add(id);
  }

  function normalize() {
    if (setWidth <= 0) return;
    if (carousel.scrollLeft >= setWidth * 2) carousel.scrollLeft -= setWidth;
    else if (carousel.scrollLeft < setWidth) carousel.scrollLeft += setWidth;
  }

  function makeItem(artwork, index) {
    const item = document.createElement("figure");
    item.className = "gallery-item";
    const image = document.createElement("img");
    image.className = "gallery-image";
    image.src = ARTWORK_FOLDER + artwork.file;
    image.alt = `${artwork.title} by ${artwork.artist}`;
    image.decoding = "async";
    image.loading = "eager";
    image.fetchPriority = index < 3 ? "high" : "auto";
    image.draggable = false;
    const caption = document.createElement("figcaption");
    caption.className = "gallery-caption";
    const artist = document.createElement("strong");
    artist.className = "gallery-artist";
    artist.textContent = artwork.artist;
    const details = document.createElement("span");
    details.className = "gallery-details";
    details.textContent = `${artwork.title}, ${artwork.date}`;
    caption.append(artist, details);
    item.append(image, caption);
    return item;
  }

  function settle(items) {
    return Promise.all(items.map((item) => {
      const image = item.querySelector(".gallery-image");
      if (image.complete) return Promise.resolve();
      return new Promise((resolve) => {
        image.addEventListener("load", resolve, { once: true });
        image.addEventListener("error", resolve, { once: true });
      });
    }));
  }

  async function build(artworks) {
    ready = false;
    carousel.replaceChildren();
    const originals = artworks.map(makeItem);
    carousel.append(...originals);
    await settle(originals);
    if (!active) return;

    const good = originals.filter((item) => {
      const image = item.querySelector(".gallery-image");
      if (image.naturalWidth <= 0 || image.offsetWidth <= 0) return false;
      item.style.width = `${image.offsetWidth}px`;
      return true;
    });
    originals.filter((item) => !good.includes(item)).forEach((item) => item.remove());
    if (good.length === 0) return;

    const clone = (item) => {
      const copy = item.cloneNode(true);
      copy.querySelector(".gallery-image").alt = "";
      copy.setAttribute("aria-hidden", "true");
      return copy;
    };
    const cloneA = good.map(clone);
    const cloneB = good.map(clone);
    carousel.append(...cloneA, ...cloneB);
    middleStart = cloneA[0];
    setWidth = middleStart.offsetLeft;
    carousel.scrollLeft = setWidth;
    ready = true;
  }

  fetch(MANIFEST, { signal: controller.signal })
    .then((response) => {
      if (!response.ok) throw new Error(`Gallery manifest returned ${response.status}`);
      return response.json();
    })
    .then((artworks) => Array.isArray(artworks) ? artworks.filter((artwork) => artwork && IMAGE_EXT.test(artwork.file)) : [])
    .then((artworks) => build(artworks))
    .catch((error) => {
      if (error.name !== "AbortError") console.error("Unable to load gallery:", error);
    });

  // Preserve the current artwork when the viewport changes size.
  const observer = new ResizeObserver(() => {
    if (!ready) return;
    const position = carousel.scrollLeft / setWidth;
    for (const item of carousel.children) {
      const image = item.firstElementChild;
      item.style.width = `${image.offsetHeight * image.naturalWidth / image.naturalHeight}px`;
    }
    setWidth = middleStart.offsetLeft;
    carousel.scrollLeft = position * setWidth;
  });
  observer.observe(carousel);

  // Recenter only after native scrolling settles so a swipe can coast across copies.
  const handleScroll = () => {
    clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(normalize, 180);
  };

  function advanceWheel() {
    const now = performance.now();
    const elapsed = Math.max(1, now - lastWheelFrame);
    lastWheelFrame = now;
    const remaining = pendingWheelDelta;
    const step = Math.abs(remaining) < 1 ? remaining : remaining * (1 - Math.exp(-elapsed / 65));
    pendingWheelDelta -= step;
    carousel.scrollLeft += step;
    normalize();
    wheelPending = Math.abs(pendingWheelDelta) >= 0.5;
    if (wheelPending) frame(advanceWheel);
    else pendingWheelDelta = 0;
  }

  const handleWheel = (event) => {
    // Horizontal trackpad gestures retain the browser's own momentum.
    if (!ready || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
      pendingWheelDelta = 0;
      return;
    }
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? carousel.clientWidth : 1;
    const delta = event.deltaY * unit;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      carousel.scrollLeft += delta;
      normalize();
      return;
    }
    if (Math.sign(delta) !== Math.sign(pendingWheelDelta)) pendingWheelDelta = 0;
    pendingWheelDelta += delta;
    if (!wheelPending) {
      wheelPending = true;
      lastWheelFrame = performance.now();
      frame(advanceWheel);
    }
  };
  const scheduleDrag = (target) => {
    dragTarget = target;
    if (dragPending) return;
    dragPending = true;
    frame(() => {
      carousel.scrollLeft = dragTarget;
      normalize();
      dragPending = false;
    });
  };
  const handleMouseDown = (event) => {
    if (!ready || event.button !== 0) return;
    pendingWheelDelta = 0;
    isDown = true;
    startX = event.pageX;
    startScroll = carousel.scrollLeft;
    carousel.classList.add("dragging");
    event.preventDefault();
  };
  const handleMouseMove = (event) => {
    if (isDown) scheduleDrag(startScroll - (event.pageX - startX));
  };
  const handleMouseUp = () => {
    isDown = false;
    carousel.classList.remove("dragging");
  };
  const preventDrag = (event) => event.preventDefault();

  listen(carousel, "pointerdown", () => { pendingWheelDelta = 0; }, { passive: true });
  listen(carousel, "scroll", handleScroll, { passive: true });
  listen(carousel, "wheel", handleWheel, { passive: false });
  listen(carousel, "mousedown", handleMouseDown);
  listen(window, "mousemove", handleMouseMove);
  listen(window, "mouseup", handleMouseUp);
  listen(carousel, "dragstart", preventDrag);

  return () => {
    active = false;
    controller.abort();
    cleanups.forEach((cleanup) => cleanup());
    frames.forEach((id) => cancelAnimationFrame(id));
    observer.disconnect();
    clearTimeout(scrollTimer);
  };
}

function initializeGallery() {
  if (disposeGallery) disposeGallery();
  disposeGallery = initGallery();
}

initializeGallery();
document.addEventListener("astro:page-load", initializeGallery);
document.addEventListener("astro:before-swap", () => {
  if (disposeGallery) disposeGallery();
  disposeGallery = null;
});
