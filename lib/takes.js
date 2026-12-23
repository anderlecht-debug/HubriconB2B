/**
 * What it would do and what it takes: the answer when an owner asks for software Hubris can't build from their files today
 * (docs/build/GAPS.md). Until 2026-12-22 the app said "I can't build this one from your files yet" and stopped.
 *
 * Hagen, 2026-12-22: "if it is a more complex solution, then it will tell them exactly what needs to happen. What it
 * would do, and what it takes to get there."
 *
 *   planFor(words, { inputs, map })   -> { would, yours: [{ what, have }], ours: [what], start: { say, href } | null } or null
 *     would   what the finished thing does, in one sentence
 *     yours   what only the owner can give, each marked when it is already in
 *     ours    what has to be built that is not built yet: said plainly, with no day promised
 *     start   the first piece they can use today, where there is one
 *   planFor(words, ctx, id)            the same, where the ear (lib/ear.js asksFor) heard which kind of ask it is and the words name none
 *   plansIn(words)                     the ids of the plans whose words are in a sentence: one of the things the ear weighs
 *   limitFor(id, words)                { id, say }: what we don't do, or what no file of theirs says, in a sentence
 *   namesSteps(words)                  whether they name a thing and the steps it moves through: software to follow it in, never a list
 *   PLANS                              each kind of ask it knows, by the words owners use for it
 *
 * Nothing here is a menu: a plan is shown only for a gap the owner said, and null means the app asks them to say more.
 * It never plans what we don't do (docs/foundation/COMPANY.md, "Not the offer"): taking orders from the owner's customers,
 * or writing to a buyer by itself. Pure: no clock, no storage, no network.
 */
import { fold } from "./own_intents.js";

const has = (k) => (i) => Boolean(i?.[k]?.length);
const entered = (k) => (i) => Boolean(i?.setup?.entered?.[k]?.length);
const kindLike = (re) => (_i, map) => Object.values(map?.kinds ?? {}).some((k) => k.own && re.test(String(k.name).toLowerCase()));
const Y = (what, have = () => false) => ({ what, have });

/** What we never build, so nothing is planned for it: the owner's customers ordering through us, and messages that send themselves. */
export const NOT_OURS = /\b(?:customers?|clients?|buyers?|shops?|they)\b.{0,30}\b(?:order|buy|check ?out|pay) (?:online|themselves|on their own|from (?:a|the|our) (?:page|site|website|app))\b|\b(?:online|web) (?:store|shop|ordering)\b|\bwebsite\b/;

