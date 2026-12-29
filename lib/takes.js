/**
 * The kinds of ask that are bigger than a list, by the words owners use for each (docs/build/GAPS.md): some of what the ear weighs
 * (lib/ear.js) when it decides whether whole software or a list is nearer to a sentence. Nothing here is ever shown or said.
 *
 *   plansIn(words)      the ids of the kinds whose words are in a sentence
 *   noFileHolds(words)  whether they ask what a job cost or why a machine stops, which no file an owner sends us holds
 *   namesSteps(words)   whether they name a thing and the steps it moves through: software to follow it in, never a list
 *
 * Pure: no clock, no storage, no network.
 */
import { fold } from "./own_intents.js";

/** What we never build: the owner's customers ordering through us, and messages that send themselves. */
export const NOT_OURS = /\b(?:customers?|clients?|buyers?|shops?|they)\b.{0,30}\b(?:order|buy|check ?out|pay) (?:online|themselves|on their own|from (?:a|the|our) (?:page|site|website|app))\b|\b(?:online|web) (?:store|shop|ordering)\b|\bwebsite\b/;

export const PLANS = [
  { id: "schedule", re: /\b(?:schedul\w*|capacity|production (?:plan|board)\w*|plan (?:the|our|my) (?:week|day|floor|shop|jobs?|production)|what (?:runs|goes) (?:next|first|on (?:which|what|each))|which (?:machine|press|line|job) (?:runs|goes|next|first)|load (?:the )?(?:machines|shop|floor))\b/, not: /\b(?:suppliers?|vendors?|arriv\w*|deliver\w*|pick ?ups?)\b/ },
  { id: "job_cost", re: /\b(?:job cost\w*|cost (?:of|on|per|for) (?:a|each|every|the|this) job|(?:make|made|making|lose|lost|losing) money on (?:\w+ ){0,3}jobs?|which jobs? (?:make|made|lose|lost|pay|paid)|hours (?:on|per|for|against) (?:a|each|every|the) job|quoted (?:hours|vs|versus|against))\b/ },
  { id: "quote", re: /\b(?:quot(?:e|es|ing)|estimat(?:e|es|ing)|bids?|bidding|rfqs?)\b.{0,60}\b(?:slow\w*|takes?|took|hours|all (?:night|day|weekend)|nights?|weekends?|forever|by hand|backed up|pil(?:e|es|ing) up|faster|quicker|from (?:an? |the |their )?(?:e-?mails?|drawings?|prints?|photos?))\b|\b(?:hours|nights?|weekends?|evenings?|forever|all day|slow|stuck)\b.{0,40}\b(?:quoting|estimating|bidding|(?:writing|doing|making|typing|working up) (?:up )?(?:\w+ ){0,2}(?:quotes?|estimates?|bids?))\b/, not: /\b(?:follow\w* up|by the hour|how many|how much|stock|reorder\w*|to order|w[io]n|circles?)\b/ },
  { id: "machine", re: /\b(?:downtime|down time|(?:machine|press|line|oven|mill|lathe|kiln)s? (?:\w+ ){0,3}(?:stops?|stopped|breaks? down|idle)|(?:machine|press|oven|mill|lathe|kiln)s? (?:\w+ ){0,3}(?:go(?:es)? down|went down|(?:is|are|was|were) down)|sensors?|cycle times?|oee|scrap rate)\b/, not: /\b(?:stock|sales|sells?|sold|percent|lead times?|runs? out|orders?)\b|%/ },
  { id: "deliveries", re: /\b(?:proof of delivery|signed (?:for|papers?|slips?|tickets?|paperwork|copies|copy)|signatures?|delivery (?:routes?|slips?|tickets?|order)|(?:plan\w*|best|shortest|daily|order of|optimi[sz]e\w*|draw\w*) (?:\w+ ){0,3}(?:routes?|routing|stops)|routing|long way (?:round|around)|which (?:driver|truck|van) (?:goes|takes|gets)|where (?:my|our|the) (?:drivers?|trucks?|vans?) (?:is|are))\b/ },
  { id: "retype", re: /\b(?:re-?typ\w*|re-?enter\w*|re-?key\w*|clipboards?|typ(?:e|es|ing) (?:it|them|everything|all of it|each one) (?:in|into|up|over)|copy(?:ing)? (?:it|them|everything) (?:in|into|over))\b/ },
  { id: "know_how", re: /\b(?:in (?:my|his|her|their|one guy's|somebody's|someone's) head|only (?:i|he|she|they|one (?:guy|person)) knows?|only (?:one|guy|person|man|woman) (?:here )?(?:who|that) knows? (?:how|what|where|which)|nobody (?:else )?knows how|when (?:he|she|they) (?:retires?|leaves?|quits?)|tribal|train(?:ing)? (?:new|the new|people|somebody))\b/ },
  { id: "send", re: /\b(?:have|get|make|let|want) (?:it|hubris|the (?:computer|system|software)) (?:to )?(?:\w+ )?(?:call|phone|text|e-?mail|send|remind|chase|message|nag|contact)\w*\b(?! me\b)|\b(?:e-?mails?|texts?|sends?|remind\w*|chas\w*|calls?|message)\b.{0,60}\bwithout (?:me|us|anyone|anybody)\b|\b(?:automatically|auto|by itself|on its own)\b.{0,40}\b(?:e-?mails?|texts?|sends?|remind\w*|messages?|calls?|chas\w*)\b|\b(?:e-?mails?|texts?|sends?|remind\w*|chas\w*)\b.{0,60}\b(?:automatically|by itself|on its own)\b/, not: /\b(?:remind me|tell me|let me know|e-?mail me|text me)\b/ },
];
/** A way to split a list that no file an owner sends us holds: by rep, truck, place, building, freight or rent. */
const SPLIT_BY = /\b(?:reps?|sales ?(?:m[ae]n|persons?|people|guys?|gals?|girls?)|commissions?|drivers?|trucks?|vans?|fuel|diesel|gas|states?|regions?|territor\w+|cit(?:y|ies)|zip|branch\w*|warehouses?|locations?|buildings?|stores?|shifts?|freight|shipping|postage|rent|wages|overheads?|payroll|net profit|after)\b/;

export function plansIn(words) {
  const w = fold(words);
  return [...PLANS.filter((x) => x.re.test(w) && !x.not?.test(w)).map((x) => x.id), ...(NOT_OURS.test(w) ? ["not_ours"] : []), ...(SPLIT_BY.test(w) ? ["not_in_files"] : [])];
}

export const noFileHolds = (words) => plansIn(words).some((id) => id === "job_cost" || id === "machine");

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
