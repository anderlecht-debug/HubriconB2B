#!/usr/bin/env node
// The demo at hubricon.com/demo (docs/manual/DEMO.md) for Hagen's look and for the manual: every screen of the shared
// window, drawn by lib/demo_page.js exactly as assets/demo-app.js draws it, at the size of a laptop shared on a
// Google Meet, each where its motion lands, and the presenter beside them. The prospect (Trinity Produce Co., Rosa,
// Plano) and what they said are invented; the figures are Henderson Supply's sample, an invented distributor.
// Pages go to the system's temp folder; the screenshots to docs/review/demo-*.png.
//   node scripts/demo-still.mjs            pages and screenshots (needs Edge or Chrome installed)
//   node scripts/demo-still.mjs --pages    the pages only, and prints where they are
//   node scripts/demo-still.mjs --trade industrial   another trade's sample (lib/trades.js), shot as demo-industrial-*.png,
//                                          for an invented prospect in that trade
//   node scripts/demo-still.mjs --names    every trade's product names, each set in turn in an order line of the demo's
//                                          phone (between its picture and a two-digit quantity): lists any that takes
//                                          more than two lines there, and fails. Counting letters can't say
//                                          (scripts/trades.test.mjs): it's the width.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { BEATS, figuresFor } from "../lib/demo.js";
import { demoStage, presenterStrip } from "../lib/demo_page.js";
import { personalise } from "../lib/meet.js";
import { TRADES } from "../lib/trades.js";
import { withPhotos } from "../lib/hero_phone.js";
import { PROFILES } from "./fixtures/trades.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const WHO = { business: "Trinity Produce Co.", first: "Rosa", city: "Plano" };
// what Hagen typed in discovery: the spec's own example (section 14.4), an invented prospect
export const SAID = { accounts: "60", worth: "24000", lost: "Back in March, a diner. Didn't notice for a month.", how: "Texts to my cell, mostly after 9pm.",
  working: "It's a mess on Fridays.", tool: "Fresho", toolMonthly: "499", who: "Maria", hours: "3" };
