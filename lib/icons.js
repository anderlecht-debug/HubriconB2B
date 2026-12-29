/**
 * The signed-in product's icons (BRAND.md v15): a solid white glyph in a square of one colour, the way an operations
 * workspace marks each kind of thing. A kind keeps its icon and its colour on every screen, so an owner knows a
 * customer from an invoice before reading a word. The word is always beside it: the icon is never the only sign.
 *
 *   tile("customer")          -> the coloured square with its glyph (`ic-tile`, assets/owner.css)
 *   glyph("search")           -> the glyph alone, in the text's own colour
 *   kindTile(kind, name)      -> the tile of a kind of thing on the map; one only this business has takes the plain tile
 *   kindLook(kind)            -> [glyph, colour], for a drawing that is not a tile
 *   systemLine("argo")        -> one of our four systems: its mark, its name and its one job
 *   listTile(name)            -> the tile of a list Hubris built, from what its name is about
 *   BY_AI                     -> the mark beside a name the owner's own AI gave: always there, never a link (docs/build/TOGETHER.md)
 *
 * Drawn here, 16 by 16, for this product. Loaded by the browser, so it imports nothing.
 */
export const BY_AI = `<span class="by-ai">From your AI</span>`;
const D = {
  customer: '<path d="M2 14V3l6-1.5V14zM9 14V6l5 1.2V14zM4 5h2v1.4H4zm0 3h2v1.4H4zm0 3h2v1.4H4zm6.6-2.4h1.8V10h-1.8zm0 2.6h1.8v1.4h-1.8z" fill-rule="evenodd"/>',
  order: '<path d="M5.5 1.5h5V3H13v11.5H3V3h2.5zM5 6v1.3h6V6zm0 2.6v1.3h6V8.6zm0 2.6v1.3h4v-1.3z" fill-rule="evenodd"/>',
  lines: '<path d="M2 3h2.2v2.2H2zm3.7.4H14v1.5H5.7zM2 6.9h2.2v2.2H2zm3.7.4H14v1.5H5.7zM2 10.8h2.2V13H2zm3.7.4H14v1.5H5.7z"/>',
  price: '<path d="M1.5 2h6.2l6.8 6.8-5.7 5.7L1.5 7.7zM4.7 3.9a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z" fill-rule="evenodd"/>',
  money: '<path d="M1 3.5h14v9H1zM8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM2.7 5.2v1.5h1.5V5.2zm9.1 4.1v1.5h1.5V9.3z" fill-rule="evenodd"/>',
  quote: '<path d="M3 1.5h6.5L13 5v9.5H3zM5 6.5v1.3h6V6.5zm0 2.7v1.3h6V9.2zM9 2.8v2.7h2.7z" fill-rule="evenodd"/>',
  item: '<path d="M8 1l6 2.7L8 6.4 2 3.7zM1.7 5l5.6 2.5V15l-5.6-2.7zM14.3 5v7.3L8.7 15V7.5z"/>',
  stock: '<path d="M1 6l7-4.5L15 6v8.5h-2.2V7.5H3.2v7H1zM4.7 9h6.6v1.5H4.7zm0 2.7h6.6v1.5H4.7z"/>',
  supplier: '<path d="M.8 3.5h8.7v7.3H6.7a2 2 0 0 0-3.9 0h-2zM10.5 5.5h2.7l2 2.7v2.6h-1.1a2 2 0 0 0-3.6-.6zM4.7 10a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8zm7.6 0a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8z"/>',
  bill: '<path d="M3 1.5l1.7 1.1L6.3 1.5 8 2.6l1.7-1.1 1.6 1.1L13 1.5v13l-1.7-1.1-1.6 1.1L8 13.4l-1.7 1.1-1.6-1.1L3 14.5zM5 5v1.3h6V5zm0 2.7V9h6V7.7zm0 2.6v1.3h3.5v-1.3z" fill-rule="evenodd"/>',
  purchase: '<path d="M1 2h2.3l.6 2H15l-1.8 6H5.6l.3 1.3h7.3v1.5H4.7L2.2 3.5H1zM5.8 13.2a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm6.2 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"/>',
  job: '<path d="M14.3 4.3a4 4 0 0 1-5.5 4.3l-5 5.2a1.5 1.5 0 0 1-2.2-2.2l5.3-5A4 4 0 0 1 11.2 1.3L9 3.7l.6 2.2 2.3.6z"/>',
  material: '<path d="M8 1.5l6.5 3.3L8 8 1.5 4.8zM3.2 7.1L8 9.5l4.8-2.4 1.7.9L8 11.3 1.5 8zM3.2 10.3L8 12.7l4.8-2.4 1.7.9L8 14.5l-6.5-3.3z"/>',
  list: '<path d="M1.5 2.5h13v3h-13zm0 4h13V8h-13zm0 2.7h13v1.5h-13zm0 2.7h13v1.5h-13z"/>',
  clock: '<path d="M8 1.2a6.8 6.8 0 1 0 0 13.6A6.8 6.8 0 0 0 8 1.2zm-.8 2.9h1.6v3.5l2.6 1.5-.8 1.4-3.4-2z" fill-rule="evenodd"/>',
  alert: '<path d="M8 1.2l7.2 13H.8zM7.2 5.7v4.2h1.6V5.7zm0 5.3v1.6h1.6V11z" fill-rule="evenodd"/>',
  calendar: '<path d="M4 1h1.7v1.5h4.6V1H12v1.5h2.5v12h-13v-12H4zM3 6.5V13h10V6.5zm1.5 1.3h2v1.7h-2zm3.2 0h2v1.7h-2zm0 2.5h2V12h-2zm-3.2 0h2V12h-2z" fill-rule="evenodd"/>',
  up: '<path d="M1.5 12.3l4.3-4.6 2.6 2.5 3.7-4.1-1.8-1.7h5v5l-1.7-1.7-5.1 5.6-2.7-2.6-3.2 3.3z"/>',
  star: '<path d="M8 1l2.1 4.5 4.9.6-3.6 3.4.9 4.9L8 12l-4.3 2.4.9-4.9L1 6.1l4.9-.6z"/>',
  words: '<path d="M1.5 2.5h13v9H8l-3.5 3v-3h-3zM4 5v1.3h8V5zm0 2.6v1.3h5V7.6z" fill-rule="evenodd"/>',
  edit: '<path d="M11.3 1.5l3.2 3.2-1.6 1.6-3.2-3.2zM8.8 4L12 7.2l-6.7 6.7-3.8.6.6-3.8z"/>',
  join: '<path d="M5.5 3.5a4.5 4.5 0 1 0 2.5 8.2 4.5 4.5 0 1 0 0-7.4 4.5 4.5 0 0 0-2.5-.8zM8 6a3 3 0 0 1 0 4 3 3 0 0 1 0-4z" fill-rule="evenodd"/>',
  file: '<path d="M3 1.5h5.5V6H13v8.5H3zM9.7 1.5L13 4.8H9.7z"/>',
  map: '<path d="M6 1.5h4v4H8.7v1.7H13v3.3h1.5v4h-4v-4h1.2v-2H4.3v2h1.2v4h-4v-4H3V7.2h4.3V5.5H6z"/>',
  search: '<path d="M6.7 1.5a5.2 5.2 0 1 0 3 9.4l3.5 3.6 1.3-1.3-3.6-3.5a5.2 5.2 0 0 0-4.2-8.2zm0 1.8a3.4 3.4 0 1 1 0 6.8 3.4 3.4 0 0 1 0-6.8z" fill-rule="evenodd"/>',
  right: '<path d="M5.5 2.5L11 8l-5.5 5.5-1.2-1.2L8.6 8 4.3 3.7z"/>',
  upload: '<path d="M8 1.5l4.5 4.7H9.3V11H6.7V6.2H3.5zM2 12.5h12v2H2z"/>',
  thing: '<path d="M2 2h5v5H2zm7 0h5v5H9zM2 9h5v5H2zm7 0h5v5H9z"/>',
  key: '<path d="M5 4a4 4 0 1 0 3.7 5.5H10V11h2V9.5h1V12h2V7H8.7A4 4 0 0 0 5 4zm0 2.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z" fill-rule="evenodd"/>',
  build: '<path d="M1.5 9h6v5.5h-6zm7 0h6v5.5h-6zM5 2.5h6V8H5z"/>',
  check: '<path d="M8 1l6 2.2v4.3c0 3.6-2.4 6.2-6 7.5-3.6-1.3-6-3.9-6-7.5V3.2zM7.2 11l4.3-4.4-1.2-1.2-3.1 3.2-1.5-1.5-1.2 1.2z" fill-rule="evenodd"/>',
  people: '<path d="M6 2a2.8 2.8 0 1 1 0 5.6A2.8 2.8 0 0 1 6 2zM.8 14c0-3.3 2-5.3 5.2-5.3s5.2 2 5.2 5.3zM11 3.2a2.3 2.3 0 0 1 0 4.5 4.5 4.5 0 0 0 0-4.5zM12.7 14c0-2.2-.6-3.9-1.8-5.2 2.6 0 4.3 1.9 4.3 5.2z"/>',
};

