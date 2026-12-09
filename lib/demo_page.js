/**
 * The demo's two windows (docs/build/SPEC.md section 14.4, task 10d; rebuilt on the founder's word of 2026-12-07,
 * Hubris as their forward-deployed engineer), as HTML strings, so hubricon.com/demo (assets/demo-app.js) and the
 * tests draw the same thing:
 *
 *   demoStage(pos, ctx)       what the prospect sees at a screen: their name on the sample tree, their own words as
 *                             they say them, what Hubris builds for them one thing at a time (their ordering page,
 *                             the notes it wrote in their name), their morning once it runs, the price, the money
 *                             back, the cost of waiting, and setup
 *   presenterStrip(pos, ctx)  Hagen's window, which he does not share: the steps with the current one marked, the
 *                             minutes left, the line to say, who the demo is for, and the discovery fields
 *   leftSay(pos, startedAt)   the minutes left in a step, as the strip says them
 *
 * ctx: { view (lib/meet.js personalise of assets/demo-henderson.json), answers, figures (lib/demo.js figuresFor),
 *        who (the prospect), width, height, phone, left, saved, canSave (a booked Meet whose answers the Forest
 *        keeps), askWho (no booked Meet: the presenter asks who the demo is for) }
 * Nothing here reads a row of anyone's file: the figures are the totals and finds a site booking or a drop on the
 * Meet's file link kept, or the sample's, and every screen that shows the sample's says so.
 */
import { BEATS, BUILT, DISCOVERY, KINDS_OF, PROSPECT, STEPS, demoTree, fill, findsOf, sayFor, scriptVars } from "./demo.js";
import { SCRIPT } from "./demo_script.js";
import { messageFor } from "./notes.js";
import { FEE_CENTS, MONEY_BACK_DAYS, MONEY_BACK_LAST_DAY } from "./forest.js";
import { ownerPage, setupScreen } from "./owner_page.js";
import { orderScreen } from "./order_page.js";
import { rosette } from "./rosette.js";
import { CLOSE_ZOOM, drawTapestry, focusOn } from "./tree.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;
// a dollar figure in the blue, its own commas and not a sentence's: "$1,000," blues "$1,000"
const money = (s) => esc(s).replace(/(\$\d{1,3}(?:,\d{3})*)/g, '<span class="ow-money">$1</span>');
const two = (n) => String(n).padStart(2, "0");

/** The line under every price: data/offer.json's charge_line, from the same figures (scripts/build-pages.test.mjs). */
export const CHARGE_LINE = `${usd(FEE_CENTS)} today. Back in full if our first ${MONEY_BACK_DAYS} days don't prove ${usd(FEE_CENTS)} on your own numbers. Cancel online.`;
/** The home page's promise, said the same way here. */
export const PROMISE = `If our first ${MONEY_BACK_DAYS} days don't make you ${usd(FEE_CENTS)}, you get your ${usd(FEE_CENTS)} back.`;

/** The tree's first slipping account: the frayed branch attack glides to. */
export const frayedOf = (tree) => tree.accounts.find((a) => a.state === "slipping")?.name ?? null;

const whoOf = (ctx) => ctx.who?.business ?? ctx.view.sample?.business ?? ctx.view.business;
const sampleTag = (v) => `<p class="fo-demo-tag" aria-label="Sample data">SAMPLE DATA${v.sample?.city ? ` · ${esc(v.sample.city)}` : ""}</p>`;

// ── 1. Frame: their name on the sample tree, the owner app as a client sees it ──
function treeBeat(view, ctx) {
  return `<div class="dm-app">${ownerPage({ ...view, tree: demoTree(view.tree, ctx.answers) }, { room: "home", width: ctx.width, height: ctx.height, phone: ctx.phone })}</div>`;
}

