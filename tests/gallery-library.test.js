"use strict";

const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("gallery route and script support smooth repeat navigation", () => {
  const page = read("src/pages/gallery/index.astro");
  const script = read("src/scripts/gallery.js");

  assert.match(page, /id="galleryCarousel"/);
  assert.match(script, /requestAnimationFrame/);
  assert.match(script, /astro:page-load/);
  assert.match(script, /astro:before-swap/);
  assert.match(script, /removeEventListener/);
  assert.match(script, /aria-hidden/);
  assert.match(script, /decoding\s*=\s*["']async["']/);
  assert.match(script, /loading\s*=\s*["']eager["']/);
  assert.match(script, /createElement\(["']figure["']\)/);
  assert.match(script, /createElement\(["']figcaption["']\)/);
  assert.match(script, /gallery-artist/);
  assert.match(script, /gallery-details/);
});

test("library route and script cleanly reload abortable data", () => {
  const page = read("src/pages/library/index.astro");
  const script = read("src/scripts/library.js");

  assert.match(page, /id="libraryTable"/);
  assert.match(page, /id="searchInput"/);
  assert.match(script, /astro:page-load/);
  assert.match(script, /astro:before-swap/);
  assert.match(script, /AbortController/);
  assert.match(script, /Unable to load library/);
  assert.match(script, /removeEventListener/);
});

test("library filters use accessible site-styled dropdowns instead of native selects", () => {
  const page = read("src/pages/library/index.astro");
  const script = read("src/scripts/library.js");
  const styles = read("src/styles/global.css");

  assert.doesNotMatch(page, /<select\b/);
  for (const id of ["categoryFilter", "tagFilter", "subtagFilter"]) {
    assert.match(page, new RegExp(`id="${id}"[\\s\\S]*role="combobox"`));
  }
  assert.match(page, /class="filter-menu"/);
  assert.match(script, /aria-expanded/);
  assert.match(script, /role\s*=\s*["']option["']/);
  assert.match(script, /ArrowDown/);
  assert.match(script, /ArrowUp/);
  assert.match(script, /Escape/);
  assert.match(script, /click[\s\S]*closest\(["']\.filter-dropdown["']\)/);
  assert.match(styles, /\.filter-trigger/);
  assert.match(styles, /\.filter-menu/);
  assert.match(styles, /\.filter-option/);
  assert.match(styles, /appearance:\s*none/);
});

test("library table displays a sortable publication year column", () => {
  const page = read("src/pages/library/index.astro");
  const script = read("src/scripts/library.js");

  assert.match(page, /data-column="date">Year<\/th>/);
  assert.match(script, /escapeHtml\(book\.date\)/);
  assert.match(script, /colspan="3"/);
});

test("library publication years sort numerically instead of lexicographically", () => {
  const script = read("src/scripts/library.js");

  assert.match(script, /column === "date"/);
  assert.match(script, /Number\(left\[column\]\) - Number\(right\[column\]\)/);
});

test("gallery manifest contains only bounded optimized images", () => {
  const artworks = JSON.parse(read("public/artwork/gallery-artwork.json"));
  const folder = path.join(root, "public/artwork/optimized");
  const folderFiles = fs.readdirSync(folder).filter((file) => /\.(jpe?g|png|avif|webp|gif)$/i.test(file)).sort();
  const manifestFiles = artworks.map((artwork) => artwork.file).sort();
  assert.ok(artworks.length >= 20);
  assert.deepEqual(manifestFiles, folderFiles);

  artworks.forEach((artwork) => {
    assert.deepEqual(Object.keys(artwork).sort(), ["artist", "date", "file", "title"]);
    for (const field of ["file", "artist", "title", "date"]) assert.ok(artwork[field], `${artwork.file || "entry"} is missing ${field}`);
    const asset = path.join(folder, artwork.file);
    assert.ok(fs.existsSync(asset), artwork.file);
    assert.ok(fs.statSync(asset).size < 1_500_000, `${artwork.file} exceeds the size ceiling`);
  });
});

test("gallery captions travel with each artwork in the seamless carousel", () => {
  const script = read("src/scripts/gallery.js");
  const styles = read("src/styles/global.css");

  assert.match(script, /item\.append\(image, caption\)/);
  assert.match(script, /item\.cloneNode\(true\)/);
  assert.match(styles, /\.gallery-item/);
  assert.match(styles, /\.gallery-caption/);
});

test("gallery excludes the Iceland photograph and all Picasso works", () => {
  const artworks = JSON.parse(read("public/artwork/gallery-artwork.json"));

  assert.equal(artworks.length, 22);
  assert.ok(artworks.every((artwork) => artwork.file !== "iceland_photo.jpg"));
  assert.ok(artworks.every((artwork) => artwork.artist !== "Pablo Picasso"));
});
