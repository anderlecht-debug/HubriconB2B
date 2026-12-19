#!/usr/bin/env node
/**
 * node scripts/trial/still.mjs [company] [--day 12] [--out folder] [--delivery wired] [--scale 2] [--gaps]
 *
 * The signed-in product on a proving-ground company, as its owner would see it that day: Today, Yours, the Record and
 * Settings at 1440x900, and Today on a phone, drawn by lib/owner_page.js from the trial's own store and photographed
 * with the Chromium this machine has. The company is invented and every screen says so. `--gaps` shows the owner of
 * round three: what they said on the call and in the app since, each built or heard.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { createRequire } from "node:module";
import { COMPANIES } from "./companies.mjs";
import { runTrial } from "./trial.mjs";
import { SIGNUP } from "./world.mjs";
import { GAPS } from "./gaps.mjs";
import { ownerView } from "../../lib/owner.js";
import { sayGap } from "../../lib/owner_gaps.js";
import { keepProposal, proposeLists } from "../../lib/own_propose.js";
import { ownerPage } from "../../lib/owner_page.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DAY = 86400000;

/**
 * The owner's view of a trial on its last day. With `gaps`, the owner is the one of round three (scripts/trial/gaps.mjs):
 * their three answers on the call are carried, they have kept the lists built from them, and they have said in the app
 * each gap that round three has them bring in a later month.
 */
export async function viewOf(trial, day, { gaps = false, ...extra } = {}) {
  const { store, startedAt } = trial.live, id = "trial";
  const now = new Date(Date.parse(`${SIGNUP}T15:00:00Z`) + day * DAY + 3600000);
  const inputs = await store.inputs(id);
  if (gaps) {
    const company = COMPANIES[trial.company], asOf = inputs.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
    const discovery = { bend: company.heard.bend, gaps: company.heard.gaps, wish: company.heard.wish };
    let said = [], kept = [];
    for (const g of GAPS[trial.company].filter((x) => typeof x.when === "number")) said = sayGap(said, g.said, new Date(now.getTime() - (7 - g.when) * DAY).toISOString()).list ?? said;
    const proposals = proposeLists({ inputs, asOf, discovery, kept: [] });
    for (const p of proposals.filter((x) => x.from === "discovery")) kept = keepProposal(kept, p.key, proposals, now.toISOString()).list ?? kept;
    inputs.setup = { ...inputs.setup, discovery, gaps: said };
    inputs.own = kept;
  }
  return ownerView({ inputs, calls: await store.calls(id), record: await store.record(id), log: await store.recent(id),
    owner: { name: trial.live.setup.owner, business: trial.live.setup.business, started_at: startedAt }, now, ...extra });
}

export function pageOf(view, { room = "home", width = 1440, phone = false } = {}) {
  const css = pathToFileURL(path.join(root, "assets", "hubricon.css")).href;
  const w = phone ? width - 24 : Math.min(1120, width - 64);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Hubricon.com</title>
<link rel="stylesheet" href="${css}"><link rel="stylesheet" href="${css.replace("hubricon.css", "owner.css")}"><style>body{margin:0}.ow-pulse i{animation:none!important}</style></head><body>
${ownerPage(view, { room, width: w, height: Math.round(w * (phone ? 1.9 : 0.69)), phone })}
</body></html>`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
  const key = args.find((a, i) => !a.startsWith("--") && !String(args[i - 1]).startsWith("--")) ?? "ashgrove";
  const day = Number(opt("--day", 12)), out = path.resolve(opt("--out", path.join(root, ".cache/trial/stills")));
  mkdirSync(out, { recursive: true });
  const trial = await runTrial({ company: COMPANIES[key], delivery: opt("--delivery", "as_built"), rebates: true, months: 0, days: day });
  const view = await viewOf(trial, day, { gaps: args.includes("--gaps") });
  const { chromium } = createRequire(import.meta.url)("playwright");
  const browser = await chromium.launch();
  for (const [name, o] of [["today", {}], ["yours", { room: "yours" }], ["record", { room: "record" }], ["settings", { room: "wiring" }], ["today-phone", { phone: true, width: 390 }]]) {
    const file = path.join(out, `${key}-${name}.html`);
    writeFileSync(file, pageOf(view, o));
    const page = await browser.newPage({ viewport: { width: o.width ?? 1440, height: o.phone ? 844 : 900 }, deviceScaleFactor: Number(opt("--scale", 1)) });
    await page.goto(pathToFileURL(file).href);
    await page.screenshot({ path: path.join(out, `${key}-${name}.png`), fullPage: Boolean(opt("--full", "")) || args.includes("--full") });
    await page.close();
  }
  await browser.close();
  console.log(`Wrote the stills to ${out}`);
}
