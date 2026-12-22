/**
 * Teams of callers (docs/foundation/SALES.md, "The list and the work"): a lead types their team's names once, and
 * each person has PER_DAY numbers waiting every morning, never the same number as anyone else. Pure functions only, for
 * the browser and the server; the numbers are handed out in the database (give_numbers, supabase/migrations/20261222000003).
 *
 *   namesIn(text)            the names in what was typed or pasted: one a line, or commas between them
 *   readMakers(text)         a state's list for a dialer (Company, Phone, Contact, ...) -> { rows, skipped }
 *   makerOf(row)             one row checked again on the server, or null for one that can't be called
 *   orderOf(row)             where a number comes in the order they are handed out: a mix of sizes, never small shops last
 *   zoneOf(state, zip)       the time zone a business keeps, from its state, with the zip where a state has two
 *   dialerCsv(numbers, rep)  a rep's numbers as a file for a dialer
 *   morningNote(team)        the day's message for the team's chat: each name with their own link
 *   everyList(states)       whether a team calls from every list, the ones added later too
 *   firstName(name)          the name the script opens with, or null when the record holds a business's name
 */
import { PER_DAY } from "./caller.js";
import { digits, shownPhone } from "./phone.js";

export { PER_DAY };
export const MAX_REPS = 40;
export const PART = 1000;   // rows of a state's list sent at a time

export const STATES = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "Washington, D.C.", FL: "Florida",
  GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts",
  MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee",
  TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };
/** A team with no states of its own calls from every list there is, the ones added later too. */
export const ALL_STATES = Object.keys(STATES);
export const everyList = (states) => ALL_STATES.every((s) => states.includes(s));
const ZONES = { "America/New_York": "CT DE DC FL GA IN KY ME MD MA MI NH NJ NY NC OH PA RI SC VT VA WV", "America/Denver": "CO ID MT NM UT WY",
  "America/Los_Angeles": "CA NV OR WA", "America/Phoenix": "AZ", "America/Anchorage": "AK", "Pacific/Honolulu": "HI" };
const ZONE = Object.fromEntries(Object.entries(ZONES).flatMap(([z, s]) => s.split(" ").map((x) => [x, z])));
export function zoneOf(state, zip = "") {
  const z = String(zip);
  if (state === "FL" && /^32[45]/.test(z)) return "America/Chicago";      // the western panhandle
  if (state === "TX" && /^(798|799|885)/.test(z)) return "America/Denver"; // El Paso
  return ZONE[state] ?? "America/Chicago";
}

const clean = (s, max) => (typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, max) : "");

export function namesIn(text) {
  const seen = new Set();
  return String(text ?? "").split(/[\n,;]+/).map((s) => clean(s.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, ""), 60)).filter((n) => {
    const k = n.toLowerCase();
    if (!/\p{L}/u.test(n) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Where a number comes in the order they are handed out, 0 to 100, highest first. Every list is a mix of sizes from the
 * first day: a shop of three, or one whose size nobody published, comes up as soon as a bigger one does (Hagen,
 * 2026-12-22: "so that you didn't discount smaller shops"). The state lists' own waves put those last, so they are not
 * read. It is a weighted draw: a name to ask for doubles a number's chance of coming early, and so does being surely a
 * manufacturer; over 250 people quarters it. The draw comes from the phone number, so the same row always lands in the
 * same place.
 */
export function orderOf({ phone, contact, sure, employees }) {
  let h = 2166136261;
  for (const c of String(phone)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h = (h ^ (h >>> 16)) >>> 0;
  const weight = (contact ? 2 : 1) * (sure === "Confirmed" || sure === "Very likely" ? 2 : 1) * (employees > 250 ? 0.25 : 1);
  return Math.round(100 * ((h + 0.5) / 2 ** 32) ** (1 / weight));
}

const NOT_A_PERSON = /\b(?:inc|llc|l\.l\.c|corp|co|company|ltd|lp|group|holdings|trust|enterprises|industries|services|mfg|manufacturing)\b\.?|[0-9&]/i;
export function firstName(name) {
  const n = clean(name, 80);
  if (!n || NOT_A_PERSON.test(n)) return null;
  const words = n.split(" "), first = words[0];
  // an initial is not a name to open with, and one word alone may be a surname
  return words.length > 1 && /^\p{L}[\p{L}'’-]+$/u.test(first) ? first : null;
}

/** One row of a list, checked; the browser and the server both ask, so nothing rests on what a browser sent. */
export function makerOf(r) {
  const phone = digits(r?.phone), business = clean(r?.business, 160), state = clean(r?.state, 2).toUpperCase();
  if (!phone || /^[01]/.test(phone) || !business || !Object.hasOwn(STATES, state)) return null;
  const n = Number.parseInt(String(r.employees ?? "").replace(/,/g, ""), 10), contact = clean(r.contact, 80) || null;
  const employees = n > 0 && n < 1e6 ? n : null;
  return { phone, business, state, tz: zoneOf(state, r.zip), owner_name: contact, owner_first: firstName(contact), contact_role: contact ? clean(r.role, 80) || null : null,
    city: clean(r.city, 80) || null, category: clean(r.makes, 80) || null, employees,
    website: /^https?:\/\//i.test(clean(r.website, 300)) ? clean(r.website, 300) : null, priority: orderOf({ phone, contact, sure: clean(r.sure, 20), employees }) };
}

/** Rows of a CSV: quoted cells, doubled quotes and line breaks inside quotes. */
function cells(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  const s = String(text).replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some(Boolean)) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell);
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

const COLUMNS = { business: "company", phone: "phone", contact: "contact", role: "role", city: "city", state: "state", zip: "zip", makes: "makes", employees: "employees", website: "website", sure: "how sure" };
export function readMakers(text) {
  const [head = [], ...body] = cells(text);
  const at = new Map(head.map((h, i) => [h.trim().toLowerCase(), i]));
  if (!["company", "phone", "state"].every((c) => at.has(c))) return { rows: [], skipped: 0, say: "This isn't one of the state lists. It needs the columns Company, Phone and State." };
  const seen = new Set(), rows = [];
  for (const b of body) {
    const r = Object.fromEntries(Object.entries(COLUMNS).map(([k, c]) => [k, at.has(c) ? b[at.get(c)] ?? "" : ""])), m = makerOf(r);
    if (!m || seen.has(m.phone)) continue;
    seen.add(m.phone);
    rows.push(r);
  }
  return { rows, skipped: body.length - rows.length };
}

// a cell a spreadsheet would run as a formula is kept as words
const cell = (v) => { const s = String(v ?? ""), t = /^[=+\-@\t]/.test(s) && !/^\+1\d{10}$/.test(s) ? `'${s}` : s; return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
/** lists: [{ rep, numbers }]. One file, whoever's it is; the rep's name is on every row so a dialer can split them. */
export function dialerCsv(lists) {
  const rows = [["Rep", "Company", "Phone", "Contact", "Role", "City", "State", "Makes", "Employees", "Website"]];
  for (const l of lists) for (const n of l.numbers) rows.push([l.rep, n.business, `+1${n.phone}`, n.owner, n.role, n.city, n.state, n.makes, n.employees, n.website]);
  return `${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

const DAY = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
/** "Tuesday, December 22" */
export const dayName = (date) => DAY.format(new Date(`${date}T12:00:00Z`));

export function morningNote(team) {
  return `Call lists for ${dayName(team.day)}. Open your own link: your numbers are ready.\n${team.reps.map((r) => `${r.name}: ${r.link}`).join("\n")}`;
}
export { digits, shownPhone };
