/**
 * The call teams' markup, pure functions of lib/team_data.js's views, in the owner app's workspace look (assets/owner.css)
 * with a few parts of its own (assets/team.css). The browser (assets/team-app.js for a lead and a rep, assets/admin-app.js
 * for Hagen) and the tests draw the same thing.
 *
 *   leadPage(view, { said })                      -> a lead's page: their people, each one's numbers today and link
 *   repPage(view, { now, id, panel, said, note, step, side, words, kept, meet })
 *                                                 -> a rep's page: the number to call, the five steps of the call
 *                                                    (lib/flow_page.js) with the rep's own words, and the day's list
 *                                                    beside it. meet: what is typed for the demo so far
 *   teamsRoom(view, { edit, add, said, adding })  -> Hagen's Team room (lib/admin_page.js draws the frame round it): every
 *                                                    team and everyone on it, the form a team is made with, the lists
 *   openRows(numbers, now) / inOrder(numbers, now) / hourThere(tz, now)   what is left to call, and in what order
 */
import { FLOW, flowFor, inHours } from "./caller.js";
import { SIDES, flowBar, flowPanel, sidePanel } from "./flow_page.js";
import { MARK } from "./owner_page.js";
import { PER_DAY, dayName, shownPhone } from "./team.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = (n) => Number(n ?? 0).toLocaleString("en-US");
const people = (n) => (n === 1 ? "1 person" : `${num(n)} people`);
const bar = (who) => `<header class="ow-top tm-top"><div class="ow-hub"><span class="ow-pulse ow-ring" aria-hidden="true">${MARK}</span><div class="ow-hub-w"><p class="ow-business">Hubricon</p></div></div><p class="tm-who">${esc(who)}</p></header>`;
const frame = (who, body) => `<div class="ow ow-app hq tm">${bar(who)}<main class="ow-main">${body}</main></div>`;
const head = (title, line, side = "") => `<header class="ow-head tm-head"><div><h1 class="ow-greeting">${esc(title)}</h1><p class="ow-line">${line}</p></div>${side}</header>`;
const card = (label, body, { flush = false, attr = "" } = {}) => `<section class="ws-card"${attr}><div class="ws-card-h"><h2 class="ws-label">${esc(label)}</h2></div>${flush ? body : `<div class="hq-b">${body}</div>`}</section>`;
const said = (s) => `<p class="tm-said" role="status" aria-live="polite" data-said>${esc(s ?? "")}</p>`;
const quiet = (s) => `<p class="hq-quiet">${s}</p>`;
const table = (cols, rows, cls = "") => `<div class="ws-scroll tm-scroll"><table class="ws-table ${cls}"><thead><tr>${cols.map(([c, n]) => `<th scope="col"${n ? ' class="ws-num"' : ""}>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
const cell = (label, v) => `<td class="ws-num" data-l="${esc(label)}">${num(v)}</td>`;

/** The PDFs scripts/manuals.mjs makes: a rep opens theirs, a lead and Hagen both. No public page links to either. */
export const MANUALS = { rep: ["/assets/manuals/rep-manual.pdf", "The manual"], manager: ["/assets/manuals/weekly-session.pdf", "The weekly session"] };
const paper = ([href, name]) => `<a class="ow-save" href="${href}" target="_blank" rel="noopener">${esc(name)}</a>`;

const stopForm = () => card("Someone asked not to be called", `<form class="tm-row" data-stop-form><label class="sr-only" for="tm-stop">Their number</label>`
  + `<input id="tm-stop" class="hq-search" name="stop" inputmode="tel" autocomplete="off" maxlength="20" placeholder="(214) 555-0100" required><button class="ow-save" type="submit">Never call it again</button></form>`
  + quiet("It comes off every team's list at once."));

