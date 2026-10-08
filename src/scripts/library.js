const CSV_FILE = "/library.csv";
const ITEMS_PER_PAGE = 100;
let disposeLibrary = null;

function parseCSVLine(line) {
  const values = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') quoted = !quoted;
    else if (character === "," && !quoted) {
      values.push(current);
      current = "";
    } else current += character;
  }
  values.push(current);
  return values.map((value) => value.replace(/^"|"$/g, "").trim());
}

function parseCSV(text) {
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
      row.push(field.trim());
      field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else field += character;
  }
  if (field || row.length) {
    row.push(field.trim());
    rows.push(row);
  }
  if (rows.length < 2) return [];
  const [headerRow, ...records] = rows;
  const headers = headerRow.map((header) => header.toLowerCase());
  return records.map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index] || ""])));
}

export function initLibrary() {
  const table = document.querySelector("#libraryTable");
  const container = document.querySelector(".library-container");
  if (!(table instanceof HTMLTableElement) || !(container instanceof HTMLElement)) return () => {};

  const tbody = table.tBodies[0];
  const search = document.querySelector("#searchInput");
  const category = document.querySelector("#categoryFilter");
  const tag = document.querySelector("#tagFilter");
  const subtag = document.querySelector("#subtagFilter");
  const pagination = document.querySelector("#pagination");
  const controller = new AbortController();
  const cleanups = [];
  let searchTimer = null;
  let allBooks = [];
  let filteredBooks = [];
  let currentPage = 1;
  let currentSort = { column: "author", direction: "asc" };
  const filters = { search: "", type: "", tag: "", subtag: "" };

  function listen(target, event, handler) {
    if (!target) return;
    target.addEventListener(event, handler);
    cleanups.push(() => target.removeEventListener(event, handler));
  }

  function escapeHtml(value) {
    const node = document.createElement("div");
    node.textContent = value || "";
    return node.innerHTML;
  }

  function matches(book, except = "") {
    if (except !== "search" && filters.search) {
      const haystack = [book.author, book.title, book.type, book.tag, book["sub-tag"]].join(" ").toLowerCase();
      if (!haystack.includes(filters.search.toLowerCase())) return false;
    }
    if (except !== "type" && filters.type && book.type !== filters.type) return false;
    if (except !== "tag" && filters.tag && book.tag !== filters.tag) return false;
    if (except !== "subtag" && filters.subtag && book["sub-tag"] !== filters.subtag) return false;
    return true;
  }

  function filterValue(trigger) {
    return trigger instanceof HTMLButtonElement ? trigger.dataset.value || "" : "";
  }

  function updateDropdown(trigger, field, except, label) {
    if (!(trigger instanceof HTMLButtonElement)) return;
    const menu = document.querySelector(`#${trigger.getAttribute("aria-controls")}`);
    const triggerLabel = trigger.querySelector(".filter-trigger-label");
    if (!(menu instanceof HTMLElement) || !(triggerLabel instanceof HTMLElement)) return;
    const current = filterValue(trigger);
    const values = [...new Set(allBooks.filter((book) => matches(book, except)).map((book) => book[field]).filter(Boolean))].sort();
    const choices = [{ value: "", label: `All ${label.toLowerCase()}s` }, ...values.map((value) => ({ value, label: value }))];
    const options = choices.map((choice) => {
      const option = document.createElement("button");
      option.type = "button";
      option.role = "option";
      option.className = "filter-option";
      option.dataset.value = choice.value;
      option.textContent = choice.label;
      option.setAttribute("aria-selected", String(choice.value === current));
      return option;
    });
    menu.replaceChildren(...options);
    triggerLabel.textContent = current || label;
    trigger.classList.toggle("placeholder-selected", !current);
  }

  function closeDropdown(trigger, returnFocus = false) {
    if (!(trigger instanceof HTMLButtonElement)) return;
    const menu = document.querySelector(`#${trigger.getAttribute("aria-controls")}`);
    trigger.setAttribute("aria-expanded", "false");
    trigger.closest(".filter-dropdown")?.classList.remove("is-open");
    if (menu instanceof HTMLElement) menu.hidden = true;
    if (returnFocus) trigger.focus();
  }

  function closeAllDropdowns(except = null) {
    for (const trigger of [category, tag, subtag]) {
      if (trigger !== except) closeDropdown(trigger);
    }
  }

  function openDropdown(trigger, focusLast = false) {
    if (!(trigger instanceof HTMLButtonElement)) return;
    const menu = document.querySelector(`#${trigger.getAttribute("aria-controls")}`);
    if (!(menu instanceof HTMLElement)) return;
    closeAllDropdowns(trigger);
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    trigger.closest(".filter-dropdown")?.classList.add("is-open");
    const options = [...menu.querySelectorAll(".filter-option")];
    const selected = options.find((option) => option.getAttribute("aria-selected") === "true");
    const target = focusLast ? options.at(-1) : selected || options[0];
    target?.focus();
  }

  function moveOptionFocus(menu, direction) {
    const options = [...menu.querySelectorAll(".filter-option")];
    const index = options.indexOf(document.activeElement);
    const next = (index + direction + options.length) % options.length;
    options[next]?.focus();
  }

  function sortBooks() {
    const { column, direction } = currentSort;
    filteredBooks.sort((left, right) => {
      const comparison = column === "date"
        ? Number(left[column]) - Number(right[column])
        : (left[column] || "").localeCompare(right[column] || "");
      return direction === "asc" ? comparison : -comparison;
    });
  }

  function renderPagination() {
    if (!(pagination instanceof HTMLElement)) return;
    const total = Math.ceil(filteredBooks.length / ITEMS_PER_PAGE);
    if (total <= 1) {
      pagination.replaceChildren();
      return;
    }
    const controls = document.createElement("div");
    controls.className = "pagination-controls";
    for (let page = 1; page <= total; page += 1) {
      const button = document.createElement("button");
      button.className = `page-btn${page === currentPage ? " active" : ""}`;
      button.dataset.page = String(page);
      button.textContent = String(page);
      controls.append(button);
    }
    pagination.replaceChildren(controls);
  }

  function render() {
    sortBooks();
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    const books = filteredBooks.slice(start, start + ITEMS_PER_PAGE);
    if (books.length === 0) {
      tbody.innerHTML = '<tr><td colspan="3" class="no-results">No books found matching your filters.</td></tr>';
    } else {
      tbody.innerHTML = books.map((book, index) => {
        const descriptionId = `book-description-${start + index}`;
        return `<tr class="book-row" tabindex="0" aria-expanded="false" aria-describedby="${descriptionId}">
          <td colspan="3">
            <div class="book-summary"><span class="book-author">${escapeHtml(book.author)}</span><span class="book-catalog-title">${escapeHtml(book.title)}</span><span class="book-year">${escapeHtml(book.date)}</span></div>
            <div class="book-description" id="${descriptionId}"><div><p>${escapeHtml(book.description)}</p></div></div>
          </td>
        </tr>`;
      }).join("");
    }
    table.querySelectorAll(".sortable").forEach((header) => {
      header.classList.remove("sorted-asc", "sorted-desc");
      if (header.dataset.column === currentSort.column) header.classList.add(`sorted-${currentSort.direction}`);
    });
    renderPagination();
  }

  function applyFilters() {
    filteredBooks = allBooks.filter((book) => matches(book));
    currentPage = 1;
    updateDropdown(category, "type", "type", "Type");
    updateDropdown(tag, "tag", "tag", "Tag");
    updateDropdown(subtag, "sub-tag", "subtag", "Sub-tag");
    render();
  }

  listen(search, "input", () => {
    if (searchTimer !== null) clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      filters.search = search.value;
      applyFilters();
    }, 300);
  });
  for (const [trigger, key] of [[category, "type"], [tag, "tag"], [subtag, "subtag"]]) {
    listen(trigger, "click", () => {
      if (trigger.getAttribute("aria-expanded") === "true") closeDropdown(trigger);
      else openDropdown(trigger);
    });
    listen(trigger, "keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        openDropdown(trigger, event.key === "ArrowUp");
      } else if (event.key === "Escape") {
        closeDropdown(trigger);
      }
    });
    const menu = document.querySelector(`#${trigger.getAttribute("aria-controls")}`);
    listen(menu, "click", (event) => {
      const option = event.target.closest(".filter-option");
      if (!option) return;
      trigger.dataset.value = option.dataset.value || "";
      filters[key] = trigger.dataset.value;
      applyFilters();
      closeDropdown(trigger, true);
    });
    listen(menu, "keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        moveOptionFocus(menu, event.key === "ArrowDown" ? 1 : -1);
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        const options = [...menu.querySelectorAll(".filter-option")];
        options[event.key === "Home" ? 0 : options.length - 1]?.focus();
      } else if (event.key === "Escape") {
        event.preventDefault();
        closeDropdown(trigger, true);
      } else if (event.key === "Tab") {
        closeDropdown(trigger);
      }
    });
  }
  listen(document, "click", (event) => {
    if (!event.target.closest(".filter-dropdown")) closeAllDropdowns();
  });
  listen(table, "click", (event) => {
    const header = event.target.closest(".sortable");
    if (!header) return;
    const column = header.dataset.column;
    currentSort = currentSort.column === column
      ? { column, direction: currentSort.direction === "asc" ? "desc" : "asc" }
      : { column, direction: "asc" };
    render();
  });
  listen(table, "pointerover", (event) => {
    if (event.pointerType === "touch") return;
    const row = event.target.closest(".book-row");
    if (row && !row.contains(event.relatedTarget)) row.setAttribute("aria-expanded", "true");
  });
  listen(table, "pointerout", (event) => {
    if (event.pointerType === "touch") return;
    const row = event.target.closest(".book-row");
    if (row && !row.contains(event.relatedTarget) && row !== document.activeElement) row.setAttribute("aria-expanded", "false");
  });
  listen(table, "focusin", (event) => {
    event.target.closest(".book-row")?.setAttribute("aria-expanded", "true");
  });
  listen(table, "focusout", (event) => {
    const row = event.target.closest(".book-row");
    if (row && !row.contains(event.relatedTarget)) row.setAttribute("aria-expanded", "false");
  });
  listen(table, "pointerup", (event) => {
    if (event.pointerType !== "touch") return;
    const row = event.target.closest(".book-row");
    if (row) row.setAttribute("aria-expanded", String(row.getAttribute("aria-expanded") !== "true"));
  });
  listen(table, "keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const row = event.target.closest(".book-row");
    if (!row) return;
    event.preventDefault();
    row.setAttribute("aria-expanded", String(row.getAttribute("aria-expanded") !== "true"));
  });
  listen(pagination, "click", (event) => {
    const button = event.target.closest(".page-btn");
    if (!button) return;
    currentPage = Number(button.dataset.page);
    render();
    table.scrollIntoView({ behavior: "smooth" });
  });

  fetch(CSV_FILE, { signal: controller.signal })
    .then((response) => {
      if (!response.ok) throw new Error(`Library data returned ${response.status}`);
      return response.text();
    })
    .then((text) => {
      allBooks = parseCSV(text);
      filteredBooks = [...allBooks];
      updateDropdown(category, "type", "type", "Type");
      updateDropdown(tag, "tag", "tag", "Tag");
      updateDropdown(subtag, "sub-tag", "subtag", "Sub-tag");
      render();
    })
    .catch((error) => {
      if (error.name === "AbortError") return;
      console.error("Error loading library data:", error);
      container.innerHTML = '<p class="error-message">Unable to load library. Please try again later.</p>';
    });

  return () => {
    controller.abort();
    cleanups.forEach((cleanup) => cleanup());
    if (searchTimer !== null) clearTimeout(searchTimer);
  };
}

function initializeLibrary() {
  if (disposeLibrary) disposeLibrary();
  disposeLibrary = initLibrary();
}

initializeLibrary();
document.addEventListener("astro:page-load", initializeLibrary);
document.addEventListener("astro:before-swap", () => {
  if (disposeLibrary) disposeLibrary();
  disposeLibrary = null;
});
