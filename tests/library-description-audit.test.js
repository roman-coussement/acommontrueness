import assert from "node:assert/strict";
import test from "node:test";

import { auditDescription } from "../scripts/audit-library-descriptions.mjs";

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