/** Each kind's glyph and its colour (a class; the colours are the --ws-* tokens in assets/owner.css). */
const KIND = {
  customer: ["customer", "teal"], order: ["order", "cerulean"], order_line: ["lines", "cerulean"], return: ["lines", "rose"], price: ["price", "blue"],
  agreed_price: ["price", "navy"], payment: ["money", "green"], quote: ["quote", "violet"], quote_line: ["lines", "violet"],
  item: ["item", "indigo"], stock: ["stock", "orange"], supplier: ["supplier", "navy"], supplier_bill: ["bill", "rose"],
  purchase_order: ["purchase", "orange"], answer: ["words", "teal"], correction: ["alert", "rose"], job: ["job", "red"], material: ["material", "indigo"],
};

/** What else is marked: a thing that waits, a list, a place to go. */
const OTHER = {
  list: ["list", "blue"], words: ["words", "violet"], edit: ["edit", "indigo"], join: ["join", "orange"], alert: ["alert", "red"], clock: ["clock", "orange"], check: ["check", "green"],
  file: ["file", "cerulean"], map: ["map", "teal"], thing: ["thing", "slate"], calendar: ["calendar", "orange"], up: ["up", "red"], star: ["star", "navy"], key: ["key", "slate"], people: ["people", "teal"],
  storage: ["upload", "navy"], database: ["lines", "teal"],
};