// an invented prospect in each other trade, and what they said
const PROSPECTS = {
  food: { who: WHO, said: SAID },
  industrial: { who: { business: "Ridgeway Industrial Co.", first: "Mike", city: "Pasadena" },
    said: { ...SAID, lost: "Last spring, a fab shop. Didn't notice for six weeks.", how: "Calls to the counter, and emailed POs.", tool: "B2B Portal", toolMonthly: "350", who: "Dana" } },
  building: { who: { business: "Hartwell Lumber Co.", first: "Linda", city: "Arlington" },
    said: { ...SAID, lost: "In August, a roofer. Found out when his card bounced.", how: "Texts from the jobsite, and the yard counter.", tool: "Contractor Portal", toolMonthly: "300", who: "Tony" } },
  janitorial: { who: { business: "Castillo Clean Supply", first: "Rosa", city: "New Braunfels" },
    said: { ...SAID, lost: "A cleaning company, last winter. Went to a big-box account.", how: "Texts and voicemails, then my driver writes it up.", tool: "Supply Order Portal", toolMonthly: "250", who: "Marisol" } },
  metals: { who: { business: "Brennan Metals Co.", first: "Steve", city: "Mesquite" },
    said: { ...SAID, lost: "A trailer builder, in the spring. Went to a mill depot.", how: "Calls, and cut lists by email.", tool: "Quote Portal", toolMonthly: "275", who: "Ruben" } },
  packaging: { who: { business: "Delacroix Packaging Co.", first: "Andre", city: "Baytown" },
    said: { ...SAID, lost: "A bakery, back in June. Found a cheaper box guy.", how: "Emails and phone orders, typed in by hand.", tool: "Packaging Portal", toolMonthly: "225", who: "Keisha" } },
  electrical: { who: { business: "Kessler Electrical Supply", first: "Dave", city: "San Marcos" },
    said: { ...SAID, lost: "An electrician, in the summer. Never called to say why.", how: "Calls to the counter, and texts to my guys.", tool: "Job Order Portal", toolMonthly: "295", who: "Lupe" } },
  medical: { who: { business: "Harlan Medical Supply", first: "Carla", city: "Midland" },
    said: { ...SAID, lost: "A dental office, last spring. Went to one of the national houses.", how: "Faxes and phone calls, and some emails.", tool: "Clinic Order Portal", toolMonthly: "275", who: "Bianca" } },
  petroleum: { who: { business: "Pruitt Oil & Lube", first: "Wes", city: "Tyler" },
    said: { ...SAID, lost: "A trucking outfit, last fall. Started buying at the truck stop.", how: "Phone calls, and texts from the drivers.", tool: "Fleet Order Portal", toolMonthly: "250", who: "Shonda" } },
  electronics: { who: { business: "Navarro Electronics Supply", first: "Priya", city: "Round Rock" },
    said: { ...SAID, lost: "An AV installer, back in April. Went to an online house.", how: "Emails with part numbers, and calls.", tool: "Dealer Order Portal", toolMonthly: "325", who: "Kevin" } },
  printing: { who: { business: "Ellison Printing", first: "Gary", city: "Temple" },
    said: { ...SAID, lost: "A real estate office, last year. Went online for its cards.", how: "Emails, walk-ins, and texts with photos.", tool: "Web-to-Print Storefront", toolMonthly: "299", who: "Tammy" } },
  fabrication: { who: { business: "Kowalski Machine Works", first: "Hank", city: "Longview" },
    said: { ...SAID, lost: "A pump company, last spring. Took its work to a shop in Houston.", how: "Emailed drawings and POs, and calls.", tool: "Job Shop Portal", toolMonthly: "350", who: "Debbie" } },
  machinery: { who: { business: "Hargrove Pump Works", first: "Clint", city: "Midland" },
    said: { ...SAID, lost: "A pipeline outfit, two years back. Started buying knock-off parts.", how: "Calls from the field, and emailed part numbers.", tool: "Parts Portal", toolMonthly: "275", who: "Rhonda" } },
  controls: { who: { business: "Saldana Electronics", first: "Marisa", city: "Plano" },
    said: { ...SAID, lost: "A skid builder, last year. Moved its panels to a shop in Mexico.", how: "POs by email, and drawings with changes.", tool: "Build Order Portal", toolMonthly: "300", who: "Josh" } },
  auto: { who: { business: "Montalvo Auto Supply", first: "Abel", city: "Laredo" },
    said: { ...SAID, lost: "A body shop, back in May. The dealer started delivering to them.", how: "Phone calls all day, and the counter.", tool: "Shop Order Portal", toolMonthly: "250", who: "Yesenia" } },
  sporting: { who: { business: "Villarreal Sports Supply", first: "Nora", city: "McAllen" },
    said: { ...SAID, lost: "A school district, last spring. Went with a team dealer out of Dallas.", how: "Calls, texts, and coaches walking in.", tool: "Dealer Order Portal", toolMonthly: "200", who: "Tony" } },
  chemicals: { who: { business: "Trevino Specialty Chemicals", first: "Luis", city: "Odessa" },
    said: { ...SAID, lost: "A car wash chain, last summer. Went to a national brand on price.", how: "Emails, calls, and drivers asking at the dock.", tool: "Chemical Order Portal", toolMonthly: "250", who: "Darla" } },
  furnishings: { who: { business: "Galindo Home Furnishings", first: "Celia", city: "El Paso" },
    said: { ...SAID, lost: "An apartment group, last spring. Their new manager went with a national supplier.", how: "Calls from property managers, and emails with photos.", tool: "Showroom Order Portal", toolMonthly: "225", who: "Arturo" } },
  castings: { who: { business: "Delgado Foundry", first: "Hector", city: "Fort Worth" },
    said: { ...SAID, lost: "A valve maker, last year. Their buyer moved the patterns to a foundry in Mexico.", how: "Purchase orders by email, and calls when a pour runs late.", tool: "Pattern Order Portal", toolMonthly: "300", who: "Gloria" } },
  jewelry: { who: { business: "Quintero Jewelry Wholesale", first: "Yolanda", city: "Houston" },
    said: { ...SAID, lost: "A pawn shop chain, last year. Their new buyer went straight to an importer.", how: "Texts with photos, and calls from the counter.", tool: "Jewelry Order Portal", toolMonthly: "200", who: "Vanessa" } },
  plastics: { who: { business: "Okafor Plastics", first: "Denise", city: "Conroe" },
    said: { ...SAID, lost: "A sign company, last spring. Went to a big supplier with an online store.", how: "Emails with cut lists, and calls for sheet.", tool: "Cut List Portal", toolMonthly: "225", who: "Ray" } },
  commercial: { who: { business: "Garza Restaurant Equipment", first: "Rosa", city: "Laredo" },
    said: { ...SAID, lost: "A taqueria group, last year. Their new owner buys everything online.", how: "Texts with a photo of the broken part, and calls.", tool: "Parts Order Portal", toolMonthly: "180", who: "Hector" } },
  flowers: { who: { business: "Nguyen Wholesale Flowers", first: "Linda", city: "Houston" },
    said: { ...SAID, lost: "A grocery chain's floral department, last spring. They went to an importer direct.", how: "Texts at five in the morning, and voicemails.", tool: "Flower Order App", toolMonthly: "150", who: "Tony" } },
  marine: { who: { business: "Delgado Marine Supply", first: "Ruben", city: "Galveston" },
    said: { ...SAID, lost: "A shrimp boat fleet, last year. The new owners buy online.", how: "Calls from the dock, and texts with photos.", tool: "Boat Parts App", toolMonthly: "140", who: "Cindy" } },
  construction: { who: { business: "Pruitt Equipment & Parts", first: "Wade", city: "Odessa" },
    said: { ...SAID, lost: "A dirt contractor, last spring. The dealer started selling him parts direct.", how: "Calls from the job site, and photos of part numbers.", tool: "Parts Lookup App", toolMonthly: "190", who: "Kim" } },
  apparel: { who: { business: "Saldivar Fashion Wholesale", first: "Monica", city: "Dallas" },
    said: { ...SAID, lost: "A boutique chain, last year. They started buying straight from the mills.", how: "Texts with screenshots, and calls.", tool: "Line Sheet App", toolMonthly: "120", who: "Ana" } },
  foodmakers: { who: { business: "Arredondo Coffee Roasters", first: "Paula", city: "Austin" },
    said: { ...SAID, lost: "A coffee shop group, last spring. Went to a bigger roaster with an app.", how: "Texts and emails, and standing orders on paper.", tool: "Wholesale Order Form", toolMonthly: "95", who: "Nick" } },
  office: { who: { business: "Esparza Office Products", first: "Gary", city: "Fort Worth" },
    said: { ...SAID, lost: "A law firm, last fall. Moved to an online superstore.", how: "Emails, and calls when the toner runs out.", tool: "Supply Order Portal", toolMonthly: "150", who: "Beth" } },
  beverage: { who: { business: "Galvan Beverage Co", first: "Carlos", city: "San Antonio" },
    said: { ...SAID, lost: "A bar group, last summer. Went with a bigger house.", how: "Texts from the bars, and a rep who drives the route.", tool: "Route Order App", toolMonthly: "180", who: "Manny" } },
  valves: { who: { business: "Barrera Valve & Supply", first: "Arturo", city: "Houston" },
    said: { ...SAID, lost: "A pipeline company, last year. Went to a bigger maker overseas.", how: "Emails with part numbers, and calls from the field.", tool: "Order Entry Portal", toolMonthly: "200", who: "Jake" } },
  appliances: { who: { business: "Sandoval Appliance Parts", first: "Eddie", city: "Dallas" },
    said: { ...SAID, lost: "A property management company, last spring. Went to a big-box contractor desk.", how: "Calls and texts with model numbers.", tool: "Parts Order Portal", toolMonthly: "160", who: "Tina" } },
  ironworks: { who: { business: "Montoya Iron Works", first: "Ramon", city: "San Antonio" },
    said: { ...SAID, lost: "A home builder, last year. Started buying from a big yard in Houston.", how: "Texts with photos and measurements.", tool: "Quote Sheet App", toolMonthly: "90", who: "Lalo" } },
  labsupply: { who: { business: "Whitaker Scientific", first: "Neil", city: "Austin" },
    said: { ...SAID, lost: "A water lab, last year. Went to a national catalog.", how: "Emails with catalog numbers, and a few calls.", tool: "Catalog Order Portal", toolMonthly: "140", who: "Dana" } },
  toys: { who: { business: "Benavides Toy Co", first: "Rolando", city: "Houston" },
    said: { ...SAID, lost: "A toy store, last spring. Started buying from an online wholesaler.", how: "Emails, and photos of the empty shelf.", tool: "Order Desk App", toolMonthly: "75", who: "Becky" } },
};
const STAGE = { width: 1440, height: 900 };
// what a prospect might type in the Meet's chat at the live order (an invented message)
const TYPED = "hey its maria at joe's. need 3 salsa, 2 tortillas and some fryer oil. thx";