// ── 2. Discovery: their own words, on the screen as Hagen types them ──
const shownAnswer = (d, v) => {
  const s = String(v ?? "").trim();
  if (!s) return "";
  if (d.kind === "usd" && /^[\d,.]+$/.test(s)) return `$${Number(s.replace(/,/g, "")).toLocaleString("en-US")}`;
  if (d.kind === "hours" && /^[\d.]+$/.test(s)) return `${s} hour${s === "1" ? "" : "s"} a day`;
  return s;
};
function listenBeat(view, ctx) {
  const items = DISCOVERY.filter((d) => d.key !== "wage").map((d) => {
    const said = shownAnswer(d, ctx.answers?.[d.key]);
    return `<div class="dm-said-i${said ? " is-said" : ""}" data-said="${d.key}"><dt>${esc(d.label)}</dt><dd>${said ? esc(said) : `<span class="dm-said-q">${esc(d.q)}</span>`}</dd></div>`;
  }).join("");
  return `<section class="dm-board" aria-labelledby="dm-board-h"><p class="ow-tag">DISCOVERY · ${esc(whoOf(ctx).toUpperCase())}</p>`
    + `<h1 class="dm-h" id="dm-board-h">Your business, in your words.</h1><dl class="dm-said">${items}</dl></section>`;
}

// ── 3. What Hubris builds: one thing per screen, built for them, and the thing itself beside it ──
const builtRow = (r, isNew) => `<li class="dm-row${isNew ? " is-new" : ""}" data-row="${r.key}"><span class="dm-n">${two(r.n)}</span>`
  + `<div class="dm-row-w"><p class="dm-row-t">${esc(r.title)}</p><p class="dm-row-l">${esc(r.line)}</p></div></li>`;

const LABEL = { slipping: "ACCOUNT SLIPPING", lapsed: "ACCOUNT GONE QUIET", stale_price: "ON LAST YEAR'S PRICES", slow_payer: "PAYING LATE" };
const fromOf = (f) => (f?.own ? "IN THE FILE YOU SENT" : "IN THE SAMPLE FILE · AN INVENTED EXAMPLE");

/** A note Hubris wrote, as the account will read it: to whom, why, and the words, signed with their name. */
function noteCard(x, c) {
  const words = messageFor(x, { business: whoOf(c), owner: c.who?.first });
  if (!words) return "";
  return `<article class="dm-note"><p class="ow-tag">${esc(LABEL[x.kind] ?? "")}</p><p class="dm-note-to">To ${esc(x.who)}</p>`
    + `<p class="dm-note-why">${esc(x.detail ?? "")}</p><blockquote class="dm-note-w">${esc(words)}</blockquote></article>`;
}
const notesOf = (finds, c) => `<div class="dm-notes"><p class="ow-tag">${fromOf(c.figures)}</p>${finds.map((x) => noteCard(x, c)).join("")}`
  + `<p class="dm-small">Written by Hubris, in your name. It goes out from your own email address, inside the rules you set.</p></div>`;

