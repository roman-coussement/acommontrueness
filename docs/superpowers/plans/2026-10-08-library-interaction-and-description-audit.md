# Library Interaction and Description Audit Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Library descriptions expand on deliberate activation, add a responsive bottom-edge fade and wider catalog, and correct descriptions identified by a lightweight audit of all 835 books.

**Architecture:** Keep the existing Astro page, browser script, global stylesheet, and public CSV as the runtime system. Add small state helpers to the Library script, extend the existing regression suite, and create a standalone audit script plus a checked-in Markdown report so editorial corrections remain reproducible and reviewable.

**Tech Stack:** Astro 7, browser JavaScript, CSS, Node.js test runner, CSV data, targeted web research, Cloudflare Wrangler.

**Spec:** `docs/superpowers/specs/2026-10-08-library-interaction-and-description-audit-design.md`

## Global Constraints

- Preserve 100 books per page and the existing seven-column public CSV schema.
- Descriptions remain exactly one concise English sentence with no quotation marks, markup, promotional copy, or catalog boilerplate.
- Clicking, tapping, Enter, and Space toggle rows independently; hover and focus alone never expand them.
- The fade appears only when more scrollable content remains and never blocks pointer input.
- The Currently Reading sidebar retains approximately its current width, and the mobile layout remains one column.
- Only questionable descriptions receive targeted research and rewrites; sound descriptions remain unchanged.
- Keep the unrelated local `.DS_Store` modification out of every commit.

## Review Focus

- Clicking a sorting header must sort without accidentally toggling a book row; Task 1 tests header and row targets separately.
- Keyboard activation must prevent page scrolling on Space while preserving Tab focus navigation; Task 1 tests both activation keys and absence of focus-driven expansion.
- A catalog shorter than its viewport, an initial viewport, intermediate scrolling, and the exact bottom position must produce correct fade state; Task 2 tests all four conditions.
- Resizing or re-rendering after filtering and pagination must recompute fade state; Task 2 tests the exported/update helper calls at each lifecycle boundary.
- Ambiguous or sparsely documented books must be generalized rather than assigned invented details; Task 4 records unresolved cases and tests audit-report coverage.

---

### Task 1: Click and Keyboard Row Expansion

**Files:**
- Rename: `tests/library-feature.test.mjs` → `tests/library-feature.test.js`
- Modify: `tests/library-feature.test.js`
- Modify: `src/scripts/library.js`

**Interfaces:**
- Consumes: rendered rows with class `.book-row` and `aria-expanded="false"`.
- Produces: `toggleBookRow(row: Element): void`, invoked by delegated click and keyboard handlers.

- [ ] **Step 1: Move the Library regression file into the standard test glob and write failing interaction assertions**

Add tests named `book rows expand only through deliberate activation` and `book row keyboard activation is accessible`. Assert that the script contains delegated `click` handling for `.book-row`, handles `Enter` and `Space`, calls `preventDefault` for activation, and no longer contains `pointerover`, `pointerout`, `focusin`, `focusout`, or touch-only `pointerup` expansion handlers.

- [ ] **Step 2: Run the focused tests and verify the new assertions fail**

Run: `node --test tests/library-feature.test.js`

Expected: FAIL because hover/focus handlers still exist and click activation is absent.

- [ ] **Step 3: Implement deliberate row activation**

In `src/scripts/library.js`, add `toggleBookRow(row)` and route delegated table clicks to either sorting logic or row toggling. Replace the existing pointer and focus expansion listeners with a keydown listener that toggles only when a `.book-row` itself receives Enter or Space. Preserve independent `aria-expanded` state for every row.

- [ ] **Step 4: Run focused and existing interaction tests**

