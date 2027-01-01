#!/usr/bin/env node
/**
 * The manuals for the five steps, written from the words the call list itself shows (lib/caller.js), so paper and
 * screen cannot disagree:
 *
 *   docs/manual/COLD_CALL.md              the flow, for whoever reads this repo
 *   docs/manual/WEEKLY.md                 the manager's weekly session
 *   assets/manuals/rep-manual.pdf         what a rep prints: a page a step, with room to write their own version
 *   assets/manuals/weekly-session.pdf     what a manager runs the session from
 *
 *   node scripts/manuals.mjs              write all four (the PDFs with the browser on this machine; it needs the web for Inter)
 *   node scripts/manuals.mjs --md         the two .md files alone
 *
 * scripts/manuals.test.mjs fails when any of the four is behind these words. A PDF cannot be compared byte for byte, so
 * each ends with the fingerprint of the page it was printed from (stampOf).
 *
 * The pay is worked out from data/offer.json and said in dollars, never as a share: a share beside dollars gives away
 * the price, which is on no page of either (docs/foundation/OFFER.md). Both open from the team's own pages
 * (lib/team_page.js MANUALS) and from no public page.
 */
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { FLOW, PROBLEMS, flowFor } from "../lib/caller.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(path.join(ROOT, f), "utf8");

// ── the words the screens don't need ──
/** The flow with nobody's name in it. */
const flow = (() => {
  const f = flowFor({ owner_first: "NAME", business: "BUSINESS", category: "MAKES" });
  const plain = (t) => t.replace("You're asking for NAME.", "The name is on your page. If there isn't one, ask who runs the business.").replace("BUSINESS is in MAKES, and we build for businesses like it.", "What they make is on your page.").replaceAll("NAME", "the owner");
  return { ...f, steps: f.steps.map((x) => ({ ...x, get: x.get.map(plain) })), gatekeeper: f.gatekeeper.map(plain), voicemail: f.voicemail.map(plain) };
})();

/** How each step usually goes wrong. Our own reasoning until real calls say otherwise. */
export const GOES_WRONG = {
  who: ["Asking about the business before saying who you are. Keep this to who they are and whether they decide.", "Telling the whole story to somebody who can't say yes. Be kind, get the right name, and call back."],
  intro: ["Going on too long. If you've taken three breaths, you've started the next step without them.", "Hiding why you called. They can hear it."],
  problem: ["Naming five problems at once. Ask about one and wait.", "Talking over the silence. The best answer usually comes after it.", "Jumping to what we'd build before they've said what's wrong."],
  deal: ["Hinting at the price to be helpful. Any hint is a number to argue with.", "Arguing for the terms. Say them once, plainly."],
  demo: ["Asking whether they'd like a demo sometime, instead of offering a time.", "Hanging up without an email, or without the other person who decides."],
};

const BEFORE = ["Look at what they make, and say their name out loud once.", "Have something to write with: their words matter more than yours.", "Know what times a demo can be run today and tomorrow, and offer only those.", "Call in their business hours, by hand. Never call a number that asked not to be called."];
const NOTE = ["What they make, and what they run on today.", "What they do by hand, in their own words.", "A number, only if they gave you one, and what it was for.", "Who else decides, and whether they're on the invite.", "Anything they pushed back on."];

const usd = (n) => `$${n.toLocaleString("en-US")}`;
export function payOf(offer = JSON.parse(read("data/offer.json")), split = JSON.parse(read("scripts/pay_split.json"))) {
  const c = { ...offer.commission, ...split }, of = (share) => usd(Math.round(offer.monthly_fee_usd * share));
  return [
    `You book a demo, the owner becomes a customer, and their first full month's payment clears: ${of(c.setter_share)}.`,
    `You book it, run the demo yourself and sign them: ${of(c.rep_share)}.`,
    "It goes out in the first weekly payout after the payment clears. Until it clears, nothing is owed.",
    "It's paid once for each customer. If the customer disputes that payment and wins within 120 days, it comes off your next payout.",
    "You're an independent contractor. You choose your hours and how you work, you can sell other things, and you handle your own taxes.",
  ];
}

