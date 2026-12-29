/**
 * A change to a piece of software, said in a few words (docs/build/SOFTWARE.md): "add who it's for", "call it finished instead of done",
 * "Sam runs the presses", "show it by week". Read against the software itself, so a word means the step, the thing or the machine it has.
 *
 *   readChange(spec, words, { rows, places, today, people })
 *       { spec, does: [what will change, in words], moves: [what was entered that moves along] }   nothing is kept by it
 *       { say, asked }                                       not one it can make; asked: kept as something they asked for
 *   applyChanges(spec, [words], ctx)      the same, one after another, on a draft; each is said in spec.changed
 *
 * Nothing entered is ever lost by one: a step renamed takes its things along, and something no longer shown is still kept.
 * Pure: no clock, no storage, no network, no AI.
 */
import { cap, one, runDaysIn, several } from "./compose_words.js";
import { finish } from "./compose.js";
import { fold, kindId } from "./ontology.js";
import { typeFromName } from "./own_kind.js";

const T = "text", N = "number", D = "date";
const copy = (x) => JSON.parse(JSON.stringify(x));
const clean = (s) => String(s ?? "").replace(/^["'“”]+|["'“”.,!?]+$/g, "").replace(/^(?:the|a|an|its|their|our|my) /i, "").trim();
const label = (p) => p.replace(/_usd$/, "").replace(/_/g, " ");

/** What each part said in words is, as lib/compose.js keeps it. */
const ADDS = [
  [/^(?:who (?:it|they|each one)(?:'s|'re| is| are) for|who for|customers?|clients?|(?:the )?customer(?:'s)?(?: name)?|whose (?:it|order|job) (?:it )?is)$/, "customer", ["customer", T, null, "the customer it is for", { to: "customer", says: "is for", back: "has" }]],
  [/^(?:suppliers?|vendors?|who (?:it|we) (?:came|bought it|got it|come|comes) from)$/, "supplier", ["supplier", T, null, "the supplier it is with or came from", { to: "supplier", says: "is with", back: "has" }]],
  [/^(?:item|part|product|sku|which (?:item|part|product)|what (?:item|part|product)(?: it is)?|part number)$/, "item", ["item", T, null, "the item it is about", { to: "item", says: "is about", back: "has" }]],
  [/^(?:who(?:'s| is)? (?:on it|doing it|does it|working on it|responsible|assigned|it's with|it is with|handling it|looks after (?:it|them|each(?: one)?)|takes care of (?:it|them)|runs (?:it|them)|drives(?: it| them| each(?: one)?)?|delivers(?: it| them)?|does (?:it|them|each(?: one)?)|made it|has (?:them|each(?: one)?)|(?:is )?in charge)|who|person|driver|worker|operator|assigned to|who has it)$/, "who", ["who", T, null, "who is on it"]],
  [/^(?:due(?: date| day)?|deadline|when it(?:'s| is) (?:due|needed)|due by)$/, "due", ["due", D, null, "the day it has to be done"]],
  [/^(?:notes?|comments?)$/, "notes", ["notes", T, null, "anything worth writing down"]],
  [/^(?:price|what we charged?|what (?:it's|it is) worth)$/, "price", ["price_usd", N, "$", "what the customer pays for it"]],
  [/^(?:hours|how long it takes|how many hours|labor)$/, "hours", ["hours", N, "hours", "how many hours of work it takes"]],
  [/^(?:where(?: it is| it's kept| it lives)?|location|place)$/, "where", ["where", T, null, "where it is"]],
  [/^(?:how many|quantity|qty|count)$/, "qty", ["how_many", N, "units", "how many"]],
  [/^(?:who signed(?: for it)?|signature|sign ?off)$/, "sign", ["signed_by", T, null, "who signed for it"]],
  [/^(?:why|reason)$/, "why", ["why", T, null, "why it happened"]],
];
const STEPLIKE = /^(?:waiting|on hold|needs?|ready|out|in|at|being|not|sent|back|awaiting|under|half|almost|partly|fully)\b|(?:ed|ing)$|\b(?:hold|review|inspection)$/i;
const NUMBER = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fourteen: 14, thirty: 30, sixty: 60, ninety: 90 };
const num = (s) => NUMBER[s] ?? Number(s);
const LEAD = /^(?:please |can you |could you |can we |i want to |i'd like to |we should |let's |just |also )+/;

export function readChange(given, words, { rows = [], places = [], people = [] } = {}) {
  const raw = String(words ?? "").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim().replace(/[.!]+$/, ""), t = raw.toLowerCase().replace(LEAD, "").trim();
  /** The same words as they were typed, capitals and all. */
  const typed = (s) => { const i = raw.toLowerCase().lastIndexOf(s); return i < 0 ? s : raw.slice(i, i + s.length); };
  const spec = copy(given), r = spec.has, main = spec.kinds[0].def, place = spec.kinds.find((k) => k.is === "place"), n = rows.length;
  const choices = () => main.properties[r.state]?.choices ?? [], many = spec.many, a = spec.one;
  const done = (does, moves = []) => ({ spec: finish(spec), does: [].concat(does), moves }), no = (say) => ({ say }), ask = (say) => ({ say: `${say} I've kept it as something you asked for.`, asked: true });
  if (!t) return no("Say what to change, such as: add who it's for.");
  const stepNamed = (w) => { const x = fold(clean(w)); return choices().find((c) => fold(c) === x) ?? (x.length > 2 ? choices().find((c) => fold(c).split(" ").includes(x)) : null) ?? null; };
  const is = (w, ...xs) => xs.filter(Boolean).some((x) => fold(one(clean(w))) === fold(one(x)));

  const addPart = (role, [p, type, unit, means, link]) => {
    if (r[role] && !spec.hide?.includes(r[role])) return no(`It keeps ${label(r[role])} already.`);
    if (!Object.hasOwn(main.properties, p)) { main.properties[p] = { type, ...(unit ? { unit } : {}), means }; main.order = [...main.order, p]; if (link && !main.links.some((l) => l.by === p)) main.links.push({ by: p, ...link }); }
    if (role === "who") spec.labels = { ...(spec.labels ?? {}), [p]: spec.sort === "DROP" ? "Driver" : spec.sort === "PAPER" ? "Looked after by" : "Who" };
    r[role] = p; spec.hide = (spec.hide ?? []).filter((x) => x !== p);
    if (role === "who") return done(`Each ${a} will also say ${spec.sort === "DROP" ? "who drives it" : spec.sort === "PAPER" ? "who looks after it" : "who is on it"}.${n ? ` It is empty on the ${n} already here.` : ""}`);
    return done(`Each ${a} will also have ${/s$|_by$|^(?:who|how|what|why|where)/.test(p) ? "" : /^[aeiou]/.test(p) ? "an " : "a "}${label(p)}${link ? `, matched to your ${link.to}s` : ""}.${n ? ` It is empty on the ${n} already here.` : ""}`);
  };
  const addStep = (w, after = null) => {
    const name = cap(clean(w)).slice(0, 40);
    if (!r.state) { main.properties.state = { type: T, choices: ["To do", name, "Done"], means: "how far along it is" }; main.order = [...main.order, "state"]; r.state = "state"; spec.done = ["Done"]; return done(`Each ${a} will go through To do, ${name} and Done.`); }
    if (choices().some((c) => fold(c) === fold(name))) return no(`${name} is a step already.`);
    if (choices().length >= 12) return no("That is as many steps as a board can show.");
    const all = [...choices()], end = all.findIndex((c) => spec.done.includes(c)), i = after ? all.indexOf(after) + 1 : end < 1 ? all.length : end;
    all.splice(i, 0, name); main.properties[r.state].choices = all;
    if (/\b(?:hold|waiting|stuck|broken|needs?|down)\b/i.test(name)) spec.bad = [...spec.bad, name];
    return done(`${name} becomes a step, after ${all[i - 1]}.`);
  };
  const renameStep = (from, to) => {
    const name = cap(clean(to)).slice(0, 40), on = rows.filter((x) => fold(x?.[r.state]) === fold(from)).length;
    if (choices().some((c) => c !== from && fold(c) === fold(name))) return no(`${name} is a step already.`);
    main.properties[r.state].choices = choices().map((c) => (c === from ? name : c));
    spec.done = spec.done.map((d) => (d === from ? name : d)); spec.bad = spec.bad.map((d) => (d === from ? name : d));
    if (spec.stamps[from]) { spec.stamps[name] = spec.stamps[from]; delete spec.stamps[from]; }
    return done(`${from} will be called ${name}.${on ? ` The ${on} there now ${on === 1 ? "goes" : "go"} along.` : ""}`, [{ op: "choice", p: r.state, from, to: name }]);
  };
  const rename = (from, to) => {
    const step = r.state ? stepNamed(from) : null;
    if (step) return renameStep(step, typed(to));
    if (is(from, a, many)) { spec.one = one(clean(to)); spec.many = several(spec.one); return done(`They will be called ${spec.many} here.`); }
    if (/^(?:it|this|the app|the software)$/.test(from) || is(from, spec.name)) { spec.name = cap(clean(typed(to))).slice(0, 60); return done(`It will be called ${spec.name}.`); }
    const p = main.order.find((x) => fold(label(x)) === fold(clean(from)));
    if (!p) return no(`I don't see "${clean(from)}" on it.`);
    spec.labels = { ...(spec.labels ?? {}), [p]: cap(clean(typed(to))).slice(0, 40) };
    return done(`${cap(label(p))} will be called ${spec.labels[p]}.`);
  };
  let m;

  // ── a name changed ──
  if ((m = /^(?:call|name|label|say) (?:it |them |that |this )?(.+?),? (?:instead of|not|rather than) (.+)$/.exec(t))) return rename(m[2], m[1]);
  if ((m = /^(?:rename|change) (.+?) (?:to|as|into) (.+)$/.exec(t))) return rename(m[1], m[2]);
  if ((m = /^(?:call|name) (it|this|the software|the app) (.+)$/.exec(t))) return rename("it", m[2]);
  if ((m = /^call (.+?) (?:"(.+)"|(\S+))$/.exec(t)) && !/^them$/.test(m[1])) return rename(m[1], m[2] ?? m[3]);
  if ((m = /^call them (.+)$/.exec(t))) return rename(many, m[1]);

  // ── how it is shown ──
  const shows = /\b(?:show|see|view|look|lay|open|calendar|plan|go|make|put|have|display|start|first|as)\b/.test(t) && !/\badd\b/.test(t);
  if (shows && (m = /\b(?:by (?:the )?|a |one )(day|week|month)\b(?! (?:before|ahead|early|after))|\b(weekly|monthly|daily)\b/.exec(t))) {
    const span = /month/.test(m[1] ?? m[2]) ? "month" : "week", can = spec.screens.find((s) => ["lanes", "calendar"].includes(s.draws));
    if (!can) return no(`Nothing on a ${a} says a day yet. Add a due date first.`);
    spec.span = span; spec.first = can.id;
    return done(`It will open on ${can.name.toLowerCase()}, a ${span} at a time.`);
  }
  if (shows && (m = /\b(board|calendar|list|table|plan)\b/.exec(t))) {
    const s = spec.screens.find((x) => x.draws === { board: "board", calendar: "calendar", list: "rows", table: "rows", plan: "lanes" }[m[1]]);
    if (s) { spec.first = s.id; return done(`It will open on ${s.name.toLowerCase()}.`); }
    if (m[1] === "calendar") return no(`Nothing on a ${a} says a day yet. Add a due date first.`);
  }

  // ── the figures the sums need ──
  const runs = "day_hours" in spec.figures ? runDaysIn(words, spec.figures.run_days) : null;
  if (runs) { const D = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], on = [...runs.filter(Boolean), ...runs.filter((d) => !d)]; spec.figures.run_days = runs; return done(`Work will run ${on.map((d) => D[d]).join(", ").replace(/, ([^,]+)$/, " and $1")}.`); }
  if ("day_hours" in spec.figures && (m = /\b(\d{1,2}(?:\.\d)?) ?(?:hours?|hrs?)\b (?:a|per|each) (?:day|shift)/.exec(t))) {
    const h = Number(m[1]);
    if (!(h > 0 && h <= 24)) return no("A day has 24 hours.");
    const some = place ? places.filter((x) => fold(t).includes(fold(x?.[place.def.key]))) : [], on = some.length ? some : places;
    if (!some.length) spec.figures.day_hours = h;
    return done(`${some.length ? some.map((x) => x[place.def.key]).join(" and ") : `Each ${place?.one ?? "person"}`} will have ${h} hours a day.`, place && on.length ? [{ op: "fill", of: place.id, key: place.def.key, keys: on.map((x) => fold(x[place.def.key])), p: "hours_a_day", v: h }] : []);
  }
  if ((m = /\b(?:hour|hr)\b.{0,30}?\$ ?(\d+(?:\.\d+)?)|\$ ?(\d+(?:\.\d+)?)\b.{0,20}\b(?:an|per|a|each) (?:shop )?(?:hour|hr)\b/.exec(t))) {
    if (!("hour_usd" in spec.figures)) return ask("Nothing here is worked out from what an hour costs.");
    spec.figures.hour_usd = Number(m[1] ?? m[2]);
    return done(`An hour will count as $${spec.figures.hour_usd}.`);
  }

  if ("hour_usd" in spec.figures && (m = /\b(?:an?|each|every|per|one) (?:shop )?(?:hour|hr)\b.{0,30}?\b(\d+(?:\.\d+)?)\b|^(?:our |the |we )?(?:shop )?(?:rate|hourly (?:cost|rate)|labor)\b.{0,20}?\b(\d+(?:\.\d+)?)\b|\b(\d+(?:\.\d+)?)(?: dollars| bucks)? (?:an|per|a) (?:hour|hr)\b/.exec(t))) {
    spec.figures.hour_usd = Number(m[1] ?? m[2] ?? m[3]);
    return done(`An hour will count as $${spec.figures.hour_usd}.`);
  }

  // ── one more machine, truck or crew ──
  const more = place ? new RegExp(`^(?:add|put in|we (?:have|got|just got|bought|just bought)|there(?:'s| is)) (?:an?(?:other)? |one more |the |our )*(?:new )?(?:${place.one}|${place.one.split(" ").at(-1)})\\b[ :,]*(?:(?:called|named|is) )?(.*)$`).exec(t) : null;
  if (more && !/^(?:it|each|every|which|for|on|to|when|that|who|name|number|step|stage|state|column)\b/.test(more[1])) {
    const names = places.length ? places.map((x) => String(x?.[place.def.key] ?? "")) : spec.places ?? [], rest = more[1] ? cap(clean(typed(more[1]))).slice(0, 60) : "", nums = names.map((x) => /^(.*?)(\d+)$/.exec(x)).filter(Boolean);
    const called = !rest ? (nums.length ? `${nums[0][1]}${Math.max(...nums.map((x) => Number(x[2]))) + 1}` : null) : /^\d{1,3}$/.test(rest) && nums.length ? `${nums[0][1]}${rest}` : rest;
    if (!called) return no(`Say what it is called, such as: add a ${place.one} called Big Bertha.`);
    if (names.some((x) => fold(x) === fold(called))) return no(`There is already a ${place.one} called ${called}.`);
    spec.places = [...names, called];
    if (!rest) delete spec.guessed;   // one more of what is there: what is there is theirs
    return done(`${called} will be one of your ${place.many}.`, [{ op: "place", of: place.id, key: place.def.key, v: called }]);
  }

  // ── when it speaks up ──
  if ((m = /\b(\d+|[a-z]+) (day|week)s? (?:before|ahead|early|in advance|out)\b/.exec(t) ?? /\b(?:after|over|past) (\d+|[a-z]+) (day|week)s?\b/.exec(t) ?? /\b(\d+|[a-z]+) (day|week)s? after\b/.exec(t)) && num(m[1]) > 0) {
    const d = num(m[1]) * (m[2] === "week" ? 7 : 1), ahead = /before|ahead|early|advance|out$/.test(m[0]), role = (ahead ? ["expires", "next", "due"] : ["sent", "asked", "reported"]).find((x) => r[x]);
    if (!role || d > 365) return no(ahead ? `Nothing on a ${a} says a day to count back from.` : "Nothing here counts days like that.");
    spec.lead = { ...(spec.lead ?? {}), [role]: d };
    return done(`It will say so ${d} ${d === 1 ? "day" : "days"} ${ahead ? "before" : "after"}.${/\b(?:text|e-?mail|call|message)\b/.test(t) ? " It shows on Today. It doesn't text or email." : ""}`);
  }

  // ── somebody on it: "Sam runs the presses" ──
  if ((m = /^([a-z][a-z'-]+(?: [a-z][a-z'-]+)?) (?:runs?|does|handles|is on|works on|works|looks after|takes care of|is in charge of|drives|has) (?:all )?(?:the |our |all )?(.+)$/.exec(t)) && !/^(?:who|what|it|they|we|i|you|each|every|which|nobody|somebody|add|show|see|know|keep|track|put|write|note|include|say|call|make|let|need|an?|the|our|one|when|where|how|why)\b|\b(?:who|what|which|hour|day)$/.test(m[1])) {
    const name = typed(m[1]).replace(/(^| )[a-z]/g, (c) => c.toUpperCase()), on = clean(m[2]), known = people.find((p) => fold(p.name ?? "").split(" ")[0] === fold(name).split(" ")[0]);
    const seen = known ? ` ${known.name} can open it when they sign in.` : ` Add ${name} under Your people so they can open it.`;
    if (place) {
      const hit = places.filter((x) => fold(x?.[place.def.key]) === fold(on));
      if (hit.length || is(on, place.one)) {
        const those = hit.length ? hit : places, p = "run_by";
        if (!Object.hasOwn(place.def.properties, p)) { place.def.properties[p] = { type: T, means: "who runs it" }; place.def.order = [...place.def.order, p]; }
        return done(`${name} will be the one who runs ${hit.length ? hit.map((x) => x[place.def.key]).join(" and ") : `the ${place.many}`}.${seen}`, those.length ? [{ op: "fill", of: place.id, key: place.def.key, keys: those.map((x) => fold(x[place.def.key])), p, v: name }] : []);
      }
    }
    if (is(on, a, many, spec.name) || /^(?:it|this|these|them)$/.test(on)) {
      if (!r.who) addPart("who", ["who", T, null, "who is on it"]);
      const open = rows.filter((x) => !x?.[r.who] && !spec.done.includes(x?.[r.state]));
      return done(`${name} will be on every open ${a} nobody has.${seen}`, open.length ? [{ op: "fill", of: spec.of, key: main.key, keys: open.map((x) => fold(x[main.key])), p: r.who, v: name }] : []);
    }
    return no(`I don't see "${on}" on it.`);
  }

  // ── something not wanted ──
  if ((m = /^(?:take (?:off|out|away)|take(?= .+ (?:off|out|away)$)|remove|drop|hide|get rid of|lose|delete|we don't (?:need|use|want)|i don't (?:need|use|want)|no need for|don't show|stop showing) (.+)$/.exec(t))) {
    const what = clean(m[1].replace(/ (?:out|off|away)$/, "")).replace(/ (?:step|column|box)$/, ""), step = r.state ? choices().find((c) => fold(c) === fold(what)) : null;
    if (step) {
      const on = rows.filter((x) => fold(x?.[r.state]) === fold(step)).length;
      if (on) return no(`${on} ${on === 1 ? `${a} is` : `${many} are`} on ${step}. Move ${on === 1 ? "it" : "them"} first.`);
      if (choices().length < 3) return no("It needs at least two steps.");
      main.properties[r.state].choices = choices().filter((c) => c !== step); spec.done = spec.done.filter((c) => c !== step); spec.bad = spec.bad.filter((c) => c !== step); delete spec.stamps[step];
      return done(`${step} is no longer a step.`);
    }
    const role = ADDS.find(([re]) => re.test(what))?.[1], p = main.order.find((x) => x !== main.key && x !== r.state && fold(label(x)) === fold(what)) ?? (role ? r[role] : null);
    if (!p || spec.hide?.includes(p)) return no(`I don't see "${what}" on it.`);
    spec.hide = [...(spec.hide ?? []), p];
    for (const [k, v] of Object.entries(r)) if (v === p) delete r[k];
    for (const [k, v] of Object.entries(spec.stamps)) if (v === p) delete spec.stamps[k];
    return done(`${cap(label(p))} won't show. What was written in it is kept.`);
  }

  if (/^(?:text|e-?mail|call|message|remind|notify|alert|tell) (?:me|us|him|her|them|the|our|my|every|each)\b/.test(t)) return ask("It doesn't send anything to anyone. What needs somebody is on Today.");
  if (/^print\b|\bprint (?:it|them|this|that)\b/.test(t)) return no(`Open All ${many} and press Print. It prints what is on the screen.`);
  // ── something added ──
  // "which die it uses": the die is what is kept
  const whichOne = /^(?:(?:add|i|we|to|also|want|need|like|know|see|show|say|track|keep|and|would) )*(?:which|what) ([a-z]+(?: [a-z]+)?) (?:it|they|each(?: one)?|each \w+) (?:uses?|needs?|has|have|goes? (?:in|on|with)|takes?|is|are|belongs? to)(?: (?:in|on|with))?$/.exec(t);
  if (whichOne && !ADDS.some(([re]) => re.test(whichOne[1])) && !is(whichOne[1], place?.one)) return readChange(given, `add ${whichOne[1]}`, { rows, places, people });
  if ((m = /^(?:add|keep|track|include|put(?: in)?|i need|we need|need|write down|note|show|i want) (?:also )?(.+?)(?: (?:to|on|for|in) (?:it|them|this|each(?: one)?|each \w+|every \w+|the board|the steps))?$/.exec(t))) {
    const whole = clean(t.replace(/^(?:add|keep|track|include|put(?: in)?|i need|we need|need|write down|note|show|i want) (?:also )?/, "")), part = ADDS.find(([re]) => re.test(whole));
    if (part) return addPart(part[1], part[2]);
    const what = clean(m[1].replace(/^(?:also|to see|to know|to keep|to track|to add) /, ""));
    const known = ADDS.find(([re]) => re.test(what)), after = /^(.+?) after (.+)$/.exec(what), at = after && r.state ? stepNamed(after[2]) : null;
    if (known) return addPart(known[1], known[2]);
    const step = /^(?:step|state|stage|status|column)(?: (?:called|for|named))? (.+)$/.exec(what) ?? /^(.+?) as (?:a |another )?(?:step|state|stage|status|column)$/.exec(what) ?? /^(.+?) (?:step|stage|state|column)$/.exec(what);
    if (step) { const q = /^(.+?) after (.+)$/.exec(step[1]); return addStep(typed(clean(q ? q[1] : step[1])), q ? stepNamed(q[2]) : null); }
    if (at) return addStep(typed(clean(after[1])), at);
    if (/\b(?:photos?|pictures?|barcodes?|bar codes?|scan\w*|maps?|gps)\b/.test(what)) return ask(`It can't keep ${what} yet.`);
    if (/\b(?:e-?mails?|texts?|alerts?|remind\w*|notif\w*)\b/.test(what)) return ask("It doesn't send anything to anyone. What needs somebody is on Today.");
    if (r.state && STEPLIKE.test(what) && !typeFromName(what) && !/\b(?:date|day|number|name|by|cost|price|on)$/.test(what)) return addStep(typed(what));
    if (what.split(" ").length > 4 || /\b(?:when|if|because|so|which|every|that|button)\b/.test(what)) return ask("I can't make that change yet.");
    const p = kindId(what);
    if (!/^[a-z]/.test(p)) return no("Say it in a word or two, such as: add the color.");
    if (Object.hasOwn(main.properties, p)) { if (!spec.hide?.includes(p)) return no(`It keeps ${what} already.`); spec.hide = spec.hide.filter((x) => x !== p); return done(`${cap(what)} will show again, with what was in it.`); }
    const type = typeFromName(what) ?? T, unit = type === N ? (/\b(?:cost|price|fee|rent|deposit|value)\b/.test(what) ? "$" : /\b(hours?|days?|miles?|pounds?|lbs|tons?|gallons?|feet|inches|degrees|percent)\b/.exec(what)?.[1] ?? "units") : null;
    main.properties[p] = { type, ...(unit ? { unit } : {}), means: `its ${what}` }; main.order = [...main.order, p];
    if (/[A-Z]{2}/.test(typed(what))) spec.labels = { ...(spec.labels ?? {}), [p]: cap(typed(what)) };
    return done(`Each ${a} will also have ${/s$|^(?:who|how|what|why|where)\b/.test(what) ? "" : /^[aeiou]/.test(what) ? "an " : "a "}${typed(what)}${type === D ? ", a day" : type === N ? ", a number" : ""}.${n ? ` It is empty on the ${n} already here.` : ""}`);
  }
  if (r.state && (m = /^(.+?) (?:should |needs to |has to |must )?(?:comes?|goes?|be|is) (after|before) (.+)$/.exec(t))) {
    const x = stepNamed(m[1]), y = stepNamed(m[3]);
    if (x && y && x !== y) { const all = choices().filter((c) => c !== x); all.splice(all.indexOf(y) + (m[2] === "after" ? 1 : 0), 0, x); main.properties[r.state].choices = all; return done(`The steps will be ${all.join(", ")}.`); }
  }
  return ask("I couldn't read that as a change to this one.");
}

export function applyChanges(spec, changes, ctx = {}) {
  let now = spec;
  const said = [];
  for (const words of changes) { const c = readChange(now, words, ctx); if (c.spec) { now = c.spec; said.push({ words, does: c.does }); } else said.push({ words, say: c.say }); }
  return { ...now, changed: said };
}