Run: `node --test tests/library-feature.test.js tests/gallery-library.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the interaction change**

```bash
git add src/scripts/library.js tests/library-feature.test.js tests/library-feature.test.mjs
git commit -m "feat: expand library descriptions on activation"
```

### Task 2: Scroll Fade and Wider Catalog

**Files:**
- Modify: `tests/library-feature.test.js`
- Modify: `src/scripts/library.js`
- Modify: `src/styles/global.css`

**Interfaces:**
- Consumes: `.table-wrapper` scroll metrics and the existing `.library-content` grid.
- Produces: `updateScrollFade(): void` and `.can-scroll-down` state on `.table-wrapper`.

- [ ] **Step 1: Write failing visual-state assertions**

Add tests named `catalog fade reflects remaining scrollable content` and `library allocates more width to the catalog`. Assert that the script compares `scrollTop + clientHeight` against `scrollHeight` with a small tolerance, listens for `scroll` and `resize`, and calls the updater after each render. Assert that CSS removes the table wrapper border, defines `.table-wrapper::after` only under `.can-scroll-down`, uses `pointer-events: none`, and increases the Library maximum width without increasing the sidebar beyond 260px.

- [ ] **Step 2: Run focused tests and verify failure**

Run: `node --test tests/library-feature.test.js`

Expected: FAIL because scroll state and the wider layout are absent.

- [ ] **Step 3: Implement `updateScrollFade()`**

In `src/scripts/library.js`, capture `.table-wrapper`; set `.can-scroll-down` when `scrollHeight - scrollTop - clientHeight > 1`; call the function after render through `requestAnimationFrame`; and register cleaned-up `scroll` and `resize` listeners.

- [ ] **Step 4: Implement the fade and width styles**

In `src/styles/global.css`, make the wrapper positioned, remove its visible bottom border, and add a bottom `::after` gradient from transparent to `var(--color-bg-primary)` under `.can-scroll-down`. Increase the Library layout maximum width modestly through its existing container rule while retaining `grid-template-columns: minmax(210px, 260px) minmax(0, 1fr)` and the existing mobile breakpoint.

- [ ] **Step 5: Run focused tests and build**

Run: `node --test tests/library-feature.test.js && npm run build`

Expected: all focused tests PASS and Astro build exits 0.

- [ ] **Step 6: Commit the layout change**

```bash
git add src/scripts/library.js src/styles/global.css tests/library-feature.test.js
git commit -m "feat: refine library scrolling and width"
```

### Task 3: Description Triage Tool

**Files:**
- Create: `scripts/audit-library-descriptions.mjs`
- Create: `tests/library-description-audit.test.js`
- Create: `data/library-description-audit.json`
- Modify: `.gitignore` only if existing ignore rules would exclude the audit artifact.

**Interfaces:**
- Consumes: `public/library.csv` parsed as records with `author`, `title`, `type`, `date`, `tag`, `sub-tag`, and `description`.
- Produces: `auditDescription(book): string[]` and `data/library-description-audit.json` containing `generatedAt`, `totalBooks`, and `flagged` records with `author`, `title`, `description`, and `reasons`.

- [ ] **Step 1: Write failing unit tests for triage signals**

Test fixtures must cover title-derived invention, fiction/nonfiction mismatch terms, duplicate adjacent words, truncation, generic boilerplate, non-English text, quotation marks, implausibly short summaries, and a clean control description. Include Jason Calacanis's current *Angel* description and assert it is flagged.

- [ ] **Step 2: Run audit unit tests and verify failure**

Run: `node --test tests/library-description-audit.test.js`

Expected: FAIL because the audit module does not exist.

- [ ] **Step 3: Implement `auditDescription(book)` and CSV loading**

Use deterministic regex and metadata checks only; do not call external services from the script. The CLI writes stable, alphabetically ordered JSON and exits nonzero only for malformed CSV or missing descriptions, not merely because records are flagged.

- [ ] **Step 4: Generate the initial triage artifact**

Run: `node scripts/audit-library-descriptions.mjs`

Expected: `totalBooks` equals 835 and `flagged` contains *Angel*.

- [ ] **Step 5: Run unit and corpus-structure tests**

Run: `node --test tests/library-description-audit.test.js tests/library-feature.test.js`

Expected: PASS.

- [ ] **Step 6: Commit the triage tool**

```bash
git add scripts/audit-library-descriptions.mjs tests/library-description-audit.test.js data/library-description-audit.json .gitignore
git commit -m "test: add library description triage"
```

### Task 4: Targeted Fact-Check and Corrections

**Files:**
- Modify: `public/library.csv`
- Modify: `data/library-description-audit.json`
- Create: `docs/library-description-audit.md`
- Modify: `tests/library-description-audit.test.js`
- Modify: `tests/library-feature.test.js`

**Interfaces:**
- Consumes: the Task 3 flagged list plus a manual sweep of all 835 title, author, type, and description combinations.
- Produces: corrected CSV descriptions and an audit report with one entry per changed title containing `Title — Author`, reason, disposition (`confirmed correction` or `conservative rewrite`), and the replacement sentence.

- [ ] **Step 1: Perform the complete lightweight review**

Read every CSV record. Add manually suspicious records to the triage artifact with reason `manual review` even when no automatic rule fired. Group flags into obvious correction, targeted lookup, conservative rewrite, and false positive.

- [ ] **Step 2: Research only questionable records**

For each targeted lookup, consult at least one suitable publisher, author, library-catalog, or reputable reference page. Record working source URLs in the private working notes used to draft the report; include a URL in the report only where ambiguity remains useful to future maintainers.

- [ ] **Step 3: Write failing regression assertions for confirmed errors**

Add exact or topic-level assertions for each changed record. At minimum, require *Angel* to mention angel or startup investing and prohibit `dating`, `dating app`, and `social media`. Add a consistency test asserting every changed CSV title appears in `docs/library-description-audit.md` and every report entry resolves to one CSV row.

- [ ] **Step 4: Run regression tests and verify failure**

Run: `node --test tests/library-description-audit.test.js tests/library-feature.test.js`

Expected: FAIL on the known incorrect descriptions and absent report.

- [ ] **Step 5: Rewrite confirmed and conservatively generalized descriptions**

Update only flagged records in `public/library.csv`. Keep one sentence, 12–35 words where practical, and avoid claims not supported by the targeted check. For ambiguous editions, prefer a broad accurate scope statement and record the ambiguity in the report.

- [ ] **Step 6: Complete the audit report and regenerate triage output**

Run: `node scripts/audit-library-descriptions.mjs`

Update `docs/library-description-audit.md` with counts for reviewed, initially flagged, researched, changed, false positive, and unresolved records. List unresolved exceptions explicitly.

- [ ] **Step 7: Run all description checks**

Run: `node --test tests/library-description-audit.test.js tests/library-feature.test.js`

Expected: PASS with 835 valid descriptions, report/CSV agreement, and no known-error regression.

- [ ] **Step 8: Commit the editorial corrections**

```bash
git add public/library.csv data/library-description-audit.json docs/library-description-audit.md tests/library-description-audit.test.js tests/library-feature.test.js
git commit -m "fix: correct questionable library descriptions"
```

### Task 5: Full Verification, Review, Push, and Deployment

**Files:**
- Verify only unless review finds defects.

**Interfaces:**
- Consumes: completed Tasks 1–4.
- Produces: verified `main`, synchronized `origin/main`, Cloudflare deployment version, and public-site evidence.

- [ ] **Step 1: Run the complete automated verification**

Run: `npm test && node --test tests/library-feature.test.js tests/library-description-audit.test.js && npm run build`

Expected: zero failures and Astro build exit 0.

- [ ] **Step 2: Inspect the complete branch diff**

Run: `git diff origin/main...HEAD --check && git diff --stat origin/main...HEAD && git status --short`

Expected: no whitespace errors; only planned files and the pre-existing unstaged `.DS_Store` appear.

- [ ] **Step 3: Review the built Library in a local browser**

Verify mouse click, keyboard activation, multiple expanded rows, filters, numerical year sorting, fade appearance/removal, wider desktop layout, mobile stacking, and representative corrected descriptions.

- [ ] **Step 4: Push `main`**

Run: `git push origin main`

Expected: remote advances to local `HEAD` without force push.

- [ ] **Step 5: Deploy through Cloudflare**

Run: `npm run deploy`

Expected: Wrangler reports a new version ID and both custom-domain routes.

- [ ] **Step 6: Verify production with cache busting**

Request `https://acommontrueness.com/library/?verify=<version-id>` and `/library.csv?verify=<version-id>`. Confirm HTTP 200, the click-only script asset, the Currently Reading block, the seven-column CSV header, corrected *Angel* copy, and the deployed stylesheet containing the fade and wider layout.
