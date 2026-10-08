import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const FOREIGN_MARKERS = new Set([
  "al", "con", "dans", "de", "del", "des", "die", "du", "eine", "el", "en", "et", "für", "ist", "la", "las", "le", "les", "los", "mit", "para", "por", "que", "sobre", "una", "und", "une", "y",
]);

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function auditDescription(book) {
  const description = String(book.description || "").trim();
  const reasons = [];
  const words = description.match(/[\p{L}\p{N}'’-]+/gu) || [];
  const lowerWords = words.map((word) => word.toLocaleLowerCase("en"));

  if (!description) return ["missing-description"];
  if (words.length < 8 || description.length < 45) reasons.push("implausibly-short");
  if (/[…]|\.{3,}|(?:\b(?:and|or|the|a|an|to|of|in|with|for))\s*[.!?]?$/i.test(description) || !/[.!?]$/.test(description)) {
    reasons.push("possible-truncation");
  }
  if (/\b([\p{L}'’-]+)\s+\1\b/iu.test(description)) reasons.push("duplicate-adjacent-word");
  if (/["“”]/.test(description)) reasons.push("quotation-marks");
  if (/\b(?:literary fiction work|non-fiction work|is another|explores themes of|delves into themes of|offers readers|this book explores|a \d{4} novel explores)\b/i.test(description)) {
    reasons.push("generic-boilerplate");
  }

  const title = String(book.title || "").trim();
  if (title) {
    const escapedTitle = escapeRegExp(title);
    const inventedEntity = new RegExp(`(?:\\b(?:app|platform|company|organization|movement)\\s+(?:called\\s+)?${escapedTitle}\\b|\\b${escapedTitle}\\s+(?:app|platform|company|organization)\\b)`, "i");
    if (inventedEntity.test(description)) reasons.push("possible-title-derived-invention");
  }

  const type = String(book.type || "").toLowerCase();
  if (type === "fiction" && /\b(?:a practical guide|self-help guide|policy recommendations|step-by-step guide|argues for better habits)\b/i.test(description)) {
    reasons.push("possible-type-mismatch");
  }
  if (type === "non-fiction" && /^(?:a|an|the)\s+(?:novel|novella)\b|\b(?:novel following|orphaned detective|protagonist's journey)\b/i.test(description)) {
    reasons.push("possible-type-mismatch");
  }

  const foreignCount = lowerWords.filter((word) => FOREIGN_MARKERS.has(word)).length;
  const englishSignals = lowerWords.filter((word) => ["a", "an", "and", "how", "of", "that", "the", "through", "to", "which", "with"].includes(word)).length;
  if (foreignCount >= 4 && foreignCount > englishSignals) reasons.push("possibly-not-english");

  return [...new Set(reasons)];
}

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"' && quoted && text[index + 1] === '"') {
      field += '"';
      index += 1;
    } else if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else field += character;
  }
  if (quoted) throw new Error("Malformed CSV: unclosed quoted field");
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [headers, ...records] = rows;
  if (!headers) throw new Error("Malformed CSV: missing header row");
  return records.map((values, rowIndex) => {
    if (values.length !== headers.length) throw new Error(`Malformed CSV: row ${rowIndex + 2} has ${values.length} fields; expected ${headers.length}`);
    return Object.fromEntries(headers.map((header, index) => [header, values[index]]));
  });
}

export async function generateAudit({ root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), generatedAt = new Date().toISOString() } = {}) {
  const sourcePath = path.join(root, "public", "library.csv");
  const outputPath = path.join(root, "data", "library-description-audit.json");
  const books = parseCsv(await readFile(sourcePath, "utf8"));
  const missing = books.filter((book) => !String(book.description || "").trim());
  if (missing.length) throw new Error(`Missing descriptions: ${missing.map((book) => `${book.author} — ${book.title}`).join(", ")}`);

  const flagged = books.flatMap((book) => {
    const reasons = auditDescription(book);
    return reasons.length ? [{ author: book.author, title: book.title, description: book.description, reasons }] : [];
  }).sort((left, right) => left.author.localeCompare(right.author) || left.title.localeCompare(right.title));
  const result = { generatedAt, totalBooks: books.length, flagged };
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, `${JSON.stringify(result, null, 2)}\n`);
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  generateAudit()
    .then((result) => console.log(`Audited ${result.totalBooks} books; flagged ${result.flagged.length}.`))
    .catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