/** The weekly session, a step a week. open: what to ask the room. practice: what the pair does. listen: what to notice. */
export const WEEKS = [
  { step: "who", open: "How do you know you've got the person who decides?",
    practice: "One plays whoever picks up: the owner, the front desk, or the owner's brother who does the buying. They don't say which unless asked. The other finds out who they have.",
    listen: ["Did they find out who decides, or assume it?", "Did they stop there, or start asking about the business before saying who they were?"] },
  { step: "intro", open: "When someone you don't know calls you, what makes you stay on the line?",
    practice: "One plays an owner with a machine running and a minute to spare. The other says who they are, who they work for and why they called, in a breath or two.",
    listen: ["Did you know who was calling and why by the end of it?", "Did it sound like that person talking, or like something learned?"] },
  { step: "problem", open: "What did an owner tell you this week that they still do by hand?",
    practice: "One picks a business they know and a job it does by hand, and keeps it to themselves. The other helps them name it, then says what we'd build for that one thing.",
    listen: ["Who said the problem first, the owner or the rep?", "Did the rep wait after asking?", "Was anything promised that isn't built, or any number offered?"] },
  { step: "deal", open: "What does an owner think you're hiding at this point in the call?",
    practice: "One plays an owner who has been burned by a contract, and asks the price twice. The other gets the terms across and keeps the price for the end of the demo.",
    listen: ["Were all three terms there: no contract, keep your software, the demo costs nothing?", "Was there any hint of the price?"] },
  { step: "demo", open: "What makes somebody turn up to a call they agreed to on a Tuesday?",
    practice: "One plays an owner who is interested and busy, with a partner who also decides. The other leaves with a time, an email and the partner on the invite.",
    listen: ["Was a time offered, or only asked for?", "Is the other person who decides on the call too?", "Did they ask before anyone sends a text?"] },
];

const SESSION = [
  ["First ten", "What owners said this week", "Go round. Each person who wants to gives one thing an owner said, in the owner's words. Write them where everyone can see. Leave out the owner's name and business. If the same thing comes up twice, that's worth more than anything in this guide: send it to Hagen."],
  ["Next five", "This week's step", "Open the manual at the step. Ask the week's question and let them answer it before you do."],
  ["Next fifteen", "Pairs", "Two people, one plays the owner. Three minutes, then two minutes on how it went, then swap. Everyone uses their own words. With an odd number, make a three and one listens."],
  ["Next ten", "One real call", "Somebody who's willing talks a call through from memory, step by step. Ask where it turned. Ask the room what they'd have tried. Don't play a recording: nobody on the call agreed to that."],
  ["Last five", "What each will try", "Each person says one thing they'll try on their next calls. It's theirs: don't write it down, and don't ask for it back next week unless they raise it."],
];
const OPEN_DOOR = ["Everyone on the team is invited, every week, and nobody has to come. They're independent contractors: they decide when and how they work.", "Don't take a register, don't ask why someone missed, and don't count the time.", "Numbers to call, demos and pay are the same for someone who never comes.", "Good weeks fill the room. If it's empty, ask people what would make it worth their time."];
const FEEDBACK = ["Say what it was like to be the owner: where you got lost, when you wanted to hang up, when you leaned in. That beats telling them what to do.", "Ask what they were going for, then let them have another go straight away, in their own words.", "One thing at a time. Two is a list, and nobody makes a call from a list.", "Point at what the step is for, never at a line. If they ask what to say, ask them what the owner needs to know by the end of it.", "When somebody finds words that work, ask them why they work. Don't ask everyone else to copy them."];
/** The demo as the founder gave it: straight value all the way through, and one question at the very end. */
const DEMO_GOES = ["Their own business first, then what Hubricon does for it, one thing after another. Say what each one is and why it matters, then go to the next.", "Everybody gets all of it, so there's nothing to choose between and nothing to ask them on the way.", "What's built is shown as built. What still has to be built for them, say so."];
const DEMO_END = ["Ask if they have any questions, then wait.", "Every one goes the same way. Tell them it's a good question, give a small answer, and ask if there's anything else.", "Keep the answer to a sentence or two. A long one sounds like a worry.", "When there's nothing else, the person running the demo says the price, out loud."];
const DEMO_SO = ["Find out who decides and what they do by hand on your call, and put both in the note. Nobody asks them again on the demo."];
const STOP = ["Some things aren't a matter of style, and you stop them on the spot: anything on the list of what never gets said."];

// ── the two manuals, as blocks both renderers draw ──
/** ["p", text] ["h", text] ["ul", [text], where its figures are from (.md only)] ["dl", [[term, text or texts]]] ["table", [head], [[cell]]] ["steps"] a table whose rows are numbered on paper  ["careful", text]
 *  ["eg", text] ["next", text, is it the last step] ["write", what the ruled space is for] */
const COUNT = ["one", "two", "three", "four", "five"];
const step = (key) => flow.steps.find((x) => x.key === key), nth = (key) => FLOW.findIndex((x) => x.key === key) + 1;
const PROBLEM_LIST = Object.values(PROBLEMS).map((p) => [p.ask, p.does]);