export function leadPage(v, { said: line = "" } = {}) {
  const got = v.reps.reduce((n, r) => n + r.numbers, 0), out = got < v.reps.length * v.perDay && !v.left;
  const rows = v.reps.map((r) => `<tr data-rep="${esc(r.id)}"><th scope="row">${esc(r.name)}</th>${cell("Numbers", r.numbers)}${cell("Called", r.called)}${cell("Talked", r.talked)}${cell("Demos", r.booked)}`
    + `<td class="tm-does"><button type="button" class="ow-action" data-copy-link>Copy link</button><button type="button" class="ow-save" data-file>Download</button><button type="button" class="tm-off" data-remove aria-label="Take ${esc(r.name)} off the team">Remove</button></td></tr>`);
  const add = `<form class="tm-add" data-add-form><label for="tm-names">Your team's names, one on each line</label><textarea id="tm-names" name="names" rows="${v.reps.length ? 3 : 7}" maxlength="5000" placeholder="Ana Ruiz\nMarcus Hill\nPriya Shah" required></textarea>`
    + `<button class="ow-action" type="submit">${v.reps.length ? "Add them" : "Make their lists"}</button></form>`;
  if (!v.reps.length) {
    return frame(v.team, head(`Hi ${v.lead}. Who's on your team?`, `Type their names once. Each person gets ${num(v.perDay)} numbers of their own, new every morning.`, `<div class="tm-acts">${paper(MANUALS.rep)}${paper(MANUALS.manager)}</div>`) + said(line) + card("Your team", add));
  }
  return frame(v.team, head(dayName(v.day), `${people(v.reps.length)}, ${num(got)} numbers, no number twice. The lists fill themselves every morning, and each link stays the same.`,
    `<div class="tm-acts"><button type="button" class="ow-action" data-copy-note>Copy the message for your team</button><button type="button" class="ow-save" data-file-all>Download everyone's</button>${paper(MANUALS.rep)}${paper(MANUALS.manager)}</div>`)
    + said(line) + (out ? `<p class="tm-warn">${v.states.length ? `Your states (${esc(v.states.join(", "))}) are` : "The lists are"} out of new numbers. Ask Hagen for another state.</p>` : "")
    + card("Today", table([["Name"], ["Numbers", 1], ["Called", 1], ["Talked", 1], ["Demos", 1], [""]], rows, "tm-reps"), { flush: true })
    + `<div class="hq-two">${card("Add people", add)}${stopForm()}</div>`);
}

