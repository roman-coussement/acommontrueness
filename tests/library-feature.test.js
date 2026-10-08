import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const projectRoot = new URL("../", import.meta.url);

async function read(relativePath) {
  return readFile(new URL(relativePath, projectRoot), "utf8");
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"' && quoted && text[index + 1] === '"') {
      field += '"';
      index += 1;
    } else if (character === '"') {
      quoted = !quoted;
    } else if (character === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }

  const [headers, ...records] = rows;
  return records.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""])));
}

test("the library data provides one clean generated sentence for all 835 books", async () => {
  const books = parseCsv(await read("public/library.csv"));

  assert.equal(books.length, 835);
  for (const book of books) {
    const label = `${book.title} — ${book.author}`;
    const description = book.description.trim();
    assert.ok(description, `${label} has no description`);
    assert.ok(description.length <= 320, `${label} has an overlong description`);
    assert.match(description, /^[^.!?]+\.$/, `${label} is not exactly one sentence`);
    assert.doesNotMatch(description, /["“”]/, `${label} contains quotation marks`);
    assert.doesNotMatch(description, /(?:\*\*|^>|\[[^\]]+\]|#{1,6}\s)/, `${label} contains markup`);
    assert.doesNotMatch(description, /\b(?:a book by|a work by|educative|pages?|as described on|description from)\b/i, `${label} contains catalog or source boilerplate`);
    assert.ok(!description.toLowerCase().startsWith(`${book.title.toLowerCase()}:`), `${label} repeats its title`);
    assert.doesNotMatch(description, /\b(?:literary fiction work|non-fiction work|is another)\b/i, `${label} contains generic model boilerplate`);
  }
});

test("the Library page exposes the approved currently-reading list", async () => {
  const page = await read("src/pages/library/index.astro");
  const expected = [
    "Book of Genesis (ESV)",
    "Christianity: The First Three Thousand Years",
    "Infinite Jest",
    "Atlas Shrugged",
    "Who We Are and How We Got Here",
    "Regenesis",
    "Seeing Like a State",
    "Inventing the Individual",
    "The Beginning of Infinity",
    "The Soul of a New Machine",
    "Status &amp; Culture",
    "Kubrick: An Odyssey",
  ];

  assert.match(page, /<aside[^>]+class="currently-reading"/);
  for (const title of expected) assert.ok(page.includes(title), `missing ${title}`);
});

test("the Currently reading heading uses the website orange accent", async () => {
  const styles = await read("src/styles/global.css");

  assert.match(
    styles,
    /\.currently-reading h2\s*\{[^}]*color:\s*var\(--color-text-link\)/s,
  );
});

test("the catalog is a bounded scroller with expandable, accessible book rows", async () => {
  const page = await read("src/pages/library/index.astro");
  const script = await read("src/scripts/library.js");
  const styles = await read("src/styles/global.css");

  assert.match(page, /class="library-main"/);
  assert.match(script, /ITEMS_PER_PAGE\s*=\s*100/);
  assert.match(script, /aria-expanded/);
  assert.match(script, /book-description/);
  assert.match(script, /listen\(table,\s*"click"/);
  assert.match(script, /keydown/);
  assert.match(styles, /\.table-wrapper[\s\S]*overflow-y:\s*auto/);
  assert.match(styles, /\.library-table thead[\s\S]*position:\s*sticky/);
  assert.match(styles, /\.book-description[\s\S]*grid-template-rows/);
  assert.match(styles, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test("expandable rows preserve the sortable publication-year column", async () => {
  const page = await read("src/pages/library/index.astro");
  const script = await read("src/scripts/library.js");

  assert.match(page, /data-column="date">Year/);
  assert.match(script, /column\s*===\s*"date"/);
  assert.match(script, /book\.date/);
  assert.match(script, /colspan="3"/);
});

test("book rows expand only through deliberate activation", async () => {
  const script = await read("src/scripts/library.js");
  const styles = await read("src/styles/global.css");

  assert.match(script, /listen\(table,\s*"click"[\s\S]*closest\("\.book-row"\)[\s\S]*toggleBookRow\(row\)/);
  assert.doesNotMatch(script, /"pointerover"|"pointerout"|"focusin"|"focusout"|"pointerup"/);
  assert.doesNotMatch(styles, /\.book-row:(?:hover|focus)\s+\.book-description/);
});

test("book row keyboard activation is accessible", async () => {
  const script = await read("src/scripts/library.js");

  assert.match(script, /event\.key\s*!==\s*"Enter"\s*&&\s*event\.key\s*!==\s*" "/);
  assert.match(script, /event\.preventDefault\(\)[\s\S]*toggleBookRow\(row\)/);
});

test("catalog fade reflects remaining scrollable content", async () => {
  const script = await read("src/scripts/library.js");
  const styles = await read("src/styles/global.css");

  assert.match(script, /scrollHeight\s*-\s*[^;\n]*scrollTop\s*-\s*[^;\n]*clientHeight\s*>\s*1/);
  assert.match(script, /listen\([^,]+,\s*"scroll",\s*updateScrollFade\)/);
  assert.match(script, /listen\(window,\s*"resize",\s*updateScrollFade\)/);
  assert.match(script, /requestAnimationFrame\(updateScrollFade\)/);
  assert.match(styles, /\.table-wrapper\.can-scroll-down::after\s*\{/);
  assert.match(styles, /\.table-wrapper\.can-scroll-down::after[\s\S]*pointer-events:\s*none/);
  const wrapperRule = styles.match(/\.table-wrapper\s*\{([^}]*)\}/)?.[1] || "";
  assert.doesNotMatch(wrapperRule, /border-bottom/);
});

test("library allocates more width to the catalog", async () => {
  const styles = await read("src/styles/global.css");

  assert.match(styles, /\.library-layout\s*\{[^}]*max-width:\s*(?:9[6-9]\d|1\d{3})px/s);
  assert.match(styles, /grid-template-columns:\s*minmax\(210px,\s*260px\)\s+minmax\(0,\s*1fr\)/);
});
