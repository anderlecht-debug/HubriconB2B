/**
 * A change to a list said out loud (docs/build/BUILD.md, "Say what to change"): "only over ten percent", "send it to the office", "every
 * Friday". Fixed rules, no model: it moves the controls the list really has (lib/knobs.js) and nothing else, and what it
 * can't do it says in one line.
 *
 *   changeSaid(words, { own, as, knobs, inputs, picks })
 *        own: the list as it stands on the screen; as: what was moved to get it there; knobs: its controls now (lib/knobs.js)
 *     -> { as, heard, missed }   what to move, the whole of it; what was done as one plain sentence; and the part of what they said
 *                           that was not done, or absent
 *        { press, heard }   it asks for a button that is already there: "on", "off" or "undo"
 *        { why }            why not, in one line
 *        {}                 nothing here knows it
 *
 * Pure: no clock, no storage, no network.
 */
import { ROLES } from "./access.js";
import { counted, figuresSaid } from "./figures_said.js";
import { columnsOf, knobsOf, tableOf, turned } from "./knobs.js";
import { fold, ontologyOf } from "./ontology.js";
import { nameSaid } from "./notes.js";
import { MAX_ONLY, WEEKDAYS } from "./own.js";

const money = (n) => `$${n.toLocaleString("en-US")}`;
const amount = (n, unit) => (unit === "$" ? money(n) : unit === "%" ? `${n}%` : unit ? `${n} ${n === 1 ? unit.replace(/s$/, "") : unit}` : String(n));
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);