const VISUAL = {
  foundation(v, c) {
    const order = v.demo?.order;
    if (!order) return treeBeat(v, c);
    // what they said about how orders come in today, then what their customers do from tomorrow
    const how = String(c.answers?.how ?? "").trim().replace(/[.!]+$/, "");
    // three lines of the last order, so the order, its total and the suggestion all fit the phone's window
    return `<figure class="dm-phone"><div class="dm-phone-body"><div class="dm-phone-screen"><div class="or">${orderScreen(order, { items: {} }, { rows: 3 })}</div></div></div>`
      + `<figcaption>${how ? `<span class="dm-was">Today: “${esc(how)}”</span>` : ""}`
      + `Tomorrow: your customers open this and tap Repeat last order. <span class="dm-src">An invented example, with your name on it</span></figcaption></figure>`;
  },
  attack(v, c) {
    const f = c.figures;
    const mine = findsOf(f, KINDS_OF.attack, 2);
    if (f?.own && mine.length) return notesOf(mine, c);
    // the sample: the camera glides to the slipping branch, and the note Hubris wrote to it rises beside it
    const tree = demoTree(v.tree, c.answers), name = frayedOf(tree);
    const w = Math.round(c.width * 0.62), h = Math.round(c.height * 0.78);
    const at = name ? focusOn(tree, name, { width: w, height: h, phone: c.phone, zoom: CLOSE_ZOOM }) : null;
    const svg = drawTapestry(tree, { level: "close", width: w, height: h, phone: c.phone, view: at });
    const find = mine.find((x) => x.who === name) ?? mine[0];
    return `<figure class="dm-glide" data-glide data-w="${w}" data-h="${h}"${at ? ` data-to="${at.x} ${at.y} ${Math.round((w / at.zoom) * 10) / 10} ${Math.round((h / at.zoom) * 10) / 10}"` : ""}>${svg}`
      + (find ? `<figcaption class="dm-glide-note">${noteCard(find, c)}<p class="dm-src">${fromOf(f)}</p></figcaption>` : "") + `</figure>`;
  },
  defense(v, c) {
    const mine = [...findsOf(c.figures, ["stale_price"], 1), ...findsOf(c.figures, ["slow_payer"], 1)];
    return mine.length ? notesOf(mine, c) : "";
  },
  proof(v) {
    // one sealed call's rosette, in ink; the blue thread it gains shows what landing looks like, and the caption
    // says so, since the sample's calls are still waiting for their yes
    const cert = v.verdict?.certs?.find((x) => x.fingerprint && x.landed) ?? v.verdict?.certs?.find((x) => x.fingerprint) ?? null;
    if (!cert) return "";
    return `<figure class="dm-rosette" data-rosette><div class="dm-ros-ink">${rosette(cert.fingerprint, { size: 420 })}</div>`
      + `<div class="dm-ros-thread">${rosette(cert.fingerprint, { size: 420, landed: true })}</div>`
      + `<figcaption><span class="ow-tag">SEALED BEFORE · GRADED AFTER</span>${esc(cert.words)}`
      + ` ${cert.landed ? "It landed, and gained its blue thread." : "When a call lands, its rosette gains the blue thread."}</figcaption></figure>`;
  },
  ai() {
    return `<section class="dm-llm" aria-labelledby="dm-llm-h"><p class="ow-tag">ONCE YOU'RE SET UP</p>`
      + `<h2 id="dm-llm-h">Ask from ChatGPT or Claude</h2><ul class="dm-chips"><li>Claude</li><li>ChatGPT</li><li>and others</li></ul>`
      + `<p>Your own AI reads your tree through one address and one key that reaches only your business, and builds what you want on top of it.</p>`
      + `<p class="dm-small">Nothing your AI sends will seal a call, send a message or charge you: it proposes, and you say yes.</p></section>`;
  },
};

function offerBeat(view, ctx, shows) {
  const at = BUILT.findIndex((r) => r.key === shows);
  return `<div class="dm-offer" data-at="${at}"><div class="dm-stack-col"><p class="ow-tag">BUILT FOR ${esc(whoOf(ctx).toUpperCase())}</p>`
    + `<ol class="dm-stack">${BUILT.slice(0, at + 1).map((r, i) => builtRow(r, i === at)).join("")}</ol></div>`
    + `<div class="dm-visual" data-visual="${shows}">${VISUAL[shows](view, ctx)}</div></div>`;
}

// ── 4. Their morning, once it runs: the dream, in their own names ──
function morningBeat(view, ctx) {
  const v = scriptVars(ctx.answers, ctx.figures, ctx.who ?? {});
  const items = [
    "Orders came in overnight. Your customers typed them, on their phones.",
    v.account ? `${v.account} heard from you before they were gone.` : "The quiet accounts heard from you before they were gone.",
    v.priced ? `${v.priced}'s next invoice has this year's prices.` : null,
    v.who && v.hours ? `${v.who} gets ${v.hours} a day back.` : null,
    "You check one screen with your coffee. Hubris did the rest.",
  ].filter(Boolean);
  return `<section class="dm-morning" aria-labelledby="dm-morning-h"><p class="ow-tag">YOUR MORNING · ${esc(whoOf(ctx).toUpperCase())}</p>`
    + `<h1 class="dm-h" id="dm-morning-h">${esc(v.first ? `${v.first}, here's your morning.` : "Here's your morning.")}</h1>`
    + `<ol class="dm-day">${items.map((t, i) => `<li style="--i:${i}">${esc(t)}</li>`).join("")}</ol>`
    + `<p class="dm-src">${ctx.figures?.own ? "A picture of a morning with Hubris running, from the file you sent" : "A picture of a morning with Hubris running, on the sample file · An invented example"}</p></section>`;
}