/**
 * The four systems, each with one mark, one colour and one job, the same wherever the signed-in app and our own page name it.
 * The public site keeps its own look: he does not want this on it. Hagen, 2026-12-22: "Really distinguish Poneglyph,
 * Argo, and everything else from one another." The name never stands without its job: a shop owner has met neither.
 */
export const SYSTEMS = {
  hubris: { name: "Hubris", does: "builds your software", look: ["build", "blue"] },
  poneglyph: { name: "Poneglyph", does: "maps your business", look: ["map", "teal"] },
  argo: { name: "Argo", does: "checks every change", look: ["check", "green"] },
  hermes: { name: "Hermes", does: "connects your own AI", look: ["join", "violet"] },
};
export const glyph = (name) => `<svg class="ic" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${D[name] ?? D.thing}</svg>`;
const square = ([name, colour], size) => `<span class="ic-tile is-${colour}${size ? ` is-${size}` : ""}" aria-hidden="true">${glyph(name)}</span>`;
export const tile = (key, size = "") => square(KIND[key] ?? OTHER[key] ?? byName(key), size);
/**
 * A kind of the business's own is drawn by what its name says, where there is a drawing for it: the first that fits. One with none keeps the plain one.
 */
const NAMED = [
  [/\b(jobs?|machines?|press(?:es)?|tool(?:s|ing)?|dies?|mou?lds?|lathes?|mills?|equipment|services?|repairs?|maintenance|gauges?|fixtures?|kilns?|ovens?|saws?|sewing)\b/, ["job", "red"]],
  [/\b(calendar|schedules?|bookings?|shifts?|installs?|rota|days?|planner|plan|appointments?|inspections?)\b/, ["calendar", "orange"]],
  [/\b(quotes?|estimates?|bids?|proposals?)\b/, ["quote", "violet"]], [/\b(prices?|pricing|rates?|costs?)\b/, ["price", "navy"]],
  [/\b(call|contacts?|staff|crews?|people|drivers?|employees?|operators?|team|who|reps?|training)\b/, ["people", "teal"]],
  [/\b(trucks?|vans?|vehicles?|deliver(?:y|ies)|routes?|loads?|shipments?|freight|trailers?)\b/, ["supplier", "navy"]],
  [/\b(racks?|shelf|shelves|bins?|stock|counts?|warehouses?|storage|yards?|locations?|inventory|on hand)\b/, ["stock", "orange"]],
  [/\b(rolls?|bolts?|sheets?|coils?|fabrics?|materials?|bars?|plates?|lumber|resins?|inks?|flours?|reels?)\b/, ["material", "indigo"]],
  [/\b(certificates?|certs?|permits?|licen[cs]es?|drawings?|contracts?|documents?|insurance|papers?)\b/, ["file", "cerulean"]],
  [/\b(keys?|passwords?)\b/, ["key", "slate"]], [/\b(scrap|defects?|complaints?|issues?|problems?|rejects?|waste|returns?|rework)\b/, ["alert", "rose"]],
  [/\b(payments?|deposits?|invoices?|cash|expenses?)\b/, ["money", "green"]], [/\b(orders?|tickets?)\b/, ["order", "cerulean"]],
  [/\b(items?|parts?|products?|kits?|boxes|box|samples?)\b/, ["item", "indigo"]], [/\b(customers?|clients?|accounts?|sites?|shops?)\b/, ["customer", "teal"]],
  [/\b(logs?|lines?|readings?|checks?|tests?)\b/, ["list", "blue"]],
];
const byName = (kind) => { const said = String(kind ?? "").replace(/_/g, " "); return NAMED.find(([re]) => re.test(said))?.[1] ?? OTHER.thing; };
/** A kind's glyph and colour by name, where the tile is drawn some other way (the map's drawing). */
export const kindLook = (kind) => KIND[kind] ?? byName(kind);
export const kindTile = (kind, size = "") => square(kindLook(kind), size);

/** A system's mark, its name and its job, on one line: what heads the part of a screen that is its work. */
export const systemLine = (key) => `<p class="sy-line">${square(SYSTEMS[key].look, "s")}<span><b>${SYSTEMS[key].name}</b> ${SYSTEMS[key].does}</span></p>`;
export const systemTile = (key) => square(SYSTEMS[key].look, "");

/** What a list is about, read from its name: the first that fits. A list named for nothing here takes the list's own tile. */
const ABOUT = [
  [/\b(past due|overdue|owe|pay|paid|payment)/i, "payment"], [/\b(late|quiet|usual|stopped|lately|slipp|watch|lapsed)/i, "clock"],
  [/\bsupplier/i, "supplier"], [/\b(price|priced|cost|margin)/i, "price"], [/\b(stock|running low|low|reorder|shelf)/i, "stock"],
  [/\bquote/i, "quote"], [/\b(top|biggest|best)\b/i, "star"], [/\b(not buying|never bought|item|product)/i, "item"],
  [/\border/i, "order"], [/\bcustomer|account/i, "customer"], [/\bjob|machine|service/i, "job"],
];
export const listTile = (name, size = "") => tile(ABOUT.find(([re]) => re.test(String(name)))?.[1] ?? "list", size);
