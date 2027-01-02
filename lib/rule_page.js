/**
 * A rule's own screens (docs/build/RULE_BOOK.md; lib/rule_book.js works them out): the form it is made or changed on, with
 * what it would do on their own files beside it, and the page of one rule, with what it has done and an undo for each.
 *
 *   ruleParams(sp)                   an address's rule: { rule: { id, on, list, edit } }, or {}
 *   ruleScreen(inputs, rule, ctx)    ctx: { me, seat, people, day, href, soft }; soft: what software of theirs keeps, as this person may see it (lib/built/on_map.js)
 *   RULE_DRAW                        the form and the preview, for ruleAnswer(..., { draw })
 *
 * assets/rules.js sends the form. Pure: no clock, no storage, no network.
 */
import { asOfOf } from "./model.js";
import { mapShape } from "./ontology.js";
import { mapOf } from "./own.js";
import { condForm, condTidy, NO_VALUE, OPS, valuesOf, WHEN } from "./shape.js";
import { propSaid } from "./tool.js";
import { OWNER_ID } from "./work.js";
import { quoted } from "./worked_out.js";
import { canUndo, dayShort, fillsOf, formOfRule, FROM, listsFor, MAX_RUN, nameAs, ruleAnswer, ruleNow, ruleSaid, ruleSeal, settable, valueSaid } from "./rule_book.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const n = (x) => Number(x).toLocaleString("en-US");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const label = (p) => cap(propSaid(p));
const options = (pairs, v, blank = null) => (blank == null ? "" : `<option value="">${esc(blank)}</option>`) + pairs.map(([k, s]) => `<option value="${esc(k)}"${String(k) === String(v) ? " selected" : ""}>${esc(s)}</option>`).join("");
const box = (l, inner) => `<label class="ob-in"><span class="ob-in-l">${esc(l)}</span>${inner}</label>`;
const select = (l, name, pairs, v, blank = null) => box(l, `<select name="${name}">${options(pairs, v, blank)}</select>`);
const input = (l, name, v, more = "") => box(l, `<input name="${name}" value="${esc(v)}" autocomplete="off" ${more}>`);
const card = (title, body, more = "") => `<section class="ws-card sh-part"><header class="ws-card-h"><h2 class="ws-label">${esc(title)}</h2>${more}</header><div class="sh-b">${body}</div></section>`;
const WHAT = { tell: "Tell someone on Today", give: "Give it to someone", set: "Set something on it", add: "Add one of your own things" };

export function ruleParams(sp) {
  const id = (sp.get("rule") ?? "").slice(0, 40);
  return id ? { rule: { id, on: (sp.get("on") ?? "").slice(0, 40) || null, list: (sp.get("list") ?? "").slice(0, 60) || null, edit: Boolean(sp.get("edit")) } } : {};
}

/** The box a value is set in: a choice where the property has choices. */
function valueBox(l, name, v, f, choices) {
  if (f?.type === "yes/no") return select(l, name, [["yes", "Yes"], ["no", "No"]], v, "Choose one");
  if (choices) return select(l, name, choices.map((c) => [c, c]), v, "Choose one");
  return input(l, name, v, f?.type === "date" ? 'type="date"' : f?.type === "number" ? 'inputmode="decimal"' : 'maxlength="120"');
}