// ── 5. The price: all of it, for one figure ──
function priceBeat() {
  const list = BUILT.map((r) => `<li><span class="dm-n">${two(r.n)}</span><span>${esc(r.title)}</span></li>`).join("");
  return `<section class="dm-price" aria-labelledby="dm-price-h"><h1 class="sr" id="dm-price-h">The price</h1>`
    + `<div class="dm-price-col"><p class="ow-tag">EVERYTHING HUBRIS BUILDS FOR YOU</p><ul class="dm-price-list">${list}</ul></div>`
    + `<div class="dm-price-col is-fee"><p class="ow-tag">YOUR PRICE</p><p class="dm-price-v">${usd(FEE_CENTS)}</p><p class="dm-price-u">a month</p>`
    + `<p class="dm-small">All of it. Cancel online.</p></div></section>`;
}

// ── 6. The money back, and when each part of it happens ──
function guaranteeBeat() {
  const fee = usd(FEE_CENTS);
  const stops = [
    ["TODAY", `${fee} is charged`, "Your card is saved for the months after."],
    [`DAYS 1 TO ${MONEY_BACK_DAYS}`, "Hubris makes its moves", "Each one sealed before it goes out."],
    [`${MONEY_BACK_DAYS} DAYS AFTER EACH`, "Graded on your own invoices", "Landed or missed, every one stays on your Record."],
    [`BY DAY ${MONEY_BACK_LAST_DAY}`, `Short of ${fee}? It comes back.`, `In full, automatically. Proven, it's ${fee} a month from then.`],
  ];
  return `<section class="dm-guarantee" aria-labelledby="dm-g-h"><div class="hb-band dm-promise"><p class="ow-tag">THE MONEY BACK</p>`
    + `<h1 class="dm-promise-t" id="dm-g-h">${money(PROMISE)}</h1>`
    + `<p class="dm-small">Automatically. Nothing to ask for. Leave any time, and take everything with you.</p></div>`
    + `<ol class="dm-time">${stops.map(([when, what, more], i) => `<li style="--i:${i}"><span class="dm-time-dot" aria-hidden="true"></span><p class="ow-tag">${esc(when)}</p><p class="dm-time-what">${money(what)}</p><p class="dm-small">${esc(more)}</p></li>`).join("")}</ol></section>`;
}

// ── 7. The cost of waiting, one line, from what they said ──
function waitingBeat(view, ctx) {
  const line = fill(SCRIPT.waiting, scriptVars(ctx.answers, ctx.figures, ctx.who ?? {}));
  return `<div class="dm-alone">${line ? `<p>${esc(line)}</p>` : ""}</div>`;
}

// ── 8. The close: setup, with their name in it ──
function setupBeat(v, c) {
  const su = v.demo?.setup;
  const shot = su ? `<figure class="dm-window"><div class="dm-window-bar" aria-hidden="true"><i></i><i></i><i></i><span>hubricon.com/app</span></div>`
    + `<div class="ow is-setup" data-room="setup"><main class="ow-main">${setupScreen({ ...v, tree: su.tree, setup: { ...su, welcome: su.welcome.replace(/\.\.$/, ".") } }, { width: 1100, phone: false })}</main></div></figure>` : "";
  return `<section class="dm-close" aria-labelledby="dm-close-h"><div class="dm-close-copy"><p class="ow-tag">LET'S SET IT UP</p>`
    + `<h1 class="dm-h" id="dm-close-h">Welcome, ${esc(whoOf(c)).replace(/\.$/, "")}.</h1>`
    + `<ol class="dm-close-steps"><li><span class="dm-n">01</span><p><b>Pay ${usd(FEE_CENTS)} and start,</b> on the link I sent you.</p></li>`
    + `<li><span class="dm-n">02</span><p><b>Your sales.</b> Drop your invoice export. It's read in seconds.</p></li>`
    + `<li><span class="dm-n">03</span><p><b>Your bank and your rules.</b> A statement, the tools you pay for, and the limits Hubris works inside.</p></li></ol>`
    + `<p class="dm-charge">${money(CHARGE_LINE)}</p></div>${shot}</section>`;
}

const BEAT = {
  open: treeBeat, listen: listenBeat,
  foundation: (v, c) => offerBeat(v, c, "foundation"), attack: (v, c) => offerBeat(v, c, "attack"), defense: (v, c) => offerBeat(v, c, "defense"),
  proof: (v, c) => offerBeat(v, c, "proof"), ai: (v, c) => offerBeat(v, c, "ai"),
  morning: morningBeat, price: priceBeat, guarantee: guaranteeBeat, waiting: waitingBeat, setup: setupBeat,
};

