# Library Interaction and Description Audit Design

## Objective

Improve the Library catalog so descriptions expand consistently by deliberate user action, the scrolling list ends with a soft visual fade, the catalog receives slightly more horizontal space, and questionable book descriptions are corrected through a lightweight but systematic factual review.

## Interaction Design

Each book row will toggle its description only when the user clicks or taps it. Keyboard users will receive the same behavior through Enter and Space. Hovering or merely focusing a row will not expand it. Each row will maintain its own `aria-expanded` state, allowing more than one description to remain open, matching the existing mobile interaction model.

The row remains focusable and will retain a visible focus treatment. Re-rendering after searching, filtering, sorting, or changing pages will reset expanded rows because those operations replace the visible result set.

## Scroll and Fade Treatment

The catalog remains a bounded vertical scroller with its sticky table header and 100 books per page. Its visible bottom border will be removed.

A non-interactive gradient overlay will sit at the bottom of the scroll viewport, fading the lowest rows into the page background. The script will track whether more content exists below the current scroll position and expose that state through a class or data attribute. The fade will appear only while the viewport can scroll farther downward and disappear at the end, ensuring the final rows remain fully legible. The fade must not intercept pointer input and must remain visually subtle.

The existing reduced-motion treatment remains applicable; the fade state itself will not animate in a way that is necessary to understand the interface.

## Layout Width

The Library page will use a modestly wider maximum width than the current layout. The book catalog will receive most of the added width, while the Currently Reading sidebar will retain approximately its present width. The mobile breakpoint will continue to collapse the page to one column.

The change will use the existing responsive sizing system rather than a fixed viewport-specific width.

## Description Audit

All 835 descriptions will pass through a lightweight triage review. The audit will flag likely problems rather than require a source dossier for every record.

Automatic and manual review signals include:

- descriptions that contradict the recorded fiction or nonfiction type;
- invented products, institutions, characters, settings, or historical claims;
- confusion between a book, film, adaptation, author biography, or similarly titled work;
- implausibly generic summaries that could apply to many books;
- duplicated words, broken grammar, truncated sentences, non-English text, quotation marks, promotional language, or catalog boilerplate;
- incorrect dates, quantities, locations, or protagonists when the description makes a concrete claim;
- suspicious summaries inferred primarily from a title rather than the identifiable work.

Questionable entries will receive targeted research using readily available reliable references such as publisher or author pages, established library catalogs, and reputable reference sources. Confirmed problems will be rewritten as one concise English sentence describing the central plot, argument, subject, or scope. Descriptions that appear sound during triage will remain unchanged.

The audit will explicitly correct *Angel* by Jason Calacanis as a guide to angel investing rather than a book about a dating service.

## Audit Output

The public CSV remains the runtime source and retains its existing seven-column schema. A repository audit report will record:

- every title whose description changed;
- the reason it was flagged;
- whether the correction was confirmed or conservatively generalized;
- any unresolved title or edition ambiguity.

Source URLs are working evidence for targeted checks and need not be exposed in the website interface.

## Testing

Automated checks will verify:

- desktop hover handlers no longer expand rows;
- click, tap, Enter, and Space toggle `aria-expanded`;
- multiple rows can remain expanded;
- the scroll viewport exposes and updates a can-scroll-down state;
- the bottom border is absent and the fade overlay is present and pointer-transparent;
- the Library layout is wider while retaining the mobile one-column breakpoint;
- all 835 descriptions retain the one-sentence format and other existing cleanliness constraints;
- known bad descriptions, beginning with *Angel*, are corrected;
- the audit report and CSV changes agree.

The complete existing test suite and production build must pass before deployment.

## Delivery

Implementation will be committed to `main`, pushed to `origin/main`, deployed with the repository's Cloudflare Wrangler workflow, and verified against the public Library URL with a cache-busting request. The unrelated local `.DS_Store` modification will remain uncommitted.