export const PLANS = [
  { id: "schedule", re: /\b(?:schedul\w*|capacity|production (?:plan|board)\w*|plan (?:the|our|my) (?:week|day|floor|shop|jobs?|production)|what (?:runs|goes) (?:next|first|on (?:which|what|each))|which (?:machine|press|line|job) (?:runs|goes|next|first)|load (?:the )?(?:machines|shop|floor))\b/, not: /\b(?:suppliers?|vendors?|arriv\w*|deliver\w*|pick ?ups?)\b/,
    would: "Put every open job on a machine that can run it, in an order that meets the due dates, and show what moves when one runs late.",
    yours: [Y("Your machines, and what each can run", kindLike(/machine|press|line|mill|lathe|oven|kiln|saw|printer/)), Y("Your open jobs, with their due dates", entered("job")), Y("About how long each kind of job takes")],
    ours: ["The part that puts jobs in order and moves them when something slips"], start: { say: "Add your open jobs and see them by due date", href: "#business?thing=job" } },
  { id: "job_cost", re: /\b(?:job cost\w*|cost (?:of|on|per|for) (?:a|each|every|the|this) job|(?:make|made|making|lose|lost|losing) money on (?:\w+ ){0,3}jobs?|which jobs? (?:make|made|lose|lost|pay|paid)|hours (?:on|per|for|against) (?:a|each|every|the) job|quoted (?:hours|vs|versus|against))\b/,
    would: "Set the hours and materials each job really took beside what you charged for it, so you see which kinds of work pay.",
    yours: [Y("Your jobs, with what you charged", entered("job")), Y("The hours spent on each, from a time sheet or a clock"), Y("What an hour of the shop costs you"), Y("Your supplier bills", has("bills"))],
    ours: ["The part that reads your time sheets and puts each hour on its job"], start: { say: "Add your jobs, each with its price", href: "#business?thing=job" } },
  { id: "quote", re: /\b(?:quot(?:e|es|ing)|estimat(?:e|es|ing)|bids?|bidding|rfqs?)\b.{0,60}\b(?:slow\w*|takes?|took|hours|all (?:night|day|weekend)|nights?|weekends?|forever|by hand|backed up|pil(?:e|es|ing) up|faster|quicker|from (?:an? |the |their )?(?:e-?mails?|drawings?|prints?|photos?))\b|\b(?:hours|nights?|weekends?|evenings?|forever|all day|slow|stuck)\b.{0,40}\b(?:quoting|estimating|bidding|(?:writing|doing|making|typing|working up) (?:up )?(?:\w+ ){0,2}(?:quotes?|estimates?|bids?))\b/, not: /\b(?:follow\w* up|by the hour|how many|how much|stock|reorder\w*|to order|w[io]n|circles?)\b/,
    would: "Read what a customer asks for, match each line to an item, put in the price that customer pays, and mark the lines that need you.",
    yours: [Y("Your items and what each customer pays", has("rows")), Y("A few requests as customers really send them"), Y("How you price what isn't on your list")],
    ours: ["The part that reads a customer's email or drawing list into lines"], start: { say: "Write a quote from a customer's page, with their own prices filled in", href: "#business?thing=customer" } },
  { id: "machine", re: /\b(?:downtime|down time|(?:machine|press|line|oven|mill|lathe|kiln)s? (?:\w+ ){0,3}(?:stops?|stopped|breaks? down|idle)|(?:machine|press|oven|mill|lathe|kiln)s? (?:\w+ ){0,3}(?:go(?:es)? down|went down|(?:is|are|was|were) down)|sensors?|cycle times?|oee|scrap rate)\b/, not: /\b(?:stock|sales|sells?|sold|percent|lead times?|runs? out|orders?)\b|%/,
    would: "Show which machines are running and which have stopped, for how long, and what usually stops each one.",
    yours: [Y("Your machines", kindLike(/machine|press|line|mill|lathe|oven|kiln|saw|printer/)), Y("How you know today that one has stopped: a screen, a file it writes, or somebody's clipboard")],
    ours: ["A connection to those machines, where they give one"], start: { say: "Set up your machines and note each stop by hand", href: "#business?shape=1" } },
  { id: "deliveries", re: /\b(?:proof of delivery|signed (?:for|papers?|slips?|tickets?|paperwork|copies|copy)|signatures?|delivery (?:routes?|slips?|tickets?|order)|(?:plan\w*|best|shortest|daily|order of|optimi[sz]e\w*|draw\w*) (?:\w+ ){0,3}(?:routes?|routing|stops)|routing|long way (?:round|around)|which (?:driver|truck|van) (?:goes|takes|gets)|where (?:my|our|the) (?:drivers?|trucks?|vans?) (?:is|are))\b/,
    would: "Put the day's stops in a sensible order, and keep what was signed for, by whom and when, on that customer's order.",
    yours: [Y("The address you deliver to for each customer"), Y("Who drives, and on which days"), Y("Your orders", has("rows"))],
    ours: ["A page for the driver's phone", "The part that puts stops in order"], start: null },
  { id: "retype", re: /\b(?:re-?typ\w*|re-?enter\w*|re-?key\w*|clipboards?|typ(?:e|es|ing) (?:it|them|everything|all of it|each one) (?:in|into|up|over)|copy(?:ing)? (?:it|them|everything) (?:in|into|over))\b/,
    would: "Read the paper or the email as it comes, fill in what it says, and wait for your check before anything is kept.",
    yours: [Y("A few of them as they really come in, bad handwriting included"), Y("Where each one has to end up")],
    ours: ["The part that reads that kind of paper"], start: null },
  { id: "know_how", re: /\b(?:in (?:my|his|her|their|one guy's|somebody's|someone's) head|only (?:i|he|she|they|one (?:guy|person)) knows?|only (?:one|guy|person|man|woman) (?:here )?(?:who|that) knows? (?:how|what|where|which)|nobody (?:else )?knows how|when (?:he|she|they) (?:retires?|leaves?|quits?)|tribal|train(?:ing)? (?:new|the new|people|somebody))\b/,
    would: "Keep how each job, customer and machine is really handled on that thing's own page, so anyone can look it up.",
    yours: [Y("An hour of the person who knows, or whatever they have written down")],
    ours: ["The part that listens to somebody explain it and files each point where it belongs"], start: { say: "Write a note on any customer's or item's page", href: "#business?thing=customer" } },
  { id: "send", re: /\b(?:have|get|make|let|want) (?:it|hubris|the (?:computer|system|software)) (?:to )?(?:\w+ )?(?:call|phone|text|e-?mail|send|remind|chase|message|nag|contact)\w*\b(?! me\b)|\b(?:e-?mails?|texts?|sends?|remind\w*|chas\w*|calls?|message)\b.{0,60}\bwithout (?:me|us|anyone|anybody)\b|\b(?:automatically|auto|by itself|on its own)\b.{0,40}\b(?:e-?mails?|texts?|sends?|remind\w*|messages?|calls?|chas\w*)\b|\b(?:e-?mails?|texts?|sends?|remind\w*|chas\w*)\b.{0,60}\b(?:automatically|by itself|on its own)\b/, not: /\b(?:remind me|tell me|let me know|e-?mail me|text me)\b/,
    would: "Write each message from that customer's own history and have it waiting. You read it and send it as you.",
    yours: [Y("Your customers and what they owe", has("rows")), Y("Who in your business sends them, and from which address")],
    ours: ["Nothing goes out by itself: a person always presses send"], start: { say: "Write a note from a customer's page, ready to copy", href: "#business?thing=customer" } },
];

const shown = (p, inputs, map) => ({ id: p.id, would: p.would, yours: p.yours.map((y) => ({ what: y.what, have: Boolean(y.have(inputs, map)) })), ours: p.ours, start: p.start });
export function planFor(words, { inputs = null, map = null } = {}, id = null) {
  const w = fold(words);
  if (NOT_OURS.test(w)) return null;
  const p = PLANS.find((x) => x.re.test(w) && !x.not?.test(w)) ?? PLANS.find((x) => x.id === id);
  return p ? shown(p, inputs, map) : null;
}
export function plansIn(words) {
  const w = fold(words);
  return [...PLANS.filter((x) => x.re.test(w) && !x.not?.test(w)).map((x) => x.id), ...(NOT_OURS.test(w) ? ["not_ours"] : []), ...(NOT_IN_FILES.slice(0, DIMENSIONS).some(([re]) => re.test(w)) ? ["not_in_files"] : [])];
}

/**
 * Whether the words name a thing and the steps it moves through ("every quote from when they ask to when we win it or lose it",
 * "each job from drawing to shipped", "asked, then priced, then won"): software to follow it in, whatever list has the thing's
 * name in it. Two dates or two numbers are no steps, and "how long from order to payment" is a question their files answer.
 */
const MARK = "(?:when|the (?:time|day|moment|minute|second|first)|first|start|quot(?:e|ed|ing)|bid|estimate|order(?:ed)?|request(?:ed)?|enquiry|inquiry|lead|call|phone call|email|drawing|print|sample|deposit|design|approv(?:al|ed)|cut(?:ting)?|receiv(?:ed|ing)|dock|door|ask(?:ed)?|open(?:ed)?|sale|sold|raw \\w+|draft)";
const STEPS = new RegExp(`\\bfrom (?:the |a |an |their |our )?(?:first |initial )?${MARK}\\b.{0,70}?\\b(?:to|till?|until|through)\\b (?!me\\b|us\\b|\\d)|\\bthen\\b.{1,40}\\bthen\\b`);
const EACH_STEP = /\b(?:each|every|which|what) (?:step|stage|phase)\b|\b(?:steps|stages|phases) (?:it|each|every|they|an?|our|the)\b|\b(?:step by step|stage by stage|start to finish|cradle to grave)\b|\bgo(?:es)? through (?:\w+ ){0,2}(?:steps|stages|phases)\b/;
const TO_KNOW = /\b(?:how (?:long|many|much|often)|who|whose|which (?:customers?|accounts?|items?|suppliers?|vendors?)|average|total)\b/;
export function namesSteps(words) {
  const w = fold(words);
  return EACH_STEP.test(w) || (STEPS.test(w) && !TO_KNOW.test(w));
}

/** What no file an owner sends us holds, by the words that ask for it: said, so a list split another way is never given in its place. */
const NOT_IN_FILES = [
  [/\b(?:reps?|sales ?(?:m[ae]n|persons?|people|guys?|gals?|girls?)|commissions?)\b/, "Your invoices don't say who sold each order, so nothing here can be split by salesperson."],
  [/\b(?:drivers?|trucks?|vans?|fuel|diesel|gas)\b/, "Your invoices and bills don't say which driver or truck each one was for."],
  [/\b(?:states?|regions?|territor\w+|cit(?:y|ies)|zip)\b/, "Your invoices don't say where each customer is, so nothing here can be split by place."],
  [/\b(?:branch\w*|warehouses?|locations?|buildings?|stores?|shifts?)\b/, "Your invoices don't say which building or shift each order came from."],
  [/\b(?:freight|shipping|postage)\b/, "Your invoices don't say what each order cost to ship."],
  [/\b(?:rent|wages|overheads?|payroll|net profit|after)\b/, "Your files carry sales and supplier bills, not rent, wages and the rest, so profit after them can't be worked out."],
  [/\b(?:competitors?|other (?:shops|companies|guys))\b/, "Your files say what you charge, not what others do."],
  [/\b(?:predict\w*|forecast\w*|next (?:year|season|spring|summer|fall|winter|christmas)|will)\b/, "Your files say what you sold, not what next season brings. Nothing here guesses that far ahead."],
  [/\b(?:small(?:er)?|little|tiny|minimum) (?:\w+ )?(?:orders?|ones)\b/, "Your files don't say what it costs you to handle an order, so whether a small one pays can't be worked out."],
];
/** How many of those are a way to split a list ("by rep"): one of the things the ear weighs. */
const DIMENSIONS = 6;
const LIMITS = {
  send: "Nothing goes out by itself here: a person always presses send. You can write a note from a customer's page, ready to copy.",
  orders: "We don't take orders from your customers, online or any other way.",
  not_yet: "Your files may well hold this, but nothing here shows it yet. Your words are kept, and we read them on our side.",
  books: "Hubris reads the files you send. It never writes into your accounting, pays anyone, runs payroll or files taxes.",
  other: "That is not something we do. Hubris builds software for running your own business.",
  files: "The files you send don't say that.",
};
export function limitFor(id, words) {
  const w = fold(words);
  return { id, say: (id === "files" && NOT_IN_FILES.find(([re]) => re.test(w))?.[1]) || LIMITS[id] };
}