const PUSHBACK = flow.objections.map((o) => [o.they, o.points]);

export function repManual() {
  return { title: "The call in five steps", file: "rep-manual", foot: "Hubricon. For the person making the call.", pages: [
    { title: "The call in five steps", lead: "Every call is yours to run your own way. This is the order it goes in, what each step is for, and how you know it's done. There's nothing here to read out.", blocks: [
      ["steps", ["Step", "What it's for", "Move on when"], flow.steps.map((x) => [x.name, x.why, x.next])],
      ["h", "Before you dial"], ["ul", BEFORE], ["h", "How you sound"], ["p", flow.tone],
    ] },
    ...flow.steps.flatMap((x) => [{ title: x.name, kicker: `Step ${nth(x.key)} of ${flow.steps.length}`, lead: x.why, blocks: [
      ["h", x.key === "deal" || x.key === "intro" ? "What to get across" : "What to find out and get across"], ["ul", x.get],
      ...(x.key === "problem" ? [["p", "The six to ask about are on the next page."]] : []),
      ...(x.example ? [["eg", x.example]] : []), ...(x.careful ? [["careful", x.careful]] : []),
      ["h", "How it goes wrong"], ["ul", GOES_WRONG[x.key]], ["next", x.next, x.key === "demo"], ["write", "Your version"],
    ] }, ...(x.key === "problem" ? [{ title: "What to ask about", lead: "For an owner who can't name a problem. Pick one that fits what they make. If they name something else, theirs is the better one.", blocks: [["dl", PROBLEM_LIST], ["write", "Your own"]] }] : [])]),
    { title: "When they push back", lead: flow.clarify, blocks: [["dl", PUSHBACK.slice(0, 9)]] },
    { title: "When they push back, continued", blocks: [["dl", PUSHBACK.slice(9)]] },
    { title: "The rest of the call", blocks: [
      ["h", "If someone else picks up"], ["ul", flow.gatekeeper], ["h", "Voicemail"], ["ul", flow.voicemail], ["h", "When they call back"], ["ul", flow.calledBack],
      ["h", "If you're stuck"], ["ul", flow.nowhere], ["h", "The note for whoever runs the demo"], ["p", "Write it as soon as you hang up. They open the demo with it, so use the owner's words."], ["ul", NOTE],
    ] },
    { title: "What they're coming to", lead: "The demo is straight value, and it goes the same way whoever runs it. The only question they're asked is at the very end.", blocks: [
      ["h", "How it goes"], ["ul", DEMO_GOES], ["h", "At the very end"], ["ul", DEMO_END], ["h", "What that means for your call"], ["ul", DEMO_SO], ["write", "What owners asked at the end, and the short answer"],
    ] },
    { title: "What never gets said", lead: "These hold on every call, whatever words you use.", blocks: [["ul", flow.never], ["h", "How you're paid"], ["ul", payOf(), "data/offer.json and docs/foundation/SALES.md, 2026-12-21"], ["h", "The weekly session"], ["p", "Your manager runs one every week, about forty-five minutes on one of the five steps. You're welcome at all of them, and you don't have to come to any."]] },
  ] };
}

export function weeklyGuide() {
  return { title: "The weekly session", file: "weekly-session", foot: "Hubricon. For the person running the session.", pages: [
    { title: "The weekly session", lead: "About forty-five minutes, one of the five steps each week, and nothing to prepare. Have the call manual beside you.", blocks: [
      ["table", ["Minutes", "What", "How"], SESSION], ["h", "It's an open invitation"], ["ul", OPEN_DOOR],
    ] },
    { title: "Helping someone without handing them a line", lead: "Everybody's pitch is different, and they all go in the same order. Your job is the order, not the words.", blocks: [
      ["ul", FEEDBACK], ["h", "What you do stop"], ["p", STOP[0]], ["ul", flow.never],
      ["h", "The five weeks"], ["table", ["Week", "Step"], WEEKS.map((w, i) => [`Week ${COUNT[i]}`, step(w.step).name])], ["p", "Then start again at week one. The step is the same and the calls behind it are new."],
    ] },
    ...WEEKS.map((w, i) => ({ title: step(w.step).name, kicker: `Week ${COUNT[i]} of ${COUNT[WEEKS.length - 1]}`, lead: step(w.step).why, blocks: [
      ["h", "Ask the room"], ["p", w.open], ["h", "What the step has to do"], ["ul", step(w.step).get], ...(step(w.step).careful ? [["careful", step(w.step).careful]] : []),
      ["h", "Pairs"], ["p", w.practice], ["h", "Listen for"], ["ul", w.listen], ["h", "How it goes wrong"], ["ul", GOES_WRONG[w.step]],
      ["write", "What owners said this week (no names)"],
    ] })),
  ] };
}