function page(html, { width, strip = false }) {
  const css = pathToFileURL(path.join(root, "assets", "hubricon.css")).href;
  const orderCss = pathToFileURL(path.join(root, "assets", "order.css")).href;
  const demoCss = pathToFileURL(path.join(root, "assets", "demo.css")).href;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Demo</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap">
<link rel="stylesheet" href="${css}"><link rel="stylesheet" href="${orderCss}"><link rel="stylesheet" href="${demoCss}"><style>body{margin:0;width:${width}px}.ow-pulse i{animation:none!important}</style></head>
<body class="dm-body${strip ? " dm-body-strip" : ""}"><div id="app">${html}</div></body></html>`;
}

function browser() {
  const tries = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"];
  return tries.find((p) => existsSync(p)) ?? null;
}

/** Every screen, in order, as the shared window draws it, and the presenter at two of them. */
export function demoShots(trade = "food") {
  const { who: WHO, said: SAID } = PROSPECTS[trade];
  const view = personalise(JSON.parse(readFileSync(path.join(root, ...TRADES[trade].file.split("/").filter(Boolean)), "utf8")), WHO);
  const tag = trade === "food" ? "demo" : `demo-${trade}`;
  // the sample's products photographed, as assets/demo-app.js draws them
  if (view.demo?.order) view.demo.order = withPhotos(view.demo.order, trade);
  const figures = figuresFor({}, view.demo.found, view.demo.made);
  // assets/demo-app.js sizes: the screen's width less its margins, up to 1280, and a tree 0.69 as tall
  const width = Math.min(1280, STAGE.width - 96), height = Math.round(Math.min(STAGE.height - 160, width * 0.69));
  // on the live order, Henderson's still shows an order as a prospect might type it; another trade's, its own example
  const ctx = (pos) => ({ view, answers: pos <= 1 ? { accounts: SAID.accounts, worth: SAID.worth, how: SAID.how, tool: SAID.tool } : SAID, figures, who: WHO,
    left: "4 min left", width, height, phone: false, askWho: true, live: trade === "food" && BEATS[pos].shows === "live" ? TYPED : "" });
  const shots = BEATS.map((b, pos) => ({ name: `${tag}-${String(pos + 1).padStart(2, "0")}-${b.shows}`, html: demoStage(pos, ctx(pos)), ...STAGE }));
  for (const shows of ["listen", "attack"]) {
    const pos = BEATS.findIndex((b) => b.shows === shows);
    shots.push({ name: `${tag}-presenter-${shows}`, html: presenterStrip(pos, ctx(pos)), width: 380, height: 1500, strip: true });
  }
  return shots;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = path.join(tmpdir(), "hubricon-demo");
  mkdirSync(dir, { recursive: true });
  const out = path.join(root, "docs", "review");
  mkdirSync(out, { recursive: true });
  const only = process.argv.includes("--pages");
  const exe = only ? null : browser();
  if (!only && !exe) { console.error("demo-still: no Chrome or Edge found; run with --pages for the pages only."); process.exit(1); }
  const at = process.argv.indexOf("--trade"), trade = at > 0 ? process.argv[at + 1] : "food";
  if (!PROSPECTS[trade]) { console.error(`demo-still: no trade "${trade}"; one of ${Object.keys(PROSPECTS).join(", ")}.`); process.exit(1); }
  if (process.argv.includes("--names")) {
    let cut = 0;
    for (const t of at > 0 ? [trade] : Object.keys(PROFILES)) {
      const s = demoShots(t)[BEATS.findIndex((b) => b.shows === "foundation")];
      const names = PROFILES[t].products.map(([, name]) => name);
      // once the page and Archivo itself have loaded (fonts.ready alone can resolve before Google's stylesheet declares
      // it, and then the fallback is measured), each name in the first order line beside a two-digit quantity
      const measure = `<script>addEventListener("load", async () => { const li = document.querySelector(".dm-stage .dm-phone-screen .or-lines li");
  const [, cell, qty] = li.children; const font = getComputedStyle(cell); await document.fonts.load(font.fontWeight + " " + font.fontSize + " Archivo");
  if (![...document.fonts].some((f) => f.family.replace(/"/g, "") === "Archivo" && f.status === "loaded")) return;
  qty.textContent = "× 10"; const cut = [];
  const two = 2 * parseFloat(font.lineHeight) + 1;
  for (const n of ${JSON.stringify(names)}) { cell.textContent = n; if (cell.offsetHeight > two) cut.push(n); }
  const at = (s) => document.querySelector(".dm-stage .dm-phone-screen " + s)?.getBoundingClientRect();
  document.querySelector(".dm-stage .dm-phone-screen .or-biz").textContent = "Southwest Industrial & Oilfield Supply Company";
  const screen = document.querySelector(".dm-stage .dm-phone-screen").getBoundingClientRect(), sug = at(".or-suggest"), go = at(".or-go"), first = at(".or-lines li");
  const hidden = [];
  if (!sug) hidden.push("there is no suggestion on the phone");
  else if (sug.top < screen.top || sug.bottom > go.top) hidden.push("the suggestion is not wholly on the screen above Repeat last order");
  else if (first.bottom > sug.top) hidden.push("the suggestion covers the last order");
  if (go.bottom > screen.bottom) hidden.push("Repeat last order is below the screen");
  document.body.dataset.cut = JSON.stringify(cut); document.body.dataset.hidden = JSON.stringify(hidden); });</script>`;
      const file = path.join(dir, `names-${t}.html`);
      writeFileSync(file, page(s.html, s).replace("</body>", `${measure}</body>`));
      const dom = execFileSync(exe, ["--headless=new", "--disable-gpu", `--window-size=${s.width},${s.height}`, "--force-device-scale-factor=1",
        "--virtual-time-budget=6000", "--dump-dom", pathToFileURL(file).href], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
      const found = dom.match(/data-cut="([^"]*)"/);
      if (!found) { console.error(`${t}: the phone didn't measure (no order line, or the fonts never loaded)`); cut++; continue; }
      const short = JSON.parse(found[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
      const hidden = JSON.parse((dom.match(/data-hidden="([^"]*)"/)?.[1] ?? "[]").replace(/&quot;/g, '"').replace(/&amp;/g, "&"));
      for (const n of short) console.log(`${t}: "${n}" takes more than two lines on the phone`);
      for (const h of hidden) console.log(`${t}: ${h}`);
      if (!short.length && !hidden.length) console.log(`${t}: all ${names.length} names fit, and the suggestion and Repeat last order show`);
      cut += short.length + hidden.length;
    }
    process.exit(cut ? 1 : 0);
  }
  for (const s of demoShots(trade)) {
    const file = path.join(dir, `${s.name}.html`);
    writeFileSync(file, page(s.html, s));
    if (only) { console.log(file); continue; }
    const shot = path.join(out, `${s.name}.png`);
    execFileSync(exe, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--window-size=${s.width},${s.height}`,
      "--force-device-scale-factor=1", "--virtual-time-budget=6000", `--screenshot=${shot}`, pathToFileURL(file).href], { stdio: "ignore" });
    console.log(`${s.name}: ${path.relative(root, shot)}`);
  }
}
