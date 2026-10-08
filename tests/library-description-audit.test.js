import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { auditDescription, parseCsv } from "../scripts/audit-library-descriptions.mjs";

const baseBook = {
  author: "Example Author",
  title: "Example Book",
  type: "non-fiction",
  description: "An accessible account of how institutions shape public choices and why their incentives matter.",
};

function reasons(description, overrides = {}) {
  return auditDescription({ ...baseBook, ...overrides, description });
}

test("flags title-derived inventions", () => {
  assert.ok(reasons(
    "Angel examines how dating app Angel reshapes human interactions and societal norms through social media.",
    { author: "Jason Calacanis", title: "Angel" },
  ).includes("possible-title-derived-invention"));
});

test("flags fiction and nonfiction vocabulary mismatches", () => {
  assert.ok(reasons(
    "A practical guide that argues for better habits through a series of policy recommendations.",
    { type: "fiction" },
  ).includes("possible-type-mismatch"));
  assert.ok(reasons(
    "A novel following an orphaned detective whose journey uncovers a family secret.",
    { type: "non-fiction" },
  ).includes("possible-type-mismatch"));
});

test("flags repeated words, truncation, boilerplate, foreign language, quotes, and short text", () => {
  assert.ok(reasons("An inquiry into love and and memory across generations.").includes("duplicate-adjacent-word"));
  assert.ok(reasons("An inquiry into political institutions and their...").includes("possible-truncation"));
  assert.ok(reasons("A literary fiction work that explores themes of identity and belonging in modern society.", { type: "fiction" }).includes("generic-boilerplate"));
  assert.ok(reasons("Una historia sobre la vida y la memoria de una familia durante la guerra.", { type: "fiction" }).includes("possibly-not-english"));
  assert.ok(reasons('An account of "progress" and the institutions that define it.').includes("quotation-marks"));
  assert.ok(reasons("A history of science.").includes("implausibly-short"));
});

test("accepts a clean, specific high-level description", () => {
  assert.deepEqual(auditDescription(baseBook), []);
});

test("Angel accurately describes startup investing", async () => {
  const csv = await readFile(new URL("../public/library.csv", import.meta.url), "utf8");
  const angelLine = csv.split(/\r?\n/).find((line) => line.startsWith("Jason Calacanis,Angel,"));

  assert.match(angelLine, /\b(?:angel|startup|invest)/i);
  assert.doesNotMatch(angelLine, /dating|social media/i);
});

test("every reported correction resolves to its replacement in the CSV", async () => {
  const [csv, report] = await Promise.all([
    readFile(new URL("../public/library.csv", import.meta.url), "utf8"),
    readFile(new URL("../docs/library-description-audit.md", import.meta.url), "utf8"),
  ]);
  const entries = [...report.matchAll(/^## (.+) — (.+)\n- Reason: (.+)\n- Disposition: (confirmed correction|conservative rewrite)\n- Replacement: (.+)$/gm)];
  const books = parseCsv(csv);
  const changedCount = Number(report.match(/^- Changed: (\d+)$/m)?.[1]);

  assert.ok(entries.length > 0, "audit report has no correction entries");
  assert.equal(entries.length, changedCount, "audit report correction count does not match its entries");
  assert.match(report, /^- Reviewed: 835$/m);
  assert.match(report, /^- Unresolved: 1$/m);
  for (const [, title, author, , , replacement] of entries) {
    const book = books.find((candidate) => candidate.author === author && candidate.title === title);
    assert.ok(book, `${title} — ${author} does not resolve to a CSV row`);
    assert.equal(book.description, replacement, `${title} — ${author} does not use its reported replacement`);
  }
});