function form({ form: f, of, kept }, { map, inputs, people, me, was, matches = null, soft = null }) {
  const props = of ? map.propertiesOf(of) : {}, ont = mapOf(inputs, asOfOf(inputs)), lists = new Map();
  const kinds = Object.keys(map.kinds).filter((k) => ont.things(k).length || map.kinds[k].own || f.about === `k:${k}`).sort((a, b) => Boolean(map.kinds[b].own) - Boolean(map.kinds[a].own)), kept_ = listsFor(inputs);
  const older = new Set([...(soft?.copies ?? []), ...(soft?.away ?? [])].filter((c) => !c.newer).map((c) => c.kind)), andList = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
  const about = box("Watch", `<select name="about">${options([], "", "Choose one")}<optgroup label="Everything of one kind">${options(kinds.filter((k) => !older.has(k)).map((k) => [`k:${k}`, map.kinds[k].plural]), f.about)}</optgroup>${kinds.some((k) => older.has(k)) ? `<optgroup label="Older lists, kept in your software now">${options(kinds.filter((k) => older.has(k)).map((k) => [`k:${k}`, `${map.kinds[k].plural}, the older list`]), f.about)}</optgroup>` : ""}${kept_.length ? `<optgroup label="One of your lists">${options(kept_.map((o) => [`l:${o.name}`, quoted(o)]), f.about)}</optgroup>` : ""}</select>`);
  const all = Object.keys(props).map((p) => [p, label(p)]);
  // a list their software keeps is watched by that software: said here, with the way to it, so nobody looks for it in the box above or settles for the older one
  const kept_in = [...Map.groupBy((soft?.kinds ?? []).filter((k) => soft.pieces?.some((p) => p.id === k.piece)), (k) => k.piece)].map(([id, ks]) => { const p = soft.pieces.find((x) => x.id === id); return `<p class="ob-why">${esc(andList(ks.map((k) => k.plural)))} ${ks.length === 1 && !/s$/i.test(ks[0].plural) ? "is" : "are"} kept in ${esc(p.name)}, which sets its own reminders and rules. <a href="${esc(`#business?${new URLSearchParams({ piece: id })}`)}">Open ${esc(p.name)}</a> and press Ask for a change.</p>`; }).join("");
  const words = (p) => { const id = `ru-v-${p}`; if (!lists.has(id)) lists.set(id, `<datalist id="${id}">${valuesOf(ont, of, p).map((v) => `<option value="${esc(v)}"></option>`).join("")}</datalist>`); return id; };
  const cond = (c) => {
    const t = props[c.p]?.type, needs = t && !NO_VALUE.has(c.op), day = t === "date" && c.when === "day";
    return `<li class="sh-row" data-sh-row="where">${select("What", "p", all, c.p, "Choose one")}${t ? select("How", "op", OPS[t], c.op) : ""}${needs && t === "date" ? select("Counted as", "when", WHEN, c.when) : ""}`
      + (needs ? input(t === "date" ? (day ? "The day" : "How many days") : "Value", "v", c.v, day ? 'type="date"' : t === "text" ? `list="${words(c.p)}"` : 'inputmode="decimal"') : "")
      + `<div class="sh-end"><button type="button" class="yr-gap-x" data-sh-less aria-label="Take off this condition">Take off</button></div></li>`;
  };
  const when = `${about}${kept_in}${kept ? `<p class="ob-why">Each time something new comes onto ${esc(quoted(kept))}.</p>` : of ? `<ul class="sh-rows" data-sh-rows="where">${f.where.map(cond).join("")}</ul>${f.where.length ? "" : `<p class="ob-why">Every new ${esc(map.kinds[of].name.toLowerCase())}, until you add a condition.</p>`}<button type="button" class="ws-btn sh-add" data-sh-more="where">Add a condition</button>` : ""}`;
  const who = [[me.id, "You"], ...(me.id === OWNER_ID ? [] : [[OWNER_ID, "The owner"]]), ...(people ?? []).filter((p) => p.id !== me.id).map((p) => [p.id, p.name])];
  let does = select("What it does", "what", f.can.map((w) => [w, WHAT[w]]), f.what);
  if (f.what === "tell") does += select("Tell", "who", who, f.who, "Choose who");
  if (f.what === "give") does += select("Give it to", "who", who, f.who, "Choose who") + input("Due in how many days (or leave it empty)", "days", f.days, 'inputmode="numeric" maxlength="3"') + (people?.length ? "" : `<p class="ob-why">Nobody else is on your people yet. Add them in Settings.</p>`) + (kept || !of ? "" : `<p class="ob-why">These become a list in Hubris, so whoever gets one has a place to open it.</p>`);
  if (f.what === "set") does += select("Set", "property", settable(map, of).map((p) => [p, label(p)]), f.property, "Choose one") + (f.property ? valueBox("To", "value", f.value, props[f.property], map.kinds[of].choices?.[f.property]) : "");
  if (f.what === "add") {
    does += select("Add", "kind", kinds.filter((k) => map.kinds[k].own).map((k) => [k, map.kinds[k].name]), f.kind, "Choose one");
    const def = map.kinds[f.kind];
    if (def) does += Object.entries(f.fill).map(([p, x]) => {
      const { ways, like } = fillsOf(map, f.kind, p, of), said = FROM.filter(([w]) => ways.includes(w));
      return `<div class="ru-fill" data-rule-fill="${esc(p)}">${select(label(p), "from", said, x.from)}${x.from === "text" ? valueBox("Which is", "v", x.v, def.fields[p], def.choices?.[p]) : x.from === "both" ? input("My words", "v", x.v, 'maxlength="200"') : x.from === "days" ? input("How many days", "v", x.v, 'inputmode="numeric" maxlength="3"') : x.from === "prop" ? select("From", "v", like.map((q) => [q, label(q)]), x.v, "Choose one") : ""}</div>`;
    }).join("");
  }
  const tick = matches ? `<label class="fs-tick"><input type="checkbox" name="now"${f.now ? " checked" : ""}> Also do it for the ${n(matches)} that ${matches === 1 ? "matches" : "match"} now</label>` : "";
  return card("When", when) + card("Then", does) + card("What to call it", input("Its name (or leave it to me)", "name", f.name, 'maxlength="60"') + tick)
    + `<template data-sh-blank="where">${of ? cond(condTidy({}, props)) : ""}</template>${[...lists.values()].join("")}`
    + `<div class="sh-save"><p class="ow-note" role="status" aria-live="polite" data-rule-said></p><div class="ws-actions"><button type="submit" class="ws-btn ws-btn-1">${was ? "Keep these changes" : "Switch it on"}</button><button type="button" class="ws-btn sh-see" data-sh-see>See it</button></div></div>`;
}

/** What one thing met, in a line. test: before it has happened. */
function lineSaid(l, map, test = false) {
  if (l.as === "left") return `${l.title} ${l.why}`.replace(/ :/g, ":");
  if (l.as === "told") return l.title;
  if (l.as === "given") return `${l.title} ${test ? "goes" : "went"} to ${l.who_name}${l.due ? `, due ${dayShort(l.due)}` : ""}`;
  if (l.as === "added") return `${test ? "Adds" : "Added"} ${l.name}`;
  const f = map.kinds[l.kind]?.fields?.[l.property];
  return `${l.title}: ${propSaid(l.property)} ${test ? "becomes" : "set to"} ${valueSaid(l.to, f)}${l.was == null ? "" : `, was ${valueSaid(l.was, f)}`}`;
}

const SHOWN = 6;
function preview({ rule, map, m, all, own, back, me, ont }) {
  const things = m.things ?? [], factOf = (t) => (own?.where ?? rule.where).map((w) => [w.property, t.x[w.property]]).filter(([, v]) => v != null && typeof v !== "boolean").slice(0, 2).map(([p, v]) => `${propSaid(p)} ${valueSaid(v, ont.propertiesOf(t.kind)[p])}`).join(", ");
  const lines = (all?.lines ?? []).slice(0, SHOWN), left = (all?.lines ?? []).filter((l) => l.as === "left").length;
  const facts = new Map(things.map((t) => [t.id, factOf(t)]));
  const now = m.wait ? `<p class="ob-why">${esc(m.wait)}</p>` : !things.length ? '<p class="ob-why">Nothing matches on your files today. It waits for the first one.</p>'
    : `<ul class="wo-l ru-l">${lines.map((l) => `<li><span>${esc(l.as === "given" ? l.title : lineSaid(l, map, true))}</span>${facts.get(l.id) ? `<span class="wo-by">${esc(facts.get(l.id))}</span>` : ""}</li>`).join("")}</ul>${things.length > lines.length ? `<p class="ob-why">And ${n(things.length - lines.length)} more.</p>` : ""}`
      + `<p class="ob-why">These count as seen when you switch it on, and are left as they are, unless you tick the box to do them too.${left ? ` ${n(left)} would be left alone either way.` : ""}${things.length > MAX_RUN ? ` It does ${n(MAX_RUN)} at a time, and the rest within the hours after.` : ""}</p>`;
  const most = Math.max(1, ...(back.weeks ?? []).map((w) => w.n));
  const then = back.none ? `<p class="ob-why">${esc(back.none)}</p>` : `<p class="ru-big">${back.total === 1 ? "Once" : `${n(back.total)} times`}</p><p class="ob-why">Over the ${n(back.days)} days to ${esc(dayShort(back.weeks.at(-1).to))}, going by what your files said at the end of each ${back.step === 7 ? "week" : `${back.step} days`}.</p>`
    + (back.total ? `<ol class="ru-weeks" aria-label="How many, ${back.step === 7 ? "week by week" : "over time"}">${back.weeks.map((w) => `<li><span class="ru-bar" style="height:${Math.round((w.n / most) * 48)}px"></span><b>${n(w.n)}</b><span class="ru-d">${esc(dayShort(w.to))}</span></li>`).join("")}</ol>` : "");
  return `<p class="ru-said">${esc(own ? ruleSaid({ ...rule, list: null, where: own.where ?? [] }, map, me) : ruleSaid(rule, map, me))}</p>${card("It would have happened", then)}${card(`Matches now · ${n(things.length)}`, now)}<p class="ob-why ru-foot">It runs when a new file comes in, when something is entered here, and every hour. Each one is done once. It never sends or charges anything.</p>`;
}
export const RULE_DRAW = { form, preview };

/** One rule: what it does, on or off, and what it has done. */
function rulePage(inputs, id, { me, day, people, href }) {
  const v = ruleNow(inputs, id, { me, today: day, people });
  if (!v) return '<h1 class="ow-greeting">That rule isn\'t here any more.</h1>';
  const { r, map } = v, button = (what, words, main = "") => `<button type="button" class="ws-btn${main}" data-rule-do="${what}">${words}</button>`;
  const state = v.why || v.stops ? `<span class="ws-state wo-late">Stopped</span>` : `<span class="ws-state${r.on ? " wo-done" : ""}">${r.on ? "On" : "Off"}</span>`;
  const why = v.why ?? v.stops ?? v.waits;
  const list = r.list ? `<p class="ow-note"><a href="${esc(href({ tool: r.list.name }))}">Open ${esc(v.list)}</a></p>` : "";
  const one = (l) => `<li><span>${esc(l.as === "added" ? `${lineSaid(l, map)}, for ${l.title}` : lineSaid(l, map))}</span>${l.undone ? ' <span class="ws-state">Undone</span>' : canUndo(l) ? ` <button type="button" class="yr-gap-x" data-rule-undo="${l.no}" aria-label="${esc(`${l.as === "told" ? "Take off Today" : "Undo"}: ${l.title}`)}">${l.as === "told" ? "Take off Today" : "Undo"}</button>` : ""}</li>`;
  const runs = v.runs.map((x) => { const can = x.lines.filter(canUndo).length, first = x.lines.slice(0, 12), rest = x.lines.slice(12); return `<li class="ru-run"><div class="ru-run-h"><p class="ws-label">${esc(x.day)}</p>${can > 1 ? `<button type="button" class="ws-btn" data-rule-run="${esc(x.at)}">Undo all ${n(can)}</button>` : ""}</div><ul class="wo-l ru-l">${first.map(one).join("")}</ul>${rest.length ? `<details><summary>${n(rest.length)} more</summary><ul class="wo-l ru-l">${rest.map(one).join("")}</ul></details>` : ""}</li>`; }).join("");
  return `<h1 class="ow-greeting">${esc(v.name)}</h1><p class="ow-line">${esc(v.said)}</p><div class="ru-one" data-rule="${esc(r.id)}">`
    + card("How it stands", `<p class="wo-by">${state}${why ? ` ${esc(why)}` : v.matches == null ? "" : ` ${n(v.matches)} ${v.matches === 1 ? "matches" : "match"} now.`}${r.more ? ` ${n(r.more)} still to do, within the hour.` : ""}</p>${r.reset ? `<p class="ob-why">Its list was changed on ${esc(dayShort(r.reset))}. What was on it then counts as seen.</p>` : ""}<div class="ws-actions">${r.on ? button("off", "Switch it off") : button("on", "Switch it on", " ws-btn-1")}<a class="ws-btn" href="${esc(href({ rule: r.id, edit: 1 }))}">Change it</a>${button("drop", "Take it out")}</div><p class="ow-note" role="status" aria-live="polite" data-rule-said tabindex="-1"></p>${list}`)
    + card(`What it has done · ${n(r.total ?? 0)}`, runs ? `<ul class="ru-runs">${runs}</ul>${(r.total ?? 0) > (r.did ?? []).length ? `<p class="ob-why">The last ${n(r.did.length)} are here.</p>` : ""}` : '<p class="ob-why">Nothing yet. It starts with the next new one.</p>') + "</div>";
}

export function ruleScreen(inputs, { id, on, list, edit }, { me, seat, people = null, day, href, soft = null }) {
  const page = (body) => `<section class="ob ob-built sh ru" data-room-body="business"><p class="om-back"><a href="#built">← Back to Hubris</a></p>${body}</section>`;
  if (!asOfOf(inputs)) return page('<h1 class="ow-greeting">Rules</h1><p class="ow-line">Rules open once your invoices are in.</p>');
  if (id !== "new" && !edit) return page(rulePage(inputs, id, { me, day, people, href }));
  const map = mapShape(inputs.setup), was = id === "new" ? null : (inputs.setup?.rules ?? []).find((r) => r?.id === id);
  if (id !== "new" && !was) return page('<h1 class="ow-greeting">That rule isn\'t here any more.</h1>');
  const start = was ? formOfRule(was, condForm, map) : { about: list ? `l:${list}` : on ? `k:${on}` : "", what: list ? "give" : "tell" };
  const r = ruleAnswer(inputs, { do: "look", ...(was ? { id, seal: ruleSeal(was) } : {}), form: start }, { at: `${day}T12:00:00.000Z`, today: day, me, seat, people, soft, draw: RULE_DRAW });
  return page(`<h1 class="ow-greeting">${was ? `Change ${esc(nameAs(was, inputs))}` : "Add a rule"}</h1><p class="ow-line">Say when, and what then. See what it would do on your own files before you switch it on.</p>`
    + `<div class="sh-cols"><form class="sh-form" data-rule-form${was ? ` data-id="${esc(id)}" data-seal="${esc(ruleSeal(was))}"` : ""}>${r.form ?? ""}</form><div class="sh-preview" data-rule-preview tabindex="-1">${r.preview ?? `<p class="ws-empty">${esc(r.say ?? "")}</p>`}</div></div>`);
}