/** What the prospect sees at a screen, under the SAMPLE DATA tag. */
export function demoStage(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  const v = ctx.view;
  const step = STEPS[b.step];
  return `<div class="is-viewing is-demo dm-stage" data-shows="${b.shows}" data-step="${step.key}" data-pos="${pos}">${sampleTag(v)}${BEAT[b.shows](v, ctx)}</div>`;
}

const field = (d, v) => {
  const val = v == null ? "" : String(v);
  const kind = d.kind === "text" ? `type="text" maxlength="300"` : `type="text" inputmode="decimal" maxlength="12"`;
  return `<label class="dm-field"><span>${esc(d.label)}</span><input ${kind} name="${d.key}" value="${esc(val)}" data-answer title="${esc(d.q)}"></label>`;
};
const whoField = (p, v) => `<label class="dm-field"><span>${esc(p.label)}</span><input type="text" maxlength="${p.max}" name="${p.key}" value="${esc(v ?? "")}" data-who></label>`;

/** Hagen's window: the steps, the clock, the next line, who it is for, the discovery fields, and the figures' source. */
export function presenterStrip(pos, ctx) {
  const b = BEATS[pos] ?? BEATS[0];
  const steps = STEPS.map((s, i) => `<li class="dm-step${i === b.step ? " is-here" : ""}${i < b.step ? " is-done" : ""}"${i === b.step ? ' aria-current="step"' : ""}>`
    + `<span class="mono-n">${i + 1}</span>${esc(s.title)}${s.beats.length > 1 && i === b.step ? ` <span class="dm-beat">${b.beat + 1} of ${s.beats.length}</span>` : ""}</li>`).join("");
  const f = ctx.figures;
  const source = f ? (f.own ? "Their own file: the accounts on screen are theirs."
    : `No file from them: the accounts on screen are the sample's, an invented ${f.is ?? "distributor"}.`) : "No file yet.";
  return `<aside class="dm-strip" aria-label="Presenter">`
    + `<p class="ow-tag">DEMO · ${esc(whoOf(ctx))}${ctx.view.sample?.city ? ` · ${esc(ctx.view.sample.city)}` : ""}</p>`
    + `<ol class="dm-steps">${steps}</ol>`
    + `<p class="dm-left" data-left>${esc(ctx.left ?? "")}</p>`
    + `<p class="ow-tag">SAY</p><p class="dm-say" data-say>${esc(sayFor(pos, ctx.answers, f, ctx.who ?? {}))}</p>`
    + `<div class="dm-nav"><button type="button" data-step-by="-1"${pos === 0 ? " disabled" : ""}>← Back</button><button type="button" data-step-by="1"${pos === BEATS.length - 1 ? " disabled" : ""}>Next →</button></div>`
    + (ctx.askWho ? `<form class="dm-form" data-prospect autocomplete="off"><p class="ow-tag">WHO IT'S FOR</p>${PROSPECT.map((p) => whoField(p, ctx.who?.[p.key])).join("")}</form>` : "")
    + `<form class="dm-form" data-discovery autocomplete="off"><p class="ow-tag">DISCOVERY</p>${DISCOVERY.map((d) => field(d, ctx.answers?.[d.key])).join("")}`
    + (ctx.canSave ? `<button type="button" data-save-answers>Save the answers</button><p class="dm-small" role="status" aria-live="polite" data-saved>${esc(ctx.saved ?? "")}</p>` : "")
    + `<button type="button" data-clear>Start over</button></form>`
    + `<p class="dm-small">${esc(source)}</p><p class="dm-small dm-keys">→ next · ← back · F full screen, in the demo window</p></aside>`;
}

/** The minutes left in a step, as the strip says them. */
export function leftSay(pos, startedAt, now = Date.now()) {
  const s = STEPS[(BEATS[pos] ?? BEATS[0]).step];
  if (s.minutes == null) return "One line.";
  const ms = s.minutes * 60000 - (now - (startedAt ?? now));
  return ms > 0 ? `${Math.ceil(ms / 60000)} min left` : `${Math.ceil(-ms / 60000) || 1} min over`;
}