// ── on paper ──
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const list = (xs) => `<ul>${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;
const DRAW = {
  p: (t) => `<p>${esc(t)}</p>`, h: (t) => `<h2>${esc(t)}</h2>`, ul: (xs) => list(xs),
  dl: (rows) => `<dl>${rows.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${Array.isArray(d) ? d.map((x) => `<p>${esc(x)}</p>`).join("") : esc(d)}</dd></div>`).join("")}</dl>`,
  table: (head, rows) => `<table class="t${head.length}"><thead><tr>${head.map((x) => `<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x) => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`,
  steps: (head, rows) => DRAW.table(head, rows.map(([name, ...rest], i) => [`${i + 1}. ${name}`, ...rest])),
  careful: (t) => `<p class="careful">${esc(t)}</p>`, eg: (t) => `<p><b>Example</b> ${esc(t)}</p>`, next: (t, last) => `<p class="next"><b>${last ? "Done when" : "Move on when"}</b> ${esc(t[0].toLowerCase() + t.slice(1))}</p>`,
  write: (t) => `<h2>${esc(t)}</h2><div class="write">${"<i></i>".repeat(30)}</div>`,
};
const token = (css, name) => css.match(new RegExp(`--${name}:\\s*([^;]+);`))[1].trim();
export function pageOf(doc) {
  const css = read("assets/hubricon.css"), c = (n) => token(css, n), logo = read("assets/logo/hubricon-light.svg").replace(/<\?xml[^>]*\?>/, "").trim();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(doc.title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400;14..32,600&display=block">
<style>
@page { size: 8.5in 11in; margin: 0; }
* { box-sizing: border-box; margin: 0; }
body { font: 400 10.5pt/1.42 Inter; color: ${c("ink")}; background: ${c("paper-3")}; -webkit-print-color-adjust: exact; }
.page { display: flex; flex-direction: column; gap: 7pt; width: 8.5in; height: 11in; padding: 0.6in 0.75in 0.5in; overflow: hidden; break-after: page; }
.page:last-child { break-after: auto; }
header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 9pt; border-bottom: 1.5pt solid ${c("ink")}; font-size: 9.5pt; font-weight: 600; }
header svg { display: block; width: auto; height: 15pt; }
h1 { margin-top: 8pt; font-size: 23pt; font-weight: 600; line-height: 1.15; letter-spacing: -0.02em; }
.lead { font-size: 12pt; line-height: 1.4; color: ${c("ink-2")}; }
h2 { margin-top: 5pt; font-size: 10.5pt; font-weight: 600; }
b { font-weight: 600; }
ul { display: grid; gap: 4pt; padding-left: 13pt; }
dl { border-top: 0.75pt solid ${c("rule-2")}; }
dl > div { padding: 4.4pt 0; border-bottom: 0.75pt solid ${c("rule-2")}; break-inside: avoid; }
dt { font-weight: 600; } dd { color: ${c("ink-2")}; }
dd p + p { margin-top: 2pt; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 6pt 10pt 6pt 0; text-align: left; vertical-align: top; border-bottom: 0.75pt solid ${c("rule-2")}; }
th { font-size: 9.5pt; font-weight: 600; color: ${c("ink-3")}; } td:first-child { font-weight: 600; white-space: nowrap; } .t3 td:nth-child(2) { width: 34%; }
.careful { padding: 6pt 10pt; border: 1pt solid ${c("ink")}; border-radius: 3px; }
.next { padding-top: 7pt; border-top: 0.75pt solid ${c("rule-2")}; }
.write { flex: 1 1 0; min-height: 1.1in; overflow: hidden; } .write i { display: block; height: 0.34in; border-bottom: 0.75pt solid ${c("ink-4")}; }
footer { display: flex; justify-content: space-between; margin-top: auto; padding-top: 6pt; font-size: 8.5pt; color: ${c("ink-3")}; }
</style></head><body>${doc.pages.map((p, i) => `<section class="page"><header>${logo}<span>${esc(p.kicker ?? doc.title)}</span></header><h1>${esc(p.title)}</h1>${p.lead ? `<p class="lead">${esc(p.lead)}</p>` : ""}${p.blocks.map(([k, ...a]) => DRAW[k](...a)).join("")}<footer><span>${esc(doc.foot)}</span><span>${i + 1}</span></footer></section>`).join("")}</body></html>`;
}
/** The fingerprint a PDF carries after its last line, where a reader ignores it. */
export const stampOf = (doc) => `%hubricon-source:${createHash("sha256").update(pageOf(doc)).digest("hex")}`;