const PRESS = [
  ["undo", /^(?:no )?(?:undo|go back|put (?:it|that|them) back|change (?:it|that) back|take that back|the way it was|back to how it was|start over|never ?mind)\b/],
  ["off", /^(?:please )?(?:(?:turn|switch|shut) (?:it|this|that|this one) off|turn off (?:it|this)|delete (?:it|this)|get rid of (?:it|this)|stop (?:it|this|showing (?:it|this|me this))|i don'?t (?:need|want) (?:it|this)(?: any ?more)?)\b/],
  ["on", /^(?:(?:yes|ok|okay|great|perfect) ?)?(?:(?:turn|switch) (?:it|this) on|use (?:it|this)|keep (?:it|this)|leave (?:it|this) on|(?:that|this|it)(?:'?s| is) fine|start (?:it|using it)|(?:that|this|it) ?(?:'s| is)? (?:looks )?(?:right|good|perfect|great)|looks (?:right|good|great)|go ahead)\b/],
];
/** What may follow one of those and leave it as it is: "turn it on please" is a press, "turn it on mondays" is not. */
const ENOUGH = /^(?: (?:please|that|it|this|all|thanks|thank you|then|now|again|for me|for now|turn it on|leave it on|keep it on|any ?more|to me|the way it was|how it was|like it was))*$/;
/** What can't be done from here, and what can be instead. */
const CANT = [
  [/\b(?:e ?mails?|texts?|texted|emailed|sms|whatsapp|call me|phone me|buzz)\b/, "It can't email or text anyone. It can go on someone's Today: say who gets it."],
  [/\b(?:rename|call (?:it|this)|name (?:it|this)|change the name)\b/, "The name can't be changed here yet."],
  [/\b(?:colou?rs?|red|green|bigger (?:letters|text|print)|font)\b/, "How it looks can't be changed here yet."],
  [/\b(?:chart|graph|pie)\b/, "It can't be drawn as a chart here yet."],
  [/\b(?:add|show|include|put in|with|see) (?:me )?(?:also )?(?:a|an|the|their|my|another|each \w+'?s?)?(?: \w+){0,3} (?:columns?|phone(?: numbers?)?|address(?:es)?|contacts?|notes?|pictures?|photos?)\b/, "A column can't be added here yet."],
  [/\b(?:every other|every (?:2|3) weeks|once a month|monthly|every month|first of the month|twice (?:a|1) (?:week|day)|every hour|hourly|at \d+ ?(?:am|pm|o'?clock))\b/, "It can show every morning, or one day a week."],
];

const DAY = WEEKDAYS.slice(1).map((d) => d.toLowerCase()), DAY_RE = new RegExp(`\\b(${DAY.join("|")})s?\\b`, "g");
/** Words that carry nothing of their own here, so what is left over is what was not understood. */
const PLAIN = new Set(("a an the and or but then also please can could would you i me my we us our it its it's this that these those them they their there one ones is are be to of for in on at by from with as so if when who what which want wants need needs like make change set put let lets show shows see give gives send goes go get gets hand list lists only just more less than over under above below least most up down not no don't dont do does except out leave left without skip hide drop ignore take remove instead now again all any every each day days week weeks month months year years quarter percent pct dollars dollar bucks morning mornings daily weekly first last top order sort sorted rank arrange start starting beginning same bigger biggest smallest smaller highest lowest higher lower oldest newest latest longest anything everything nothing ones thing things rows row stuff people person somebody someone too many few fewer much enough about around at least still really actually maybe should will going gone went have has had been today tomorrow open here into per line lines late customers customer suppliers supplier items item products product parts part accounts account orders order invoices invoice bills bill prices price costs cost money spend spent rise rises rose raise increase went jump jumps worth owe owes owed past due handle handles look looks after care deal responsible keep new old number numbers biggest-first group grouped").split(" "));

/** A control's label as the end of "the ones ...". */
const ONES = { "Cost me more than": "that cost you more than", "Costs me more a year than": "that cost you more a year than", "Spends more a year than": "that spend more a year than", "Comes to more a year than": "that come to more a year than", "Owes more than": "that owe more than", "Takes longer than": "that take longer than",
  "None of it in more than": "with none of it in more than", "Spent with me more than": "that spent more with you than" };
const onesOf = (label) => ONES[label] ?? low(label).replace(/\bmy\b/g, "your");
const orderSaid = (to, name, cols) => {
  if (["supplier", "account", "item"].includes(to.by)) return `goes in order of ${{ supplier: "supplier", account: "customer", item: "item" }[to.by]}`;
  if (to.by === "went_up_days_ago") return `puts the ${to.dir === "asc" ? "newest" : "oldest"} rise first`;
  const n = name ? low(name).replace(/ first$/, "") : null;
  return `puts ${!n ? `the ${to.dir === "asc" ? "least" : "most"} ${low(cols.find((c) => c.by === to.by)?.label ?? to.by)}` : /^(?:cost|costs|spends|owes|runs|lost|fell|ordered|stopped)\b/.test(n) ? `the one that ${n}` : n.startsWith("worth") ? `the one ${n}` : `the ${n}`} first`;
};
const joined = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0]);
/** Everything that moved, as one plain sentence: "Now it shows the ones that cost you more than $300 and goes to Dana every Friday." */
function saidAs(heard) {
  const all = (k) => heard.map((h) => h[k]).filter(Boolean), ones = all("ones"), who = all("who")[0], when = all("when")[0];
  return `Now it ${joined([ones.length && `shows the ones ${ones.join(" and ")}`, ...all("does"), who ? `${who === "you" ? "comes" : "goes"} to ${who}${when ? ` ${when}` : ""}` : when && `comes up ${when}`].filter(Boolean))}.`;
}

const stem = (w) => w.replace(/ies$/, "y").replace(/(?:es|s)$/, "");
const MAIN = { "%": /\bpercent\b/, days: /\b(?:days?|weeks?|months?|quarters?|years?)\b/ };
const LESS = /\b(?:under|below|less than|within|fewer than|no more than|at most|(?<!(?:bump|put|raise|move|turn|push|set) (?:it |this |that )?)up to|smaller than|cheaper than|inside)\b/;
/** Where a line goes next when "fewer" or "more of them" is all that was said. */
const STEPS = { "%": [1, 2, 3, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100], days: [0, 3, 7, 14, 21, 30, 45, 60, 90, 120, 180], $: [0, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000], null: [1, 3, 5, 10, 15, 20, 30, 50, 100] };

const MONEY_WORD = /^(?:grand|thousand|bucks|dollars?)$/;
/** The dollars in a sentence, as they are typed: "$500", "500 dollars", "5k", "two grand". */
function dollarsIn(raw, s) {
  const typed = /\$\s?(\d[\d,]*(?:\.\d+)?)\s?(k|grand|thousand)?\b/i.exec(raw) ?? /\b(\d[\d,]*(?:\.\d+)?)\s?(k|grand)\b/i.exec(raw);
  const said = typed ?? /\b(\d+)( ?k| grand| thousand)?(?= (?:dollars?|bucks))|\b(\d+)( thousand| grand)\b/.exec(s);
  if (!said) return null;
  return Number(String(said[1] ?? said[3]).replace(/,/g, "")) * (said[2] ?? said[4] ? 1000 : 1);
}

/** The columns a word can mean, for what comes first. */
const BY_WORD = [[/\b(?:percent|rises?|jumps?|increases?)\b/, (c) => c.unit === "%"], [/\b(?:newest|recent|just went up)\b/, (c) => c.by === "went_up_days_ago" || c.type === "date"], [/\bbest|\bbiggest (?:customers?|suppliers?|accounts?|orders?|invoices?)/, (c) => c.unit === "$"],
  [/\b(?:suppliers?|vendors?)\b/, (c) => c.by === "supplier"], [/\b(?:customers?|accounts?)\b/, (c) => c.by === "account"], [/\b(?:items?|products?|parts?|names?|alphabet\w*|a to z)\b/, (c) => ["item", "account", "supplier"].includes(c.by)],
  [/\b(?:oldest|longest|latest|overdue|late|days|slowest)\b/, (c) => c.unit === "days"], [/\b(?:newest|recent|dates?|day)\b/, (c) => c.type === "date"],
  [/\b(?:dollars?|money|costs?|expensive|spends?|spent|amounts?|owes?|owed|worth|value|biggest|largest|most|hurts?)\b/, (c) => c.unit === "$"]];

export function changeSaid(words, { own, as = {}, knobs = [], inputs, picks = [] }) {
  const raw = String(words ?? ""), whole = counted(raw.replace(/\$\s?/g, " ")).replace(/\b(?:the|a) (?:whole|full|entire) (?=year|month|quarter)/g, "the last ");
  if (!whole) return {};
  for (const [press, re] of PRESS) { const m = re.exec(whole); if (m && ENOUGH.test(whole.slice(m[0].length))) return { press, heard: "" }; }
  const cant = CANT.find(([re]) => re.test(whole));
  if (cant) return { why: cant[1] };

  const map = ontologyOf(inputs), tool = tableOf(own, inputs), cols = columnsOf(own, inputs), slides = knobs.filter((k) => k.kind === "slide");
  const used = new Set(), use = (s) => String(s).split(" ").forEach((w) => used.add(w));
  const next = { ...as }, heard = [], tries = (more) => { const r = turned(own, more, { inputs, picks }); return r.say ? null : r; };
  let only = (own.only ?? []).map(({ property, op, value }) => ({ property, op, value })), onlyMoved = false, stop = null, s = whole;
  const cut = (re) => { s = s.replace(re, " ").replace(/\s+/g, " ").trim(); };
  const move = (k, v) => { next[k.id] = v; };

  // ── which day it shows ──
  const days = [...new Set([...s.replace(/\b(?:not|instead of|rather than) (?:on |every )?(?=(?:mon|tues|wednes|thurs|fri|satur|sun)day)\w+/g, " ").matchAll(DAY_RE)].map((m) => DAY.indexOf(m[1]) + 1))];
  let every = null;
  if (/\b(?:only|just) when i (?:open|ask|look|want|go)\b|\bdon't \w+ (?:this|it|these|them) on (?:my |the )?today\b|\b(?:off|not on|from|keep .* off) (?:my |the )?today\b/.test(s)) { every = "0"; cut(/\b(?:only|just) when i\b.*/); } else if (/\b(?:weekdays?|week ?days)\b/.test(s) || days.length > 1) return { why: "It can show every morning, or one day a week." };
  else if (days.length) every = String(days[0]);
  else if (/\b(?:every|each) (?:morning|day)\b|\bdaily\b/.test(s)) every = "day";
  else if (/\b(?:once a week|weekly|every week|once 1 week|1 time 1 week)\b/.test(s)) every = "1";
  if (every != null) {
    next.every = every;
    heard.push({ when: every === "0" ? "only when you open it" : every === "day" ? "every morning" : `every ${WEEKDAYS[every]}` });
    cut(DAY_RE); cut(/\b(?:every|each) (?:morning|day|week)\b|\bdaily\b|\bonce (?:a|1) week\b|\bweekly\b|\bmornings?\b/g);
  }

  // ── who gets it ──
  const giving = /\b(?:send|give|gives|goes|go|hand|assign|pass|belongs?|let|for|gets?|show|handles?|takes?|looks? after|deals? with|job|put|needs?|should|wants?|has)\b/.test(s), others = picks.filter((p) => fold(p.name));
  let nobody = null;
  if (giving) {
    const first = (p) => fold(p.name).split(" ")[0], named = others.filter((p) => new RegExp(`\\b${first(p)}(?:'s)?\\b`).test(s));
    const role = Object.keys(ROLES).find((r) => new RegExp(`\\b(?:to|let|for|the|my|have) (?:the |my |our )?${r}(?: (?:person|manager|guys?|team|people|staff|lady|girl))?\\b`).test(s) && !/\b(?:sort|order|rank)\b/.test(s));
    const to = /\b(?:send|give|hand|assign|pass|goes|go) (?:(?:it|this|that|them|these|the list) )?to (?:the |my |our )?([a-z]+)/.exec(s) ?? /^(?:give|let) (?!me\b|it\b|this\b|them\b)(?:the |my |our )?([a-z]+) (?:it|this|have|see|do|take|handle)\b/.exec(s);
    const inRole = role && !named.length ? others.filter((p) => p.seat?.role === role) : [], mine = to && /^(?:me|myself)$/.test(to[1]);
    const p = mine ? others[0] : named[0] ?? inRole.find((x) => x.can) ?? inRole[0];
    if (p) {
      if (!p.can) nobody = `${p.name}'s role doesn't open this list. Change what they see in Settings, under Your people.`;
      else { next.who = p.id; heard.push({ who: p === picks[0] ? "you" : p.name }); }
      use(fold(p.name)); if (role) use(role);
      cut(new RegExp(`\\b(?:${first(p)}(?:'s)?|${role ?? first(p)})\\b`, "g"));
    } else if (role || (to && !PLAIN.has(to[1]))) {
      const x = role && role !== "owner" ? role : to?.[1];
      nobody = role && role !== "owner" ? `Nobody on your people is ${role === "manager" ? "a manager" : `in ${role === "office" || role === "warehouse" ? "the " : ""}${role}`} yet. Add them in Settings, under Your people.` : `${x.charAt(0).toUpperCase()}${x.slice(1)} isn't on your people. Add them in Settings, under Your people.`;
      if (x) { use(fold(x)); cut(new RegExp(`\\b(?:to )?${x}\\b`)); }
    }
  }

  // ── a line drawn somewhere else ──
  const said = figuresSaid(s), dollars = dollarsIn(raw, s), lessThan = LESS.test(s) !== (LESS.test(s) && /\b(?:nothing|nobody|no one|none|not|don't (?:care|want|need|show)|leave out|skip|ignore|hide|drop|forget)\b/.test(s)), stretch = /\b(\d+(?:p\d+)?) (day|week|month|quarter|year)s?\b/.exec(dollars != null ? s.replace(/\b(?:per |1 )(?:week|month|year)\b/g, " ") : s);
  const daysSaid = said.days != null && stretch ? said.days : stretch ? Math.round(Number(stretch[1].replace("p", ".")) * { day: 1, week: 7, month: 30, quarter: 90, year: 365 }[stretch[2]]) : null;
  const recent = /\b(?:in|within|over|from|during) the (?:last|past)\b|\bthis (?:week|month|year)\b/.test(s);
  const line = (unit, v) => {
    const under = unit === "days" && recent ? true : lessThan;
    const k = slides.find((x) => x.unit === unit && x.id !== "over") ?? slides.find((x) => x.unit === unit);
    const wrong = k?.on && !k.flip && (under ? k.on.op.startsWith(">") : false);
    const held = unit === "$" && !under && !k ? tries({ over: v }) : null, by = held && knobsOf(held.own, { inputs }).find((x) => x.id === "over");
    if (by) { next.over = v; heard.push({ ones: `${onesOf(by.label)} ${money(v)}` }); return true; }
    if (k && !wrong) { move(k, v); heard.push(k.id === "top" ? { does: `shows ${v}` } : { ones: `${onesOf(k.label)} ${amount(v, unit)}` }); return true; }
    const c = cols.find((x) => x.by === k?.on?.by) ?? cols.find((x) => x.unit === unit && x.type === "number");
    if (!c || !tool) return false;
    only = [...only.filter((w) => !(w.property === c.by && w.op === (under ? "<" : ">"))), { property: c.by, op: under ? "<" : ">", value: v }]; onlyMoved = true;
    heard.push({ ones: `${under ? "under" : "over"} ${amount(v, unit)}${unit === "days" ? "" : ` in ${low(c.label)}`}` });
    return true;
  };
  let numbered = false;
  const spanKnob = knobs.find((k) => k.kind === "pick" && ["days", "weeks"].includes(k.id));
  if (said.pct != null) { numbered = line("%", said.pct); if (!numbered) stop = "There's no percent on this list to go by."; }
  if (dollars != null) { numbered = line("$", dollars) || numbered; if (!numbered) stop = "There's no dollar amount on this list to go by."; }
  if (daysSaid != null) {
    const per = spanKnob && (/\b(?:last|past|previous|against|compared|this)\b/.test(s) || !slides.some((k) => k.unit === "days"));
    const o = per && spanKnob.options.find((x) => Math.abs(Number(x.v) * (spanKnob.id === "weeks" ? 7 : 1) - daysSaid) <= 5);
    if (o) { next[spanKnob.id] = o.v; heard.push({ does: `goes ${low(spanKnob.label)} ${low(o.name)}` }); numbered = true; } else { const done = line("days", daysSaid); numbered = done || numbered; if (!done) stop = "There's no count of days on this list to go by."; }
  } else if (spanKnob && said.period) {
    const o = spanKnob.options.find((x) => Math.abs(Number(x.v) * (spanKnob.id === "weeks" ? 7 : 1) - said.period) <= 5);
    if (o) { next[spanKnob.id] = o.v; heard.push({ does: `goes ${low(spanKnob.label)} ${low(o.name)}` }); numbered = true; }
  }
  const howMany = said.top ?? Number(/\b(?:only|just|show|first|to|the) (?:me )?(?:the )?(\d{1,3})(?: of (?:them|these))?(?: (?:rows|customers|items|biggest|worst|lines))?$/.exec(s)?.[1] ?? NaN), top = slides.find((k) => k.id === "top");
  if (!numbered && !stop) {
    const bare = /\b(\d{1,6}(?:p\d+)?)\b/.exec(s);
    if (Number.isFinite(howMany) && top) { move(top, howMany); heard.push({ does: `shows ${howMany}` }); numbered = true; } else if (said.top != null) stop = "It shows everything that's past the line, not a set number of rows.";
    else if (bare && slides[0] && /\b(?:over|under|above|below|more than|less than|at least|make|change|set|to|instead|only|just|try)\b/.test(s)) numbered = line(slides[0].unit, Number(bare[1].replace("p", ".")));
  }
  if (numbered) cut(/\b\d+(?:p\d+)?\b/g);

  // ── the recipe's own choices ──
  for (const k of knobs.filter((x) => x.kind === "pick" && !["order", "every", "who", "days", "weeks"].includes(x.id))) {
    const hit = k.id === "by" ? k.options.find((o) => new RegExp(`\\b(?:(?:per|each|every|a row for each|1 (?:row|line) (?:per|for each|for)|total(?:s|led)? (?:by|per|for each)|(?:add|group|roll)\\w* (?:it |them |these )?(?:up )?by) (?:a |the )?)${stem(fold(o.name).split(" ").at(-1))}s?\\b`).test(s))
      : k.id === "materials" ? (/\bmaterials?\b/.test(s) ? k.options.find((o) => o.v === String(!/\b(?:not|and|as well|everything|leave out|without)\b/.test(s))) : /\beverything\b/.test(s) ? k.options.find((o) => o.v === "false") : null)
        : k.id === "mistakes_only" && /\b(?:agreed|deals?|special|on purpose|contract)\b/.test(s) ? k.options.find((o) => o.v === String(/\b(?:not|leave out|without|skip|hide|except|ignore|don't)\b/.test(s))) : null;
    if (hit) { next[k.id] = hit.v; heard.push({ does: k.id === "by" ? `has a row for ${low(hit.name)}` : k.id === "materials" ? `shows ${low(hit.name)}` : `${hit.v === "true" ? "leaves out" : "shows"} the prices you agreed` }); cut(new RegExp(`\\b(?:per|by|each|every) (?:a |the )?${stem(fold(hit.name).split(" ").at(-1))}s?\\b`)); use("agreed deal deals special contract materials material total totals purpose"); }
  }

  // ── what comes first ──
  const order = knobs.find((k) => k.id === "order"), asks = /\b(?:sort\w*|rank\w*|arrange|in order|order (?:it|them|this|by)|first|on top|at the top|to the top|group\w*|by (?:supplier|vendor|customer|account|item|product|date|amount|dollars?|percent|name)|other way (?:a?round)|flip|reverse|a to z|alphabet\w*)\b/.test(s);
  if (asks && tool) {
    const now = tool.table.sort[0], small = /\b(?:smallest|least|lowest|cheapest|shortest)\b/.test(s), flip = /\b(?:other way|flip|reverse)\b/.test(s);
    const by = /\bby (?:the |their )?(\w+)/.exec(s)?.[1], text = by && !/^(?:the|how)$/.test(by) ? by : s, named = order?.options.find((o) => o.name.includes(" ") && s.includes(fold(o.name)));
    let to = flip && now ? { by: now.by, dir: now.dir === "asc" ? "desc" : "asc" } : named ? { by: named.v.split(":")[0], dir: named.v.split(":")[1] } : null;
    if (!to) for (const [re, fits] of BY_WORD) { const c = re.test(text) && (cols.find((x) => fits(x) && order?.options.some((o) => o.v.startsWith(`${x.by}:`))) ?? cols.find(fits)); if (c) { const text2 = ["supplier", "account", "item"].includes(c.by); to = { by: c.by, dir: text2 || small ? "asc" : ["orders", "days_left", "went_up_days_ago"].includes(c.by) ? "asc" : "desc" }; break; } }
    if (!to && small && now) to = { by: now.by, dir: "asc" };
    if (to) { next.order = `${to.by}:${to.dir}`; heard.push({ does: orderSaid(to, order?.options.find((o) => o.v === next.order)?.name, cols) }); use("sort sorted alphabetical alphabetically alphabet flip reverse way round around other expensive hurt hurts z"); } else stop ??= "It can't be put in that order. Its columns are the ones to go by.";
  }

  // fewer of them, or more, said with no figure
  const fewer = /\b(?:fewer|too (?:many|much|long)|less of|shorter|cut (?:it|this) down|not so many|(?:don't|not|skip|ignore|leave out|no) .*\b(?:small|tiny|little|minor|petty) \w+|(?:small|tiny|little|minor) \w+ (?:don't|doesn't|do not) (?:matter|count)|only the (?:worst|big|biggest|worse) (?:ones?)?|(?:just|only) (?:\w+ )?(?:\w+ )?the (?:worst|big ones|biggest))\b/.test(s), more = /\b(?:more of (?:them|these)|show (?:me )?more|too few|not enough|(?:show|see) (?:me )?(?:all|everything|them all)|all of them|longer list|loosen)\b/.test(s);

  // ── one supplier, customer or item, or all but one ──
  const out = /\b(?:not|except|leave out|leave off|without|skip|ignore|hide|drop|don't (?:show|want|need|include|care about)|take (?:out|off)|exclude|remove|but not|get rid of|other than)\b/.exec(s), just = /\b(?:only|just|nothing but|from|for|about|limit)\b/.exec(s);
  if (tool && (out || just)) {
    const at = s.slice((out ?? just).index), of = tool.tool.of, has = ["supplier", "account", "item"].filter((p) => Object.hasOwn(map.propertiesOf(of), p));
    const found = [], tail = at.split(" ").filter((w) => w.length > 2 && !PLAIN.has(w) && !used.has(w) && !/^\d/.test(w));
    for (const property of has) {
      const values = [...new Set(map.things(of).map((x) => x[property]).filter(Boolean).map(String))], full = values.filter((v) => ` ${at} `.includes(` ${fold(v)} `));
      if (full.length) { full.forEach((v) => found.push({ property, value: v, words: fold(v) })); continue; }
      for (const w of tail) { const st = stem(w), hits = st.length > 2 ? values.filter((v) => fold(v).split(" ").some((x) => x === w || stem(x) === st || (st.length > 4 && x.startsWith(st)))) : []; if (hits.length) found.push({ property, value: hits.length === 1 ? hits[0] : null, many: hits, words: w, st }); }
    }
    // the property that knows the most of the words is the one meant, and a word in a name counts once
    const best = has.map((p) => found.filter((f) => f.property === p)).sort((a, b) => new Set(b.map((f) => f.words)).size - new Set(a.map((f) => f.words)).size || Math.min(...a.map((f) => f.many?.length ?? 1)) - Math.min(...b.map((f) => f.many?.length ?? 1)))[0] ?? [];
    const one = best.length > 1 && best.every((f) => f.many) ? best.reduce((a, f) => a.filter((v) => f.many.includes(v)), best[0].many) : null;
    const picked = one?.length === 1 ? [{ ...best[0], value: one[0], words: best.map((f) => f.words).join(" ") }] : best.filter((f, i) => best.findIndex((g) => g.value === f.value && g.st === f.st) === i);
    if (picked.length) {
      const add = out ? picked.flatMap((f) => (f.value ? [f.value] : f.many).map((value) => ({ property: f.property, op: "!=", value }))) : picked.map((f) => (f.value ? { property: f.property, op: "=", value: f.value } : { property: f.property, op: "contains", value: f.st }));
      const rest = out ? only : only.filter((w) => !(w.property === picked[0].property && ["=", "contains"].includes(w.op)));
      if (!out && picked.length > 1) return { why: "It can be held to one of those, or to all of them." };
      if (rest.length + add.length > MAX_ONLY) return { why: `That takes more than ${MAX_ONLY} conditions, the most one list holds.` };
      only = [...rest, ...add]; onlyMoved = true;
      heard.push({ does: `${out ? "leaves out" : "shows only"} ${picked.map((f) => nameSaid(f.value ?? f.words)).join(" and ")}` });
      picked.forEach((f) => use(f.words));
    } else if (!heard.length && !nobody && tail.length && !stop && !fewer && !more) stop = `I can't find ${tail.slice(0, 3).join(" ")} on this list.`;
  }
  const all = /\b(?:all|every) (?:of )?(?:my |the )?(suppliers|customers|items|products|parts)\b/.exec(s), prop = { suppliers: "supplier", customers: "account" }[all?.[1]] ?? "item";
  if (all && only.some((w) => w.property === prop)) { only = only.filter((w) => w.property !== prop); onlyMoved = true; heard.push({ does: `shows all your ${all[1]} again` }); }

  // ── fewer of them, or more ──
  const main = slides[0];
  if (!heard.length && !stop && (fewer || more) && main) {
    const lineUp = main.on?.op.startsWith("<") && !main.flip ? more : fewer, to = STEPS[main.unit ?? "null"] ?? STEPS.null, everything = more && /\b(?:all|everything)\b/.test(s);
    const v = everything ? (lineUp ? main.max : main.min) : lineUp ? to.find((x) => x > main.value && x <= main.max) : [...to].reverse().find((x) => x < main.value && x >= main.min);
    if (v == null) stop = fewer ? "That's as few as this line goes." : "That's all of them.";
    else { move(main, v); heard.push(main.id === "top" ? { does: `shows ${v}` } : { ones: `${onesOf(main.label)} ${amount(v, main.unit)}` }); }
  }
  if (!heard.length) return nobody || stop ? { why: nobody ?? stop } : {};
  if (onlyMoved) { for (const k of Object.keys(next)) if (/^only\d$/.test(k)) delete next[k]; next.only = only; }
  // what was said and not used is said back, so a part of a sentence is never dropped quietly
  const left = [...new Set(whole.split(" "))].filter((w) => w.length > 2 && !/^\d/.test(w) && !(MONEY_WORD.test(w) && JSON.stringify(heard).includes("$")) && !PLAIN.has(w) && !used.has(w) && !PLAIN.has(stem(w)) && !DAY.includes(w.replace(/s$/, "")) && s.split(" ").includes(w));
  // a figure in it that moved nothing is a part not done as well
  const figures = (whole.replace(/\b(?:once|every|each|per) 1\b/g, " ").match(/(?<![\dp])\d+(?:p\d+)?/g) ?? []).filter((n) => n !== "1" && !heard.some((h) => JSON.stringify(h).replace(/,(?=\d{3})/g, "").includes(n.replace("p", "."))) && ![daysSaid, dollars].includes(Number(n)) && !(daysSaid != null && stretch?.[1] === n) && !(dollars != null && dollars === Number(n) * 1000));
  const missed = [...left.slice(0, 5), ...figures.map((n) => n.replace("p", "."))];
  return { as: next, heard: saidAs(heard), ...(missed.length || nobody || stop ? { missed: [missed.length ? `I didn't do anything with "${missed.join(" ")}".` : "", nobody, stop].filter(Boolean).join(" ") } : {}) };
}
