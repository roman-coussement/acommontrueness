"use strict";

const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("shared site chrome uses standard English capitalization", () => {
  const title = read("src/components/SiteTitle.astro");
  const bio = read("src/components/Bio.astro");
  const nav = read("src/components/SiteNav.astro");
  const shell = read("src/components/SiteShell.astro");
  const portrait = read("src/components/Portrait.astro");
  const titleScript = read("src/scripts/site-title.js");

  assert.match(title, />Roman Coussement</);
  assert.match(title, />A Common Trueness</);
  assert.match(bio, />Bio</);
  assert.match(bio, /Hello! I'm/);
  assert.match(bio, />Roman<\/a>\. I work/);
  assert.match(bio, />AI research organization<\/a>\. I'm interested/);
  assert.match(bio, /\. I also enjoy/);
  assert.match(bio, />You can contact me at/);
  for (const label of ["Writing", "Projects", "Library", "Gallery"]) {
    assert.match(nav, new RegExp(`label: "${label}"`));
  }
  assert.match(shell, /Special projects at/);
  assert.match(shell, />F&amp;F</);
  assert.match(portrait, /alt="Roman Coussement"/);
  assert.match(titleScript, /"A Common Trueness"\s*:\s*"Roman Coussement"/);
});

test("Astro pages use correctly capitalized titles and introductions", () => {
  const expectations = {
    "src/pages/index.astro": ["Writing - Roman Coussement"],
    "src/pages/projects/index.astro": ["Projects - Roman Coussement"],
    "src/pages/library/index.astro": [
      "Library - Roman Coussement",
      "Welcome to my library! This is my attempt to catalog all the books I own.",
    ],
    "src/pages/gallery/index.astro": [
      "Gallery - Roman Coussement",
      "Welcome to the gallery, a collection of some of my favorite artworks.",
    ],
    "src/layouts/ArticleLayout.astro": ["${title} - Roman Coussement"],
  };

  for (const [file, phrases] of Object.entries(expectations)) {
    const source = read(file);
    phrases.forEach((phrase) => assert.ok(source.includes(phrase), `${file}: ${phrase}`));
  }
});

test("retained static pages use correctly capitalized visible copy", () => {
  const expectations = {
    "public/bookmarks/index.html": [
      "Bookmarks - Roman Coussement",
      ">Roman Coussement</h1>",
      ">Bio</h2>",
      "Hello! I'm",
      ">You can contact me at",
      ">Writing</a>",
      ">Projects</a>",
      ">Library</a>",
      ">Gallery</a>",
      ">F&amp;F</a>",
    ],
    "public/ff-gate.html": [
      "<title>Roman Coussement</title>",
      "Enter the date to continue.",
      ">Enter</button>",
      "That's not it. Try again.",
    ],
    "public/friends-family.html": [
      "Friends &amp; Family - Roman Coussement",
      ">Friends &amp; Family</h2>",
      ">Gift list</a>",
      ">Favorite clothing brands</a>",
    ],
    "public/pastpresent/index.html": ["Past Present - Roman Coussement"],
    "public/test-baffle.html": [
      ">Roman Coussement</h1>",
      "return 'A Common Trueness'",
    ],
  };

  for (const [file, phrases] of Object.entries(expectations)) {
    const source = read(file);
    phrases.forEach((phrase) => assert.ok(source.includes(phrase), `${file}: ${phrase}`));
  }
});