// ── in the repo ──
const MD = {
  p: (t) => t, h: (t) => `### ${t}`, ul: (xs, from) => xs.map((x) => `- ${x}${from && /\d/.test(x) ? ` [sourced: ${from}]` : ""}`).join("\n"),
  dl: (rows) => rows.map(([t, d]) => `- **${t}** ${[d].flat().join(" ")}`).join("\n"),
  table: (head, rows) => [head, head.map(() => "---"), ...rows].map((r) => `| ${r.join(" | ")} |`).join("\n"),
  steps: (head, rows) => MD.table(head, rows),
  careful: (t) => `**Careful.** ${t}`, eg: (t) => `**Example, one way to say it:** ${t}`, next: (t, last) => `**${last ? "Done when" : "Move on when"}:** ${t}`, write: () => null,
};
export function mdOf(doc, { intro, next }) {
  const body = doc.pages.map((p, i) => [i ? `## ${p.kicker ? `${p.kicker.replace(/ of \w+$/, "")}. ` : ""}${p.title}` : null, p.lead, ...p.blocks.map(([k, ...a]) => MD[k](...a))].filter(Boolean).join("\n\n"));
  return `# ${doc.title}\n\n<!-- Written by scripts/manuals.mjs from lib/caller.js. Change the words there, then run: node scripts/manuals.mjs -->\n\n${intro}\n\n${body.join("\n\n")}\n\n## Next action\n\n- ${next}\n`;
}
export const PAPERS = () => {
  const rep = repManual(), weekly = weeklyGuide();
  return [
    { doc: rep, md: "docs/manual/COLD_CALL.md", pdf: "assets/manuals/rep-manual.pdf", text: mdOf(rep, { intro: "For anyone who books demos. The same words are on the call list, and in the PDF a rep opens from their page (`assets/manuals/rep-manual.pdf`). How a step goes wrong is our own reasoning [inference] until real calls say otherwise.", next: "Open your page, read step 1, and write your own words under it before the first call." }) },
    { doc: weekly, md: "docs/manual/WEEKLY.md", pdf: "assets/manuals/weekly-session.pdf", text: mdOf(weekly, { intro: "For whoever manages a team. The PDF is `assets/manuals/weekly-session.pdf`, opened from the lead's page.", next: "Pick a time, send the team an open invitation, and run week one." }) },
  ];
};

const CHROMES = ["/opt/pw-browsers/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
async function print(papers) {
  const require = createRequire(import.meta.url), found = CHROMES.find(existsSync);
  const { chromium } = ["playwright", "playwright-core", "/opt/node-tools/node_modules/playwright"].reduce((got, name) => { if (got) return got; try { return require(name); } catch { return null; } }, null) ?? {};
  if (!chromium) throw new Error("Playwright is not on this machine. Run: npm install --no-save playwright-core");
  const browser = await chromium.launch({ ...(found ? { executablePath: found } : {}), args: process.getuid?.() === 0 ? ["--no-sandbox"] : [] });
  try {
    for (const { doc, pdf } of papers) {
      const page = await browser.newPage({ viewport: { width: 816, height: 1056 } });
      await page.setContent(pageOf(doc), { waitUntil: "networkidle" });
      const wrong = await page.evaluate(async () => {
        await document.fonts.ready;
        if (![...document.fonts].some((f) => f.family.includes("Inter") && f.status === "loaded")) return "Inter did not load";
        const over = [...document.querySelectorAll(".page")].flatMap((p, i) => (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1 ? [i + 1] : []));
        return over.length ? `more words than fit on page ${over.join(", ")}` : null;
      });
      if (wrong) throw new Error(`${pdf}: ${wrong}`);
      mkdirSync(path.dirname(path.join(ROOT, pdf)), { recursive: true });
      const made = await page.pdf({ preferCSSPageSize: true, printBackground: true });
      writeFileSync(path.join(ROOT, pdf), Buffer.concat([made, Buffer.from(`\n${stampOf(doc)}\n`)]));
      await page.close();
    }
  } finally { await browser.close(); }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const papers = PAPERS();
  for (const { md, text } of papers) writeFileSync(path.join(ROOT, md), text);
  if (!process.argv.includes("--md")) await print(papers);
  console.log(papers.map((p) => `${p.md}\n${p.pdf}`).join("\n"));
}