// ── a rep ──
/** No answer and a voicemail come back by themselves on another day, so nothing is asked about them. */
export const MARKS = [["no_answer", "No answer"], ["voicemail", "Left a voicemail"], ["not_interested", "Not interested"], ["wrong_number", "Wrong number"], ["callback", "Call back"], ["meet_booked", "Demo booked"], ["dnc", "Never call again"]];
const SAID = Object.fromEntries(MARKS);
/** Nobody talked: one press from the number, above the flow. The rest say how a call that was picked up ended, below it. */
const NOBODY = new Set(["no_answer", "voicemail", "wrong_number"]);
export const hourThere = (tz, now) => new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(now);
const due = (n, now) => Boolean(n.callAt) && Date.parse(n.callAt) <= now.getTime();
const later = (n, now) => Boolean(n.callAt) && Date.parse(n.callAt) > now.getTime();
/** A call back set for later today comes round again at its time, though the number was called once already. */
export const openRows = (numbers, now) => numbers.filter((n) => !n.outcome || (n.outcome === "callback" && due(n, now)));
/** Calls that are due, then businesses open now, then the rest; inside each, the order the list came in. */
export function inOrder(numbers, now) {
  const rank = (n) => (due(n, now) ? 0 : later(n, now) ? 3 : inHours(n, now) ? 1 : 2);
  return openRows(numbers, now).map((n, i) => [rank(n), i, n]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
}
const place = (n) => [n.city, n.state].filter(Boolean).join(", ");
const about = (n) => [n.makes, n.employees ? people(n.employees) : null].filter(Boolean).join(" · ");
const callTime = (iso) => new Intl.DateTimeFormat("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(iso));

const marks = (list) => list.map(([k, l]) => `<button type="button" class="tm-mark${k === "meet_booked" ? " is-good" : ""}" data-mark="${k}">${esc(l)}</button>`).join("");

/** The five steps of this call, and one tap away what sits beside them. The demo is saved from inside the last step. */
function flow(n, now, { step = 0, side = null, words, kept, meet = {} }) {
  const f = flowFor({ owner_first: n.first, business: n.business, category: n.makes }), beside = sidePanel(f, side);
  const book = `<form class="tm-ask" data-meet-form><label>The demo starts, your time<input type="datetime-local" name="at" required value="${esc(meet.at ?? "")}"></label><label>Their email<input type="email" name="email" maxlength="200" autocomplete="off" value="${esc(meet.email ?? "")}"></label><button class="ow-action" type="submit">Save the demo</button></form>`;
  return `<section class="fl" aria-label="The call">${beside ? flowBar(f, step) + beside : flowPanel(f, { step, words, kept, there: hourThere(n.tz, now), book })}`
    + `<div class="fl-sides">${beside ? `<button type="button" class="is-back" data-side="">Back to the ${esc(FLOW[step].tab.toLowerCase())}</button>` : ""}${SIDES.filter(([k]) => k !== side).map(([k, name]) => `<button type="button" data-side="${k}">${esc(name)}</button>`).join("")}</div></section>`;
}

function current(n, now, { panel, note, ...ui }) {
  const open = inHours(n, now) || due(n, now);
  const asks = {
    callback: `<form class="tm-ask" data-callback-form><label>Call back at, your time<input type="datetime-local" name="at" required></label><button class="ow-action" type="submit">Save</button><button type="button" class="tm-off" data-cancel>Cancel</button></form>`,
    dnc: `<div class="tm-ask"><p>Take ${esc(shownPhone(n.phone))} off every list, for good?</p><button type="button" class="ow-action" data-mark="dnc" data-sure>Yes, never call it again</button><button type="button" class="tm-off" data-cancel>Cancel</button></div>`,
  }[panel];
  return `<section class="ws-card tm-now" data-number="${esc(n.id)}"><div class="hq-b">`
    + `<div class="tm-biz"><h2>${esc(n.business)}</h2><p>${esc([n.owner, n.role].filter(Boolean).join(", ") || "No name on record. Ask who runs the business.")}</p>`
    + `<p class="hq-quiet">${esc([about(n), place(n)].filter(Boolean).join(" · "))}</p></div>`
    + `<a class="tm-call" href="tel:+1${esc(n.phone)}"><span>Call</span> ${esc(shownPhone(n.phone))}</a>`
    + `<p class="tm-there${open ? "" : " is-shut"}">It's ${esc(hourThere(n.tz, now))} there.${open ? "" : " They're probably closed."}${n.callAt ? ` They asked for a call at ${esc(callTime(n.callAt))}, your time.` : n.tried ? ` Tried ${n.tried === 1 ? "once" : `${n.tried} times`} before.` : ""}</p>`
    + (n.notes ? `<p class="tm-notes">${esc(n.notes.split("\n").slice(-2).join(" · "))}</p>` : "")
    + (n.website ? `<p class="hq-quiet"><a href="${esc(n.website)}" target="_blank" rel="noopener noreferrer">Their website</a></p>` : "")
    + `<div class="tm-marks is-nobody">${marks(MARKS.filter(([k]) => NOBODY.has(k)))}</div></div>`
    + flow(n, now, ui)
    + `<div class="hq-b tm-end"><p class="tm-end-k">How it ended</p><label class="sr-only" for="tm-note">Note</label><input id="tm-note" class="hq-search tm-note" data-note maxlength="300" autocomplete="off" placeholder="A note, if you want one" value="${esc(note ?? "")}">`
    + (asks ?? `<div class="tm-marks">${marks(MARKS.filter(([k]) => !NOBODY.has(k)))}</div>`) + `</div></section>`;
}

export function repPage(v, { now = new Date(), id = null, said: line = "", ...ui } = {}) {
  const left = inOrder(v.numbers, now), n = v.numbers.find((x) => x.id === id) ?? left[0] ?? null;
  const called = v.numbers.filter((x) => x.outcome).length, booked = v.numbers.filter((x) => x.outcome === "meet_booked").length;
  const row = (x) => `<li><button type="button" class="tm-item${x.id === n?.id ? " is-here" : ""}" data-open="${esc(x.id)}"${x.id === n?.id ? ' aria-current="true"' : ""}><span class="tm-item-b">${esc(x.business)}</span><span class="tm-item-s">${esc(place(x))}</span>`
    + `<span class="tm-item-o">${esc(x.outcome && !left.includes(x) ? SAID[x.outcome] : x.callAt ? callTime(x.callAt) : hourThere(x.tz, now))}</span></button></li>`;
  const done = v.numbers.filter((x) => !left.includes(x));
  return frame(v.rep, head(dayName(v.day), !v.numbers.length ? "No numbers yet today. Tell your lead." : `${num(v.numbers.length)} numbers ready. ${num(called)} called${booked ? `, ${booked === 1 ? "one demo" : `${num(booked)} demos`} booked` : ""}.`,
    `<div class="tm-acts">${paper(MANUALS.rep)}${v.numbers.length ? `<button type="button" class="ow-save" data-file>Download for a dialer</button>` : ""}</div>`)
    + said(line)
    + (v.numbers.length ? `<div class="tm-cols"><div>${n ? current(n, now, ui) : card("Done", quiet("That's everyone on today's list. A new one is here in the morning."))}</div>`
      + card(`To call: ${num(left.length)}`, `<ol class="tm-list">${left.map(row).join("")}</ol>${done.length ? `<details class="tm-done"${done.some((x) => x.id === id) ? " open" : ""}><summary>Called: ${num(done.length)}</summary><ol class="tm-list">${done.map(row).join("")}</ol></details>` : ""}`, { flush: true, attr: " data-list" }) + `</div>` : "")
    + stopForm());
}

// ── Hagen ──
const daysOf = (total, daily) => { const d = Math.floor(total / daily); return d < 1 ? "less than a day" : d === 1 ? "one day" : `${num(d)} days`; };

/** The form a team is made or changed with: a lead's name is all it needs, and the rest is there for whoever wants it. */
function teamForm(v, t = null) {
  const states = [...v.left, ...(t && !t.every ? t.states : []).filter((s) => !v.left.some((x) => x.state === s)).map((s) => ({ state: s, name: s, numbers: 0 }))];
  const some = Boolean(t && !t.every);
  return `<form class="tm-add" data-team-form${t ? ` data-id="${esc(t.id)}"` : ""}><label for="tm-lead">Who leads ${t ? "it" : "the team"}?</label><input id="tm-lead" name="lead" maxlength="60" required autocomplete="off" value="${esc(t?.lead ?? "")}" placeholder="Dana Cole">`
    + (t ? "" : `<label for="tm-names">Who's on it? One name on each line.</label><textarea id="tm-names" name="names" rows="6" maxlength="5000" placeholder="Ana Ruiz\nMarcus Hill\nPriya Shah"></textarea>${quiet("Leave it empty and the lead types the names on their own page.")}`)
    + `<details class="tm-more"${some ? " open" : ""}><summary>${t ? "Team name and states" : "Team name and states, if you want to pick them"}</summary><label>Team name<input name="name" maxlength="60" autocomplete="off" value="${esc(t?.name ?? "")}" placeholder="Dana's team"></label>`
    + (states.length ? `<fieldset><legend>Numbers come from every list you have, unless you tick some.</legend>${states.map((s) => `<label class="tm-state"><input type="checkbox" name="states" value="${esc(s.state)}"${some && t.states.includes(s.state) ? " checked" : ""}> ${esc(s.name)} <span class="hq-quiet">${num(s.numbers)}</span></label>`).join("")}</fieldset>` : quiet("Numbers come from every list you add."))
    + `</details><div class="tm-row"><button class="ow-action" type="submit">${t ? "Save" : "Make the team"}</button>`
    + (t ? `<button type="button" class="ow-save" data-new-link>Make the lead a new link</button><button type="button" class="tm-off" data-end-team>Stop this team</button><button type="button" class="tm-off" data-cancel-team>Cancel</button>` : "") + `</div></form>`;
}

/** One team: everyone on it with their day and their week, each one's link and page, and what the lead gets. */
function teamCard(v, t, { edit, add }) {
  const rows = t.people.map((p) => `<tr data-rep="${esc(p.id)}"><th scope="row">${esc(p.name)}</th>${cell("Called today", p.called)}${cell("Talked", p.talked)}${cell("Demos", p.booked)}${cell("Called, 7 days", p.week.called)}${cell("Demos, 7 days", p.week.booked)}`
    + `<td class="tm-does"><button type="button" class="ow-save" data-copy-rep-link aria-label="Copy ${esc(p.name)}'s link">Copy link</button><a class="tm-off" href="${esc(p.link)}" target="_blank" rel="noopener noreferrer">See their page</a><button type="button" class="tm-off" data-rep-off aria-label="Take ${esc(p.name)} off the team">Remove</button></td></tr>`);
  const here = add === t.id;
  const form = `<form class="tm-add" data-people-form><label for="tm-people-${esc(t.id)}">Names to add, one on each line</label><textarea id="tm-people-${esc(t.id)}" name="names" rows="4" maxlength="5000" required></textarea>`
    + `<div class="tm-row"><button class="ow-action" type="submit">Add them</button><button type="button" class="tm-off" data-cancel-team>Cancel</button></div></form>`;
  const acts = t.people.length
    ? `<button type="button" class="ow-action" data-copy-team-note>Copy everyone's links</button><button type="button" class="ow-save" data-copy-team-link>Copy ${esc(t.lead.split(" ")[0])}'s link</button><button type="button" class="ow-save" data-add-people>Add people</button>`
    : `<button type="button" class="ow-action" data-add-people>Add people</button><button type="button" class="ow-save" data-copy-team-link>Copy ${esc(t.lead.split(" ")[0])}'s link</button>`;
  return `<section class="ws-card tm-team" data-team="${esc(t.id)}"><div class="ws-card-h"><h2 class="tm-team-n">${esc(t.name)}</h2><p class="hq-quiet">Led by ${esc(t.lead)}. ${people(t.people.length)}, ${num(t.numbers)} ${t.numbers === 1 ? "number" : "numbers"} today.</p></div>`
    + (edit === t.id ? `<div class="hq-b" data-team-card>${teamForm(v, t)}</div>`
      : (rows.length ? table([["Name"], ["Called today", 1], ["Talked", 1], ["Demos", 1], ["Called, 7 days", 1], ["Demos, 7 days", 1], [""]], rows, "tm-reps") : "")
        + `<div class="hq-b">${rows.length || here ? "" : quiet(`Nobody is on it yet. Add them here, or send ${esc(t.lead)} their link and they type the names.`)}${here ? form : `<div class="tm-row">${acts}<button type="button" class="tm-off" data-edit-team>Change</button></div>`}</div>`)
    + `</section>`;
}

export function teamsRoom(v, { edit = null, add = null, said: line = "", adding = null } = {}) {
  if (!v) return `<header class="ow-head"><h1 class="ow-greeting">Team</h1><p class="ow-line">Reading your team.</p></header>`;
  const total = v.left.reduce((n, s) => n + s.numbers, 0), reps = v.teams.reduce((n, t) => n + t.people.length, 0), numbers = v.teams.reduce((n, t) => n + t.numbers, 0);
  const first = !v.teams.length;
  const lists = card("Call lists", (total ? `<p>${num(total)} numbers nobody has yet${reps ? `: ${daysOf(total, reps * v.perDay)} of new ones for ${people(reps)}` : ""}.</p>${v.left.length > 1 ? `<details class="tm-more"><summary>${num(v.left.length)} states</summary><ul class="hq-list">${v.left.map((s) => `<li><span>${esc(s.name)}</span><span class="hq-v">${num(s.numbers)}</span></li>`).join("")}</ul></details>` : ""}`
    : quiet(numbers ? "Every number has gone out. Add another state's list." : "No call lists yet. Add the state files and everyone's numbers appear at once."))
    + `<label class="ow-save ow-file tm-file${total ? "" : " is-main"}"${adding ? ' aria-disabled="true"' : ""}>Add state lists<input type="file" accept=".csv,text/csv" multiple data-makers${adding ? " disabled" : ""}></label>`
    + (adding ? `<p class="hq-quiet" role="status">${esc(adding)}</p>` : quiet("The files made for a dialer, as many at once as you like. A number already here is left as it is.")), { attr: " data-lists" });
  return head("Team", `${first ? `Type a lead's name and who's on their team. Everyone gets their own page, with ${num(v.perDay)} numbers on it every morning.`
    : reps ? `${people(reps)} on ${v.teams.length === 1 ? "one team" : `${num(v.teams.length)} teams`}. Each has their own page with ${num(v.perDay)} new numbers a day, and nobody gets someone else's.` : "Add the people who will call, or send the lead their link."}`, `<div class="tm-acts">${paper(MANUALS.rep)}${paper(MANUALS.manager)}</div>`) + said(line)
    + (reps && !numbers && !total ? `<p class="tm-warn">Your team has no numbers to call. Add a state's list below.</p>` : "")
    + v.teams.map((t) => teamCard(v, t, { edit, add })).join("")
    + `<div class="hq-two">${card(first ? "Your first team" : "Add another team", teamForm(v), { attr: " data-new-team" })}${lists}</div>`;
}
