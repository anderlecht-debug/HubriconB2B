/**
 * What a person does on each surface, and what proves it worked. One entry a journey, run by scripts/verify/verify.mjs
 * at each width in WIDTHS (or `widths`); the signed-in app is for a desktop only (widthsOf). `go` is handed { page, url, world, shot, check, phone, context }:
 *   check(what, ok, saw)  one claim, in plain words, with what was seen when it is false
 *   shot(name)            a picture kept as evidence
 * An app journey can ask for its own company and day with `world` (appWorld in world.mjs). A booking journey that needs
 * Hagen's side too says `shared`: the funnel and the private page on one database (scripts/trial/teams.mjs).
 * Beside its own checks every journey fails on an uncaught error, an error in the console, a request to this machine
 * that failed, a broken picture, or a page wider than the screen.
 * Add a journey with the feature it proves. Never loosen a check to get one through: a failing check is a finding.
 */
import { PAGES } from "../build-pages.mjs";
import { BEATS } from "../../lib/demo.js";
import { readFile as readSheets } from "../../lib/formats.js";
import { rehearseLink } from "../../lib/rehearse.js";
import { checkKind } from "../../lib/ontology.js";
import { runAgent } from "../../lib/agent.js";
import { seatOf } from "../../lib/access.js";
import { rowsOnLists, settle, workAnswer } from "../../lib/work.js";
import { xlsxOf } from "../fixtures/xlsx.mjs";
import { readFile } from "node:fs/promises";
import { fileFor, redirectFor } from "./world.mjs";
import { PAPERS, paperFile } from "../trial/papers.mjs";
import { inventedList } from "../trial/teams.mjs";
import { manyTools } from "../trial/kept_bench.mjs";
import { MAX_OWN } from "../../lib/own.js";
import { ABOUT_WORDS, BUILD, openNear } from "./journeys_build.mjs";
import { TODAY } from "./journeys_today.mjs";
import { TOGETHER, toFolder } from "./journeys_together.mjs";
import { MADE } from "./journeys_made.mjs";

export const WIDTHS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
/** The widths a journey runs at. Hagen, 2026-12-22: "scrap the phone version. This should be desktop only." The public site, booking and the join page still open on a phone. */
export const widthsOf = (j) => (j.surface === "app" ? ["desktop"] : j.widths ?? Object.keys(WIDTHS));
/** The signed-in app. The sign-in screen wears the same class, and has no room. */
const APP = ".ow-app[data-room]";
/** On a phone the bar's search box opens from its button; on a desktop it is always there. True when it had to be opened. */
async function openSearch(page) {
  await page.waitForSelector(".ow-find", { state: "attached" });
  const opener = page.locator("[data-search-open]");
  if (!(await opener.isVisible())) return false;
  await opener.click();
  return true;
}
const FUNCTIONS = new Set(["/pay", "/mcp"]);
export const cleanUrl = (file) => `/${file.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "")}`.replace(/(.)\/$/, "$1");
/** Where an address on our own site leads: a page, a redirect or a function. False is a dead link. */
export const leadsSomewhere = (href, origin) => {
  const u = new URL(href, origin);
  return u.origin !== origin || FUNCTIONS.has(u.pathname) || Boolean(redirectFor(u) || fileFor(u.pathname));
};

const pageJourney = (path) => ({
  surface: "site", name: `page${path === "/" ? "-home" : path.replace(/\//g, "-")}`, says: `${path} opens, reads and links somewhere real`,
  async go({ page, url, check, shot }) {
    await page.goto(url + path, { waitUntil: "load" });
    check("the tab says Hubricon.com", (await page.title()) === "Hubricon.com", await page.title());
    const dead = [...new Set(await page.$$eval("a[href]", (as) => as.map((a) => a.href)))].filter((h) => /^https?:/.test(h) && !leadsSomewhere(h, url));
    check("every link on the page leads somewhere", dead.length === 0, dead.join(", "));
    const anchors = await page.$$eval('a[href^="#"]', (as) => as.map((a) => a.getAttribute("href").slice(1)).filter((id) => id && id !== "top" && !document.getElementById(id)));
    check("every jump link lands on this page", anchors.length === 0, anchors.join(", "));
    const words = (await page.locator("body").innerText()).trim();
    check("the page has words on it", words.length > 200, `${words.length} characters`);
    check("no price is on it", !/\$2,500|\$2,000\b/.test(words), words.match(/.{0,40}\$2,[05]00.{0,20}/)?.[0]);
    await shot("top");
    await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight / 2) { scrollTo({ top: y, behavior: "instant" }); await new Promise((r) => setTimeout(r, 60)); } });
    await shot("whole", { fullPage: true });
  },
});

/** Presses a button that saves a file, and reads that file back: { name, sheets: { [name]: lines } }. */
const saved = async (page, button) => {
  const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const { sheets } = await readSheets(await readFile(await file.path()), { apart: true });
  return { name: file.suggestedFilename(), sheets: Object.fromEntries(sheets.map((s) => [s.name, s.text.trim().split("\n")])) };
};

const fillApplication = async (page, { revenue, industry = "manufacturing" }) => {
  for (const [name, value] of Object.entries({ first: "Rosa", email: "rosa@example.com", business: "Trinity Metal Works" })) await page.fill(`[name=${name}]`, value);
  for (const [name, value] of Object.entries({ industry, revenue, team: "11_50", start: "month" })) await page.selectOption(`[name=${name}]`, value);
  await page.fill("[name=pain]", "Every Monday I go through invoices by hand to see who stopped ordering.");
};
const bookOne = async (page, url) => {
  await page.goto(`${url}/book`, { waitUntil: "load" });
  await fillApplication(page, { revenue: "1m_5m" });
  await page.click("#bk-next");
  await page.waitForSelector("#bk-book:not([hidden])");
  await page.locator("#bk-days label:visible").first().click();
  await page.click("#bk-book-go");
  await page.waitForURL(/\/book\/confirmed/);
  await page.waitForSelector("#bk-done:not([hidden])");
};
const DEMO_FOR = "/demo?for=Trinity%20Metal%20Works&first=Rosa&city=Plano";
const demoReady = (page) => page.waitForSelector(".wk-bar");

/** Intuit's own page, stood in for: this machine never reaches theirs. -> the addresses the app asked for */
async function intuitPage(page, url, app) {
  const asked = [];
  await page.context().route("https://appcenter.intuit.com/**", (r) => {
    const u = new URL(r.request().url()), back = (more) => `${url}/app?${new URLSearchParams({ state: u.searchParams.get("state"), ...more })}`.replace(/&/g, "&amp;");
    asked.push(u);
    return r.fulfill({ contentType: "text/html", body: `<!doctype html><html lang="en"><title>A stand-in</title><p>A stand-in for Intuit's page.</p><a href="${back({ code: app.intuit.code(), realmId: app.intuit.realm })}">Yes, connect</a> <a href="${back({ error: "access_denied" })}">No, take me back</a></html>` });
  });
  return asked;
}
/** A connection turned off: two presses, the second later than a double click and within five seconds, again if the machine was slow. */
async function turnOff(page, gone) {
  const unpressed = page.locator("[data-live-off]").filter({ hasText: /^\s*Turn it off\s*$/ });
  for (let tries = 0; tries < 5 && !(await gone.isVisible()); tries++) {
    await unpressed.click();
    await page.waitForTimeout(700);
    await page.click("[data-live-off]");
    await gone.or(unpressed).first().waitFor();
  }
  await gone.waitFor();
}

export const JOURNEYS = [
  ...PAGES.filter((p) => !/^(book\/|start)/.test(p.file)).map((p) => pageJourney(cleanUrl(p.file))),
  {
    surface: "book", name: "qualified", says: "a business that fits applies, picks a time and is confirmed",
    async go({ page, url, world, check, shot }) {
      await page.goto(`${url}/book`, { waitUntil: "load" });
      await fillApplication(page, { revenue: "1m_5m" });
      await shot("filled");
      await page.click("#bk-next");
      await page.waitForSelector("#bk-book:not([hidden])");
      const times = page.locator("#bk-days input[type=radio]:visible, #bk-days button:visible, #bk-days label:visible");
      check("times are offered on the same page", (await times.count()) > 0, "none");
      await times.first().click();
      await shot("times");
      await page.click("#bk-book-go");
      await page.waitForURL(/\/book\/confirmed/);
      await page.waitForTimeout(400);
      check("the confirmation names the day", /Monday|Tuesday|Wednesday|Thursday|Friday/.test(await page.locator("main").innerText()), (await page.locator("main").innerText()).slice(0, 200));
      check("one confirmation email was written", world.mails.length === 1, `${world.mails.length}`);
      await shot("confirmed");
    },
  },
  {
    surface: "book", name: "no-room-yet", shared: true, says: "an owner who presses join before there is a room gets a page that says so and waits, Hagen is asked for the link, and the same press then goes to the room",
    world: { now: () => new Date("2026-12-22T16:00:00Z"), access: async (r) => (/hagen=1/.test(r.headers.get("cookie") ?? "") ? "ok" : "signin") },
    allow: [/\b422\b/],   // a pasted link that is not a room is turned down on purpose
    async go({ page, world: w, check, shot, context }) {
      const ROOM = "https://meet.google.com/new-room-now", words = (p = page) => p.locator("main:visible").innerText();
      await page.clock.install({ time: new Date("2026-12-22T16:00:00Z") });
      await bookOne(page, w.url);
      const join = page.locator("#bk-join-a"), said = await join.innerText();
      check("days ahead the way in says when it is for", /^Join on \w{3}, Dec \d+ at \d+:\d\d [AP]M$/.test(said), said);
      check("the email says the same", w.mails[0].text.includes(`${said} CST: https://www.hubricon.com/join/`), w.mails[0].text.slice(0, 300));
      await shot("confirmed");
      // the link is the live site's; here the same address is on this machine
      const at = w.url + new URL(await join.getAttribute("href")).pathname, [meet] = await w.sql("select id, starts_at from meets");
      const press = async () => { const r = await page.request.get(at, { maxRedirects: 0 }); return [r.status(), r.headers().location ?? null]; };
      check("the button is that demo's own address", at.endsWith(`/join/${meet.id}`), at);

      const owner = await context.newPage(), left = [];
      owner.on("request", (r) => { if (r.url().startsWith("https://meet.google.com/")) left.push(r.url()); });
      await owner.goto(at, { waitUntil: "load" });
      await owner.waitForFunction(() => document.querySelector("[data-said]")?.textContent);
      const early = await words(owner), when = await page.locator("#bk-when").evaluate((el) => el.firstChild.textContent);
      check("pressed early, it is the right place and says when", /You're in the right place/.test(early) && early.includes(when), early);
      check("nothing of ours is on it", !/google|settings|admin|\$/i.test(early), early);
      const see = async (name, p) => {
        await p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))).then(() => {}));   // the panel slides in: measured where it lands
        const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        check(`${name} is no wider than the screen`, over <= 1, `${over}px too wide`);
        await p.screenshot({ path: await shot.path(name) });
      };
      await see("early", owner);
      const start = new Date(meet.starts_at).getTime();
      w.setNow(start - 5 * 60e3);
      await owner.reload({ waitUntil: "load" });
      check("minutes before, it says to stay and how to reach us", /Your call starts soon/.test(await words(owner)) && /hagen\.simmons@hubricon\.com/.test(await words(owner)), await words(owner));
      await see("soon", owner);
      w.setNow(start + 4 * 60e3);
      await owner.clock.runFor(9000);
      await owner.waitForFunction(() => /Sorry to keep you waiting/.test(document.body.innerText));
      check("once its time has come the page says so by itself", true);
      await see("late", owner);
      check("no owner was sent anywhere yet", left.length === 0, left.join(" "));

      // Hagen's side: the day before, on the page he opens first
      w.setNow("2026-12-22T16:05:00Z");
      await context.addCookies([{ name: "hagen", value: "1", url: w.url }]);
      await page.goto(`${w.url}/admin`, { waitUntil: "load" });
      await page.waitForSelector("[data-room-ask]");
      const ask = await page.locator("[data-room-ask]").innerText(), box = await page.locator("#cp-ask").boundingBox();
      check("Today names the demo and says how to get a link", /Trinity Metal Works/.test(ask) && /New meeting/.test(ask) && /Create a meeting for later/.test(ask), ask);
      check("the box is on the first screen", box.y + box.height <= page.viewportSize().height, JSON.stringify(box));
      await shot("asked-today");
      await page.goto(`${w.url}/admin#meet=${meet.id}`, { waitUntil: "load" });
      await page.waitForSelector("[data-booked]");
      check("the demo itself asks too, once", (await page.locator("[data-room-ask]").count()) === 1 && !/No shared Meet link/.test(await words()), await words());
      await shot("asked-one");
      await page.goto(`${w.url}/admin#demos`, { waitUntil: "load" });
      await page.waitForSelector("[data-coming] tbody tr");
      await shot("asked-demos");
      await page.fill("#cp-ask", "https://zoom.us/j/123456");
      await page.click("[data-room-ask-form] [type=submit]");
      await page.waitForFunction(() => /isn't a Google Meet link/.test(document.querySelector("p[data-room-ask-said]")?.textContent ?? ""));
      check("what he pasted is still there to mend", (await page.inputValue("#cp-ask")) === "https://zoom.us/j/123456", await page.inputValue("#cp-ask"));
      check("and nothing was kept", (await press())[0] === 200, JSON.stringify(await press()));
      await shot("refused");
      await page.fill("#cp-ask", " meet.google.com/new-room-now?authuser=0 ");
      await page.click("[data-room-ask-form] [type=submit]");
      await page.waitForSelector("[data-coming] [data-join-call]");
      check("the box is gone and it says what happened", !(await page.locator("[data-room-ask]").count()) && /Saved\./.test(await page.locator("[data-room-ask-said]").innerText()), await words());
      check("one button goes into the room, with what lets the owner in", (await page.locator("[data-coming] [data-join-call]").getAttribute("href")) === ROOM && /signed in to the Google account that made the link/.test(await page.locator("[data-coming]").innerText()), await page.locator("[data-coming]").innerText());
      const row = await page.locator("[data-coming] [data-join-call]").boundingBox();
      check("that button is on the screen without sliding the table", row.x >= 0 && row.x + row.width <= page.viewportSize().width, JSON.stringify(row));
      await shot("room-set");

      check("the same press goes to the room", JSON.stringify(await press()) === JSON.stringify([302, ROOM]), JSON.stringify(await press()));
      w.setNow(start + 5 * 60e3);
      await owner.clock.runFor(9000);
      for (let i = 0; i < 50 && !left.length; i++) await new Promise((ok) => setTimeout(ok, 100));
      check("the owner still waiting was taken there by the page itself", left[0] === ROOM, left.join(" "));
      await page.goto(`${w.url}/admin#today`, { waitUntil: "load" });
      await page.waitForSelector("[data-try]");
      check("Today asks for nothing now", !(await page.locator("[data-room-ask]").count()), "still asks");
      await shot("today-after");
    },
  },
  {
    surface: "book", name: "join-page", shared: true, says: "the address to join a moved, cancelled, passed, unknown or failing call says which it is and what to do",
    world: { now: () => new Date("2026-12-22T16:00:00Z") },
    allow: [/\b404\b/, /\b503\b/],
    async go({ page, world: w, check, shot }) {
      const ID = "00000000-0000-4000-a000-000000000001", main = () => page.locator("main").innerText();
      await w.sql("insert into meets (id, business, first_name, tz, starts_at, moved_at) values ($1, 'Bluff Gear', 'Rosa', 'America/New_York', '2026-12-23T20:00:00Z', '2026-12-22T15:00:00Z')", [ID]);
      const open = async (name, heading, more, id = ID) => {
        await page.goto(`${w.url}/join/${id}`, { waitUntil: "load" });
        const text = await main();
        check(`${name}: ${heading}`, text.includes(heading) && more.test(text), text);
        check(`${name}: how to reach us`, /hagen\.simmons@hubricon\.com/.test(text), text);
        await shot(name, { fullPage: true });
      };
      await open("moved", "Your call was moved.", /Wednesday, December 23 at 2:00 PM[\s\S]*Central Time/);
      await w.sql("update meets set cancelled_at = '2026-12-22T15:30:00Z'");
      await open("cancelled", "This call was cancelled.", /Book a new time/);
      await w.sql("update meets set cancelled_at = null, starts_at = '2026-12-21T20:00:00Z'");
      await open("passed", "This call's time has passed.", /Book a new time/);
      await open("unknown", "We couldn't find your call.", /Book a call/, "00000000-0000-4000-a000-0000000000ff");
      await w.sql("alter table meets rename to meets_away");
      await open("failing", "Your call didn't load.", /The fault is ours, not your link[\s\S]*Try again/i);
      await w.sql("alter table meets_away rename to meets");
      await page.click("[data-again]");
      await page.waitForFunction(() => /time has passed/.test(document.body.innerText));
      check("Try again opens it once it answers", true);
    },
  },
  {
    surface: "book", name: "changed-elsewhere", says: "a call moved or cancelled on another device shows as it is now, and booking again needs no second form",
    async go({ page, url, world, check, shot }) {
      await bookOne(page, url);
      const m = new URL(page.url()).searchParams.get("m"), shown = () => page.locator("main").innerText();
      const send = (body) => page.request.post(`${url}/api/book`, { data: body });
      const { times } = await (await send({ times: { token: m } })).json(), to = times.at(-1).at;
      await send({ move: { token: m, at: to } });
      await page.reload({ waitUntil: "load" });
      await page.waitForSelector("#bk-done:not([hidden])");
      const day = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "long", month: "long", day: "numeric" }).format(new Date(to));
      check("the new day is shown", (await shown()).includes(day), await shown());
      await page.goto(`${url}/book`, { waitUntil: "load" });
      await page.waitForSelector("#bk-notice:not([hidden])");
      check("the booking page says they already have a call", (await page.locator("#bk-notice").innerText()).includes(day), await page.locator("#bk-notice").innerText());
      await shot("already-booked");
      await page.click("#bk-notice a");
      await page.waitForSelector("#bk-done:not([hidden])");
      await send({ cancel: { token: m } });
      await page.reload({ waitUntil: "load" });
      await page.waitForSelector("#bk-cancelled:not([hidden])");
      check("a cancelled call is not shown as booked", !(await page.locator("#bk-done").isVisible()), "still shows the call");
      await shot("cancelled");
      await page.click("#bk-cancelled a.btn");
      await page.waitForSelector("#bk-days input[type=radio]", { state: "attached" });
      check("a new time is one press away, with no second form", !(await page.locator("#bk-apply").isVisible()), "the empty form opened");
      check("one application was made", world.store.state.applications.length === 1, `${world.store.state.applications.length}`);
    },
  },
  {
    surface: "book", name: "many-links", says: "an old link, a new tab or a slow server never hides or loses the call they have",
    async go({ page, url, context, check, shot }) {
      await bookOne(page, url);
      const m = new URL(page.url()).searchParams.get("m"), call = `${url}/book/confirmed?m=${m}`;
      const when = await page.locator("#bk-when").innerText();
      await page.goto(`${url}/book/confirmed?m=${"x".repeat(64)}`, { waitUntil: "load" });
      await page.waitForSelector("#bk-none:not([hidden])");
      await page.goto(`${url}/book/confirmed`, { waitUntil: "load" });
      await page.waitForSelector("#bk-done:not([hidden])");
      check("a dead link leaves the live call alone", (await page.locator("#bk-when").innerText()) === when, await page.locator("#bk-when").innerText());
      await page.route("**/api/book", async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
      await page.goto(call, { waitUntil: "load" });
      await page.waitForTimeout(400);
      check("a slow server still shows the call at once", await page.locator("#bk-done").isVisible(), "blank");
      // the link from the email, in a tab that has kept nothing
      const tab = await context.newPage();
      await tab.route("**/api/book", (r) => r.fulfill({ status: 500, body: "{}" }));
      await tab.goto(call, { waitUntil: "load" });
      await tab.waitForSelector("#bk-none:not([hidden])");
      check("a failing server is not called a missing booking", /didn't load/.test(await tab.locator("#bk-none").innerText()), await tab.locator("#bk-none").innerText());
      await tab.unroute("**/api/book");
      await tab.goto(call, { waitUntil: "load" });
      await tab.click("#bk-cancel");
      await tab.click("#bk-cancel-yes");
      await tab.click("#bk-cancelled a.btn");
      await tab.waitForSelector("#bk-days input[type=radio]", { state: "attached" });
      check("cancelled from the email, a new time needs no second form", !(await tab.locator("#bk-apply").isVisible()), "the empty form opened");
      await shot("kept");
    },
    allow: [/\b500\b/, /\b404\b/],
  },
  {
    surface: "book", name: "add-file", says: "the link to add an export before the call opens on the drop box, with nothing to pay",
    async go({ page, url, check, shot }) {
      await bookOne(page, url);
      await page.goto(new URL(await page.getAttribute("#bk-file-link", "href"), url).href, { waitUntil: "load" });
      await page.waitForTimeout(300);
      const drop = await page.locator(".sp-a").boundingBox();
      check("the drop box is on the first screen", drop && drop.y < page.viewportSize().height, JSON.stringify(drop));
      const noPay = async (when) => { const t = await page.locator("main").innerText(); check(`nothing asks for payment ${when}`, !/checkout|pay here|agreed on/i.test(t), t.match(/.{0,60}(?:checkout|pay here|agreed on).{0,40}/i)?.[0]); };
      await noPay("before the call");
      await shot("drop");
      await page.setInputFiles("#drop-file", "scripts/fixtures/henderson/MADE-UP-henderson-invoice-lines.csv");
      await page.waitForSelector("#found:not([hidden])");
      await noPay("once the file is read");
      await shot("read");
    },
  },
  {
    surface: "book", name: "long-words", says: "a long link pasted as an answer does not push the times off the screen",
    async go({ page, url, shot, check }) {
      await page.goto(`${url}/book`, { waitUntil: "load" });
      await fillApplication(page, { revenue: "1m_5m" });
      await page.fill("[name=pain]", `https://docs.example.com/spreadsheets/${"a1B2c3D4".repeat(24)}`);
      await page.click("#bk-next");
      await page.waitForSelector("#bk-book:not([hidden])");
      check("times are offered", (await page.locator("#bk-days label:visible").count()) > 0, "none");
      const over = await page.evaluate(() => { const p = document.querySelector("#bk-map"); return p.scrollWidth - p.clientWidth; });
      check("their words stay inside the page", over <= 1, `${over}px past the edge`);
      await shot("times");
    },
  },
  {
    surface: "book", name: "small-shop", says: "the smallest shop on the list is offered times like any other",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/book`, { waitUntil: "load" });
      await fillApplication(page, { revenue: "under_250k" });
      await page.click("#bk-next");
      await page.waitForSelector("#bk-book:not([hidden])");
      check("times are offered", (await page.locator("#bk-days label:visible").count()) > 0, "none");
      await shot("times");
    },
  },
  {
    surface: "book", name: "other-trade", says: "a business of a kind we don't sell to is told so and offered no time, however large",
    async go({ page, url, world, check, shot }) {
      await page.goto(`${url}/book`, { waitUntil: "load" });
      await fillApplication(page, { revenue: "over_20m", industry: "health" });
      await page.click("#bk-next");
      await page.waitForURL(/not-a-fit/);
      check("it says who we take on", /manufacturers, wholesalers and makers/.test(await page.locator("main").innerText()), await page.locator("main").innerText());
      check("nothing was sent", world.mails.length === 0, `${world.mails.length}`);
      await shot("answer");
    },
  },
  {
    surface: "book", name: "empty", says: "an empty application says what is missing and stays put",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/book`, { waitUntil: "load" });
      await page.click("#bk-next");
      await page.waitForTimeout(300);
      check("it says what is missing", (await page.locator("#bk-error").innerText()).trim().length > 0, "the error line is empty");
      check("it stays on the application", await page.locator("#bk-apply").isVisible(), page.url());
      await shot("error");
    },
  },
  {
    surface: "demo", name: "walk", says: "the arrow key shows every screen, each fits the window, and none shows the price",
    widths: ["desktop"],
    async go({ page, url, check, shot }) {
      await page.goto(url + DEMO_FOR, { waitUntil: "load" });
      await demoReady(page);
      const seen = new Set();
      for (let i = 0; i < BEATS.length; i++) {
        await page.waitForTimeout(700);
        const at = `screen ${i + 1} (${BEATS[i].shows})`;
        const s = await page.evaluate(() => ({ text: document.querySelector("#app").innerText, tall: document.documentElement.scrollHeight - innerHeight }));
        check(`${at} has words on it`, s.text.trim().length > 40, s.text);
        check(`${at} is not the one before`, !seen.has(s.text), "same words as an earlier screen");
        check(`${at} fits a laptop without scrolling`, s.tall <= 1, `${s.tall}px too tall`);
        check(`${at} shows no price`, !/\$\s?2,[05]00/.test(s.text), s.text.match(/.{0,30}\$\s?2,[05]00/)?.[0]);
        seen.add(s.text);
        await shot(`${String(i + 1).padStart(2, "0")}-${BEATS[i].shows}`);
        await page.keyboard.press("ArrowRight");
      }
      for (let i = 0; i < BEATS.length; i++) await page.keyboard.press("ArrowLeft");
      await page.waitForTimeout(500);
      check("the back arrow returns to the first screen", (await page.locator("#app").innerText()) === [...seen][0], "a different first screen");
    },
  },
  {
    surface: "demo", name: "presenter", says: "what the rep types in their window shows on the shared one, and one key moves both",
    widths: ["desktop"],
    async go({ page, url, context, check, shot }) {
      await page.goto(`${url}/demo`, { waitUntil: "load" });
      await demoReady(page);
      const mine = await context.newPage();
      await mine.goto(`${url}/demo#presenter`, { waitUntil: "load" });
      const business = mine.locator('input[name="business"], input[data-who="business"]').first();
      await business.fill("Trinity Metal Works");
      await page.waitForTimeout(400);
      check("the prospect's name appears on the shared window", (await page.locator("#app").innerText()).includes("Trinity Metal Works"), (await page.locator("#app").innerText()).slice(0, 120));
      const before = await page.locator("#app").innerText();
      await mine.locator("body").click({ position: { x: 3, y: 3 } });
      await mine.keyboard.press("ArrowRight");
      await page.waitForTimeout(600);
      check("a key in the presenter moves the shared window", (await page.locator("#app").innerText()) !== before, "it did not move");
      await mine.screenshot({ path: await shot.path("presenter") });
      await shot("shared");
    },
  },
  {
    surface: "demo", name: "rehearse", says: "a rehearsal is marked, fills itself, acts out the save and sends nothing",
    widths: ["desktop"],
    async go({ page, url, context, check, shot }) {
      const sent = [];
      context.on("request", (r) => { if (r.method() !== "GET" || new URL(r.url()).pathname.startsWith("/api/")) sent.push(`${r.method()} ${r.url()}`); });
      const address = url + rehearseLink({ business: "Whitlow Sheet Metal", first: "Dale", city: "Waco", trade: "metals", file: true });
      await page.goto(address, { waitUntil: "load" });
      await demoReady(page);
      check("the shared window says it is practice", (await page.locator(".dm-tag.is-practice").innerText()) === "PRACTICE", "no mark");
      const mine = await context.newPage();
      await mine.goto(`${address}#presenter`, { waitUntil: "load" });
      await mine.click("[data-fill-answers]");
      check("an owner's answers fill themselves in", (await mine.locator("textarea, input").evaluateAll((els) => els.filter((e) => e.value.length > 10).length)) >= 3, "too few filled");
      await mine.click("[data-save-answers]");
      await mine.waitForTimeout(400);
      check("saving is acted out", /practice|real demo/i.test(await mine.locator("body").innerText()), (await mine.locator("body").innerText()).slice(-300));
      check("nothing was sent anywhere", sent.length === 0, sent.join(", "));
      await mine.screenshot({ path: await shot.path("presenter") });
      await page.goto(`${url}/demo`, { waitUntil: "load" });
      await demoReady(page);
      check("a real demo opened after it has none of it", !/Whitlow|PRACTICE/.test(await page.locator("body").innerText()), "the rehearsal carried over");
      await shot("after");
    },
  },
  {
    surface: "app", name: "rooms", says: "a signed-in owner opens every room from the bar and the menu",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      const rooms = await page.$$eval("[data-room][href]", (as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
      check("there are rooms to open", rooms.length >= 2, rooms.join(" "));
      for (const r of rooms) {
        await page.evaluate((h) => { location.hash = h; }, r);
        await page.waitForTimeout(500);
        check(`${r} opens with words on it`, (await page.locator(APP).innerText()).length > 120, await page.locator(APP).innerText());
        await shot(r.slice(1));
      }
    },
  },
  {
    surface: "app", name: "gap", says: "an owner says a gap in their own words and lands on what was built from it: the drawing of what it stands on and what it found; they turn it on there, and it is on after a reload and on Today",
    async go({ page, url, check, shot }) {
      const words = "Norden put fasteners up again and I only saw it when the bill came. Which suppliers went up on me, and on what?", name = "Suppliers that went up";
      const at = page.locator(`[data-build="${name}"]`), boxes = (label) => page.locator(".bw-c", { hasText: label }).locator(".bw-n");
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.waitForSelector("[data-gap-words]");
      await page.fill("[data-gap-words]", words);
      await page.click("[data-gap-form] button[type=submit]");
      // the nearest there is, said by what each shows, before any of it opens (lib/nearest.js)
      await page.locator("[data-near-screen]").waitFor();
      const held = await page.locator("[data-near-screen]").innerText(), first = page.locator("[data-near]").first();
      check("their words are on it, and up to three to open, each with what it shows and who is on it today", held.includes(words) && /Is it one of these\?/.test(held) && !/no ready list/.test(held) && (await page.locator("[data-near]").count()) <= 3 && /Suppliers that went up\s+Items whose cost on your supplier bills rose[\s\S]*\d+ items? today: /.test(await first.innerText()), held);
      check("nothing is open, and no sentence is about their words", (await page.locator("[data-build], [data-bs-table], [data-bs-on]").count()) === 0 && !ABOUT_WORDS.test(held), held);
      check("each has the one button, and beside them, in sight without a scroll and no louder, is their own AI with their words", (await page.locator("[data-near] button").allInnerTexts()).every((t) => t === "Open this one") && /Or have it built[\s\S]*Ask your Claude/.test(await page.locator(".nr-none").innerText()) && (await page.evaluate(() => { const a = document.querySelector(".nr").getBoundingClientRect(), b = document.querySelector(".nr-none").getBoundingClientRect(), c = document.querySelector(".nr-none button"), d = document.querySelector("[data-near] button"); return b.left >= a.right && b.bottom <= innerHeight && getComputedStyle(c).backgroundColor === getComputedStyle(d).backgroundColor; })) && (await page.locator(".nr-none [data-mcp-open]").getAttribute("data-words")) === words, await page.locator(".nr-none").innerText());
      await shot("held-up");
      await openNear(page, name);
      await at.waitFor();
      check("its address names it, and it is ready, not on", new URLSearchParams(page.url().split("?")[1]).get("build") === name && (await at.getAttribute("data-build-state")) === "ready", page.url());
      check("their own words are on it", (await page.locator(".tp-l .hb-said").first().innerText()).includes("Norden put fasteners up again"), "not shown");
      check("it says it is being tried, on rows of their own, and that turning it on sends nothing", /Trying it on your numbers/.test(await at.innerText()) && (await at.locator("[data-bs-table] tbody tr:visible").count()) > 1 && (await page.locator(".hb-safe").innerText()) === "Turning it on sends nothing.", await at.innerText());
      await shot("ready");
      const said = await page.locator(".tp-l").first().innerText();
      check("nothing on it is about their words, and nothing claims to run yet", !ABOUT_WORDS.test(said) && !/Running|\bOn, every/.test(await at.innerText()), said);
      await page.locator('[data-bs-tab="map"]').click();
      check("it is drawn from their files, through their business, to where it shows", (await boxes("Your files").count()) >= 1 && (await boxes("Your business").count()) >= 1 && (await boxes("What we built").count()) === 1 && (await boxes("Where you see it").count()) >= 1, await page.locator("#bs-p-map").innerText());
      await boxes("What we built").first().click();
      const trace = page.locator("[data-trace]"), here = page.locator(".hb-fol .is-here");
      await trace.locator(".bw-so").waitFor();
      const so = await trace.locator(".bw-so").innerText(), figures = (await trace.locator("tbody .is-n").allInnerTexts()).filter(Boolean);
      check("one of them is followed back to lines of their files, in the figures its sentence says", figures.length >= 2 && figures.some((f) => so.includes(f)) && /line \d|lines/.test(await trace.locator(".bw-src").first().innerText()), `${figures.join(" ")} | ${so}`);
      await page.waitForTimeout(900);   // its lines are drawn in as it opens
      await shot("drawn", { fullPage: true });
      await page.locator(".hb-fol a[data-bs-go]").first().click();
      await page.waitForFunction((was) => { const now = document.querySelector("[data-trace] .bw-so")?.textContent; return now && now !== was; }, so);
      check("another one picked is followed instead", (await here.count()) === 1 && (await here.innerText()).includes(await trace.locator(".bw-so").innerText()), await here.innerText());
      await page.locator("[data-bs-on]").click();
      await page.waitForFunction(() => document.querySelector("[data-build]")?.dataset.buildState === "on");
      check("turned on, the same screen says so and when it shows", /^Suppliers that went up is on\. It's on Today, every Monday\./.test(await page.locator("[data-yours-said]").innerText()), await page.locator("[data-yours-said]").innerText());
      await page.reload({ waitUntil: "load" });
      await at.waitFor();
      check("it is still on after a reload", (await at.getAttribute("data-build-state")) === "on", await at.getAttribute("data-build-state"));
      await shot("on", { fullPage: true });
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      const row = page.locator(`[data-built-row="${name}"]`);
      await row.waitFor();
      check("Built has it on a row of its own, with their words, running", (await row.getAttribute("data-state")) === "on" && (await row.innerText()).includes("Norden put fasteners up again"), await row.innerText());
      await shot("built", { fullPage: true });
      await row.locator("th a").click();
      await at.waitFor();
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="list:Suppliers that went up"]').click();
      await page.locator("[data-td-of] [data-td-row]").first().click();
      check("Today has it at once, whatever its day, with a price to set on its first row", (await page.locator("[data-td-use]").count()) === 1, await page.locator(APP).innerText());
      await shot("today");
    },
  },
  {
    surface: "app", name: "build-waits", says: "a list that waits on a file is drawn with that file's box open, says which file, and offers the button that sends it",
    async go({ page, url, world, check, shot }) {
      await world.app.keep({ name: "Running low", asked: "what is getting low before a new order would arrive", recipe: "running_low", inputs: {} });
      await page.goto(`${url}/#business?build=Running+low`, { waitUntil: "load" });
      const at = page.locator('[data-build="Running low"]');
      await at.waitFor();
      check("it says it waits, and nothing is claimed for it", (await at.getAttribute("data-build-state")) === "waits" && (await page.locator("[data-found]").count()) === 0, await at.innerText());
      check("the file it waits on is the open box", /stock/i.test(await page.locator(".bw-c", { hasText: "Your files" }).locator(".bw-n.is-open").innerText()), await page.locator("[data-wiring]").innerText());
      check("the button sends that file", (await at.locator("[data-upload]").count()) === 1 && /stock count/i.test(await at.locator(".yr-need").innerText()), await at.innerText());
      await page.waitForTimeout(300);
      await shot("waits", { fullPage: true });
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      const row = page.locator('[data-built-row="Running low"]');
      await row.waitFor();
      check("its row in Build has the same button", (await row.getAttribute("data-state")) === "waits" && (await row.locator("[data-upload]").count()) === 1, await row.innerText());
      await shot("built");
    },
  },
  {
    surface: "app", name: "gap-meant", says: "an owner starts from an example about their own business, which opens at once; then says one that could be two lists, one nothing here is near, and puts their words back in the box to say it a different way",
    async go({ page, url, check, shot }) {
      const say = async (words) => {
        if (words) await page.fill("[data-gap-words]", words);
        await page.click("[data-gap-form] button[type=submit]");
      }, back = async () => { await page.goto(`${url}/#built`, { waitUntil: "load" }); await page.waitForSelector("[data-gap-words]"); }, built = page.locator("[data-build]"), near = page.locator("[data-near-screen]");
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.waitForSelector("[data-gap-words]");
      // the screen is in parts: the talk down the left, what is built to the right of it. Nothing they must read or answer is under the table or out of sight.
      const inSight = async (sel) => { const b = await page.locator(sel).first().boundingBox(), t = await page.locator(".bt-all").boundingBox(), v = page.viewportSize(); return { ok: Boolean(b && t) && b.x + b.width <= t.x && b.y >= 0 && b.y + b.height <= v.height, saw: `${JSON.stringify(b)} beside ${JSON.stringify(t)}` }; };
      const box = await inSight("[data-gap-words]");
      check("the box they say it in is beside everything built, and in sight", box.ok, box.saw);
      await page.locator("[data-gap-try]").first().click();
      check("an example goes in the box, to be sent by them", (await page.inputValue("[data-gap-words]")).length > 10, await page.inputValue("[data-gap-words]"));
      await say();
      await built.waitFor();
      await back();
      // two lists it could as well be: both with what they show
      await say("who is late paying");
      await near.waitFor();
      const two = await near.innerText();
      check("words that could be two lists show both, each said by what it shows, and nothing is open", /Slow to pay\s+Customers who take over \d+ days to pay/.test(two) && /past their due day/.test(two) && (await built.count()) === 0 && !ABOUT_WORDS.test(two), two);
      await shot("which-one");
      await openNear(page, "Slow to pay");
      await page.locator('[data-build="Slow to pay"]').waitFor();
      check("the one they press is the one that opens", (await built.count()) === 1, `${await built.count()} open`);
      await back();
      const less = "my guys never get the packing right";
      await say(less);
      await near.waitFor();
      const no = await near.innerText();
      check("one nothing here is near is said so, with their words kept and the way to have it built", /There's no ready list for that[\s\S]*Ask your Claude/.test(no) && no.includes(less) && (await near.locator("[data-gap-open]").count()) === 0 && (await near.locator(".nr-none [data-mcp-open]").count()) === 1 && !ABOUT_WORDS.test(no), no);
      for (const size of [{ width: 1440, height: 900 }, { width: 1280, height: 720 }]) {
        await page.setViewportSize(size);
        await page.waitForTimeout(500);   // a new width draws the page again, once, 150 ms after it (assets/owner-app.js)
        const m = await page.evaluate(() => ["[data-gap-words]", ".hb-said", ".nr-t", ".nr-none [data-mcp-open]"].map((sel) => { const b = document.querySelector(sel)?.getBoundingClientRect(); return b && { sel, y: b.y, bottom: b.bottom }; }));
        check(`at ${size.width}, what was said, the answer and what to do next are all in sight without a scroll`, m.every((b) => b && b.y >= 0 && b.bottom <= size.height), JSON.stringify(m));
      }
      await shot("asked");
      check("their words are in the box to change", (await page.inputValue("[data-gap-words]")) === less, await page.inputValue("[data-gap-words]"));
      // an ask that is that list and nothing more opens it straight away, still off, with the way back to the others
      await say("which items sell slowest");
      const slow = page.locator('[data-build="Slowest sellers"]');
      await slow.waitFor();
      check("a list that is all of what they said opens straight away, and is not on", (await slow.getAttribute("data-build-state")) === "ready" && (await page.locator(".tp-l .hb-said").first().innerText()).includes("which items sell slowest"), await slow.getAttribute("data-build-state"));
      await shot("straight");
      await page.getByRole("link", { name: "See the others I have ready" }).click();
      await near.waitFor();
      check("the others are one press away", /Is it (?:one of these|this one)\?/.test(await near.innerText()), await near.innerText());
      await back();
      check("the first way of saying it is gone", !(await page.locator(".bt-all").innerText()).includes("packing"), "both kept");
      check("each thing they said is a row of the one table", (await page.locator(".bt-all").innerText()).includes("which items sell slowest"), await page.locator(".bt-all").innerText());
    },
  },
  {
    surface: "app", name: "intro", says: "someone new does the four jobs of the introduction on their own business, each marked done as it happens; put away it stays away, and the menu brings it back",
    async go({ page, url, context, check, shot }) {
      const strip = page.locator("[data-intro-strip]"), done = page.locator("[data-intro-strip].is-done"), next = page.locator("[data-intro-strip] [data-intro-go]");
      const onBox = (sel) => page.waitForFunction((s) => document.activeElement?.matches(s), sel);
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.locator("[data-intro] [data-intro-go]").waitFor();
      check("nothing is done yet", /Next to try, 1 of 4/i.test(await page.locator("[data-intro]").innerText()), await page.locator("[data-intro]").innerText());
      await shot("today");
      // a job started out of order leaves the first one to do
      await page.evaluate(() => { location.hash = "business"; });
      await page.locator(".ws-customers tbody a").first().click();
      await page.evaluate(() => { location.hash += "&act=add_note"; });
      await onBox('form[data-act="add_note"] textarea');
      check("opening a customer some other way is not opening a name on a list", (await done.count()) === 0 && (await page.evaluate(() => fetch("/api/owner").then((r) => r.json()))).view.intro.done === 0, "marked done");
      await page.evaluate(() => { location.hash = "home"; });
      await page.locator("[data-intro] [data-intro-go]").click();
      await strip.waitFor();
      await page.evaluate(() => { location.hash = "built"; });
      await page.locator("[data-gap-words]").waitFor();
      check("the line stays on the pages it is true on", (await strip.count()) === 0, "on Build");
      await page.goBack();
      await strip.waitFor();
      await page.reload({ waitUntil: "load" });
      await strip.waitFor();
      check("opening the list alone finishes nothing", (await done.count()) === 0, await strip.innerText());
      await page.locator("[data-room=business] .ws-table tbody a").nth(1).click();
      await done.waitFor();
      await shot("name-opened");
      await next.click();
      await onBox("[data-gap-words]");
      await page.keyboard.type("Every Monday I go through invoices to see who is late paying");
      check("the box they are writing in is on the screen", await page.locator("[data-gap-words]").evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), "off the screen");
      await shot("say-it");
      await page.click("[data-gap-form] button[type=submit]");
      await done.waitFor();
      await next.click();
      await onBox("[data-business-search] input");
      await page.keyboard.type("zzqx");
      await page.keyboard.press("Enter");
      await page.getByText("matches “zzqx”").waitFor();
      check("a search that brought nothing back finishes nothing", (await done.count()) === 0, await strip.innerText());
      if (await page.locator("[data-search-open]").isVisible()) await page.click("[data-search-open]");
      await page.fill("[data-business-search] input", "Calloway");
      await page.keyboard.press("Enter");
      await done.waitFor();
      await shot("looked-up");
      const theirs = await next.getAttribute("href");
      await page.evaluate((h) => { location.hash = h; }, theirs);
      await page.locator(".ob-act summary", { hasText: "Add a note" }).click();
      await page.fill('form[data-act="add_note"] textarea', "Ask for Dana, ");
      await next.click();
      await onBox('form[data-act="add_note"] textarea');
      check("a note half written is still there when they press the next job", (await page.inputValue('form[data-act="add_note"] textarea')) === "Ask for Dana, ", "lost");
      await page.keyboard.press("End");
      await page.keyboard.type("never before nine");
      await shot("note");
      await page.locator('form[data-act="add_note"] button[type=submit]').click();
      await done.waitFor();
      check("their note is on the page", (await page.locator(APP).innerText()).includes("Ask for Dana"), "not shown");
      await strip.getByRole("link", { name: "Back to Today" }).click();
      await page.locator("[data-intro] [data-intro-hide]").waitFor();
      await page.reload({ waitUntil: "load" });
      await page.locator("[data-intro]").waitFor();
      check("all four are still done after a reload", /That's how it works/i.test(await page.locator("[data-intro]").innerText()), await page.locator("[data-intro]").innerText());
      await shot("all-done");
await context.setOffline(true);
      await page.locator("[data-intro-hide]").click();
      await page.getByText("That didn't go through").waitFor();
      check("a press that failed says so and changes nothing", (await page.locator("[data-intro]").count()) === 1, "gone");
      await context.setOffline(false);
      const put = page.waitForResponse((r) => r.request().method() === "POST");
      await page.locator("[data-intro-hide]").click();
      await put;
      await page.reload({ waitUntil: "load" });
      await page.locator("[data-td-row]").first().waitFor();
      check("put away, it stays away", (await page.locator("[data-intro]").count()) === 0, "still there");
      await page.locator("[data-menu] summary").click();
      await shot("menu");
      await page.locator("[data-intro-again]").click();
      await page.locator("[data-intro]").waitFor();
      check("the menu starts it again", /Next to try, 1 of 4/i.test(await page.locator("[data-intro]").innerText()), await page.locator("[data-intro]").innerText());
    },
    allow: [/ERR_INTERNET_DISCONNECTED/],
  },
  {
    surface: "app", name: "drop-folder-off", says: "while live connections are off, sending a file is the one way in Settings offers", widths: ["desktop"],
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#wiring`, { waitUntil: "load" });
      // the rows that wait on the server are in
      await page.locator("[data-passkeys] [data-passkey-add]").waitFor();
      await page.waitForTimeout(500);
      check("no drop folder is offered", !(await page.locator("[data-live-row]").isVisible()) && !/drop folder/i.test(await page.locator(APP).innerText()), await page.locator(APP).innerText());
      check("nor any other connection, and a file is", !/Amazon|Postgres|Connect QuickBooks/.test(await page.locator("[data-ways]").innerText()) && /Send a file/.test(await page.locator("[data-ways]").innerText()), await page.locator("[data-ways]").innerText());
      await shot("settings");
    },
  },
  {
    surface: "app", name: "drop-folder", says: "an owner turns a drop folder on, sees what it read, and turns it off (live connections switched on for this journey only)",
    world: { folder: { "daily/new.csv": "Invoice No,Invoice Date,Customer,Product Code,Product,Qty,Unit Price,Line Amount\nF-1,2026-11-02,Folder Test Fabrication,B1,Bolt,10,2.00,20.00\nF-2,2026-11-03,Folder Test Fabrication,B1,Bolt,20,2.00,40.00\n" } },
    async go({ page, url, check, shot }) {
      const row = page.locator("[data-live-row]"), said = page.locator("[data-live-said]");
      const fill = async (secret) => { await page.fill("#lv-secret", secret); await page.click("[data-live-form] [type=submit]"); };
      await page.goto(`${url}/#wiring`, { waitUntil: "load" });
      await page.click("[data-live-open]");
      for (const [k, v] of [["address", "s3.us-east-2.amazonaws.com"], ["folder", "acme-exports/daily"], ["keyId", "MADEUP"]]) await page.fill(`#lv-${k}`, v);
      await fill("wrong");
      await said.filter({ hasText: "Nothing was kept" }).waitFor();
      check("what they typed is still there, but not the secret", (await page.inputValue("#lv-folder")) === "acme-exports/daily" && (await page.inputValue("#lv-secret")) === "", await row.innerText());
      await shot("refused");
      await fill("right");
      await page.locator("[data-live-off]").waitFor();
      check("it says what it read", /I read its one file: 2 lines of invoices/.test(await said.innerText()), await row.innerText());
      await shot("on");
      await page.reload({ waitUntil: "networkidle" });   // the app draws itself again when its fresh answer lands
      await page.locator("[data-live-off]").waitFor();
      check("it is still on after a reload", /acme-exports\/daily\s*On/.test(await row.innerText()), await row.innerText());
      // the second press comes later than a double click would, and within the five seconds the button waits for it
      // (assets/owner-live.js). On a busy machine a press can take longer than that: the button is back as it was, the
      // folder is still on, and the owner starts again
      const gone = said.filter({ hasText: "What it brought stays here" }), unpressed = page.locator("[data-live-off]").filter({ hasText: /^\s*Turn it off\s*$/ });
      for (let tries = 0; tries < 5 && !(await gone.isVisible()); tries++) {
        await unpressed.click();
        await page.waitForTimeout(700);
        await page.click("[data-live-off]");
        await gone.or(unpressed).first().waitFor();
      }
      await gone.waitFor();
      check("nothing is on", (await page.locator("[data-live-off]").count()) === 0, await row.innerText());
      await page.evaluate(() => { location.hash = "business?q=Folder%20Test"; });
      await page.locator(APP).getByText("Folder Test Fabrication").first().waitFor();
      await shot("kept");
    },
    allow: [/422/],
  },
  {
    surface: "app", name: "quickbooks", says: "an owner connects QuickBooks, sees its customers and orders in the app, and turns it off (switched on for this journey only)",
    world: { quickbooks: true },
    async go({ page, url, world, check, shot }) {
      const row = page.locator("[data-books-row]"), said = page.locator("[data-books-said]"), { app } = world;
      const asked = await intuitPage(page, url, app);
      await page.goto(`${url}/#wiring`, { waitUntil: "load" });
      await page.locator("[data-books-go]").waitFor();
      await shot("offered");
      // said no first: nothing is kept, and it is said
      await page.click("[data-books-go]");
      await page.click("text=No, take me back");
      await said.filter({ hasText: "nothing was kept" }).waitFor();
      check("nothing is on after a no", (await page.locator("[data-live-off]").count()) === 0, await row.innerText());
      await page.click("[data-books-go]");
      await page.click("text=Yes, connect");
      await page.locator("[data-live-off]").waitFor();
      check("it says what it read", /QuickBooks is connected\..* I read your books: .*72 lines of invoices/.test(await said.innerText()), await row.innerText());
      check("what Intuit sent back is off the address", !/code=|state=|realmId/.test(page.url()), page.url());
      check("the page asked for was Intuit's, with a state nobody could guess", asked.length === 2 && asked.every((u) => u.searchParams.get("state").length >= 40) && asked[0].searchParams.get("state") !== asked[1].searchParams.get("state"), asked.join(" "));
      await shot("on");
      await page.evaluate(() => { location.hash = "business?q=QuickBooks%20Test"; });
      await page.locator(APP).getByText("QuickBooks Test Fabrication").first().click();
      await page.locator(APP).getByText(/1034|Bracket, 4 inch/).first().waitFor();
      check("the customer's page has their orders", /Bracket, 4 inch/.test(await page.locator(APP).innerText()), (await page.locator(APP).innerText()).slice(0, 300));
      await shot("customer");
      await page.evaluate(() => { location.hash = "wiring"; });
      const gone = said.filter({ hasText: "What it brought stays here" });
      await turnOff(page, gone);
      check("nothing is on, and Intuit was told", (await page.locator("[data-live-off]").count()) === 0 && app.intuit.revoked.length === 1 && /told QuickBooks to close it/.test(await said.innerText()), await row.innerText());
      check("only reads were sent", app.intuit.sent.every((s) => s.method === "GET" || /oauth2.*tokens/.test(s.at)), app.intuit.sent.map((s) => s.at).join(" "));
      await shot("off");
    },
    allow: [/422/],
  },
  {
    surface: "app", name: "quickbooks-first-day", says: "a new client connects QuickBooks instead of sending a file, and is on the next part of setup",
    world: { quickbooks: true, fresh: true },
    async go({ page, url, world, check, shot }) {
      await intuitPage(page, url, world.app);
      await page.goto(url, { waitUntil: "load" });
      await page.locator("[data-ways-first] [data-books-go]").waitFor();
      check("the file box is still there, with the page's one filled button", (await page.locator(".ow-file.is-main").count()) === 1, await page.locator(APP).innerText());
      await shot("offered");
      await page.click("[data-books-go]");
      await page.click("text=Yes, connect");
      await page.locator("[data-read]").waitFor();
      await page.click("[data-read] > summary");
      check("their own customers are in what was read", /QuickBooks Test|Juniper Test|Harrow Test/.test(await page.locator(APP).innerText()), (await page.locator(APP).innerText()).slice(0, 400));
      await shot("map");
    },
  },
  {
    surface: "app", name: "connect-business", says: "every way in stands on one screen, and an owner connects a database by saying which of the tables found to read (switched on for this journey only)",
    world: { quickbooks: true, folder: {}, database: true },
    async go({ page, url, check, shot }) {
      const ways = page.locator("[data-ways]"), row = page.locator("[data-db-row]"), said = page.locator("[data-db-said]");
      await page.goto(`${url}/#wiring`, { waitUntil: "load" });
      await page.locator("[data-db-open]").waitFor();
      check("each way in is there with what it needs", (await ways.locator(".st-k").allInnerTexts()).join("|") === "QuickBooks Online|Amazon S3 storage|Postgres database|Your files" && (await ways.innerText()).match(/Needs /g)?.length === 3, await ways.innerText());
      await shot("ways");
      await page.click("[data-db-open]");
      await page.fill("#db-address", "postgresql://reader:wrong@db.shop.example:5432/shop");
      check("a whole line pasted fills every box, its password out of sight", (await page.inputValue("#db-address")) === "db.shop.example" && (await page.inputValue("#db-name")) === "shop" && (await page.inputValue("#db-user")) === "reader" && (await page.getAttribute("#db-password", "type")) === "password", await row.innerText());
      await page.click("[data-db-form] [type=submit]");
      await row.getByText("Nothing was kept").waitFor();
      check("what they typed is still there, but not the password", (await page.inputValue("#db-name")) === "shop" && (await page.inputValue("#db-password")) === "", await row.innerText());
      await shot("refused");
      await page.fill("#db-password", "right");
      await page.click("[data-db-form] [type=submit]");
      await page.locator("[data-db-tables]").waitFor();
      check("the lines are ticked, the same invoices again are not, and the bank is not offered", (await page.locator("[data-db-tables] input:checked").evaluateAll((l) => l.map((i) => i.value).join())) === "public.sales_lines" && (await page.locator("[data-db-tables] input").count()) === 2 && !/bank/i.test(await page.locator("[data-db-tables]").innerText()), await row.innerText());
      check("nothing is on before they say yes", (await page.locator("[data-live-off]").count()) === 0, await row.innerText());
      await shot("found");
      await page.click("[data-db-tables] [type=submit]");
      await page.locator("[data-live-off]").waitFor();
      check("it says what it read", /I read its one table: 24 lines of invoices/.test(await said.innerText()), await row.innerText());
      await shot("on");
      await page.evaluate(() => { location.hash = "business?q=Database%20Test"; });
      await page.locator(APP).getByText("Database Test Fabrication").first().waitFor();
      await shot("customer");
      await page.evaluate(() => { location.hash = "wiring"; });
      await turnOff(page, said.filter({ hasText: "What it brought stays here" }));
      check("nothing is on", (await page.locator("[data-live-off]").count()) === 0, await row.innerText());
    },
    allow: [/422/],
  },
  {
    surface: "app", name: "connect-first-day", says: "a new client is offered every way in under the file box, and connects a database instead of sending a file",
    world: { quickbooks: true, folder: {}, database: true, fresh: true },
    async go({ page, url, check, shot }) {
      await page.goto(url, { waitUntil: "load" });
      const ways = page.locator("[data-ways-first]");
      await ways.locator("[data-db-open]").waitFor();
      check("the file box is first, with the page's one filled button, and three ways are under it", (await page.locator(".ow-file.is-main").count()) === 1 && (await ways.locator(".st-row:visible").count()) === 3, await page.locator(APP).innerText());
      await shot("offered");
      await page.click("[data-db-open]");
      await page.fill("#db-address", "postgresql://reader:right@db.shop.example/shop");
      await page.click("[data-db-form] [type=submit]");
      await page.locator("[data-db-tables]").waitFor();
      await shot("found");
      await page.click("[data-db-tables] [type=submit]");
      await page.locator("[data-read]").waitFor();
      await page.click("[data-read] > summary");
      check("their own customers are in what was read", /Database Test|Marlow Test|Pike Test/.test(await page.locator(APP).innerText()), (await page.locator(APP).innerText()).slice(0, 400));
      await shot("map");
    },
  },
  {
    surface: "app", name: "gap-set-up", says: "an owner's gap is about machines, which aren't on their map: it opens as software to try; turned on, their own machines go in from a sheet, and what is down shows",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, had = (await store.inputs(id)).setup;
      await store.putInput(id, "setup", { rows: { ...had, kinds: {}, kinds_off: {} }, at: new Date().toISOString() });
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.waitForSelector("[data-gap-words]");
      await page.fill("[data-gap-words]", "Which machines are down right now? I walk the floor to find out.");
      await page.click("[data-gap-form] button[type=submit]");
      const soft = page.locator(".is-soft"), app = page.locator("#bs-p-app");
      const first = page.locator("[data-near]").first();
      await first.waitFor();
      check("the board to keep them on comes first, and says they type it in and that it starts empty", /Machine stops[\s\S]*You type in each stop, with its machine[\s\S]*It starts empty\./.test(await first.innerText()) && (await soft.count()) === 0, await first.innerText());
      await shot("held-up");
      await first.locator("[data-gap-open]").click();
      await soft.waitFor();
      check("it opens as software to try, with examples in it and nothing kept", /Trying it/.test(await soft.innerText()) && /made up to try it with/.test(await soft.innerText()) && (await app.locator(".sw-card").count()) > 0, (await soft.innerText()).slice(0, 500));
      check("beside the button it says that turning it on sends nothing", (await page.locator(".hb-safe").innerText()) === "Turning it on sends nothing.", "not said");
      await shot("asked");
      await page.locator("[data-sw-on]").click();
      await page.locator(".is-soft.is-on").waitFor();
      check("turned on, the examples are gone", !/Example \d/.test(await app.innerText()), await app.innerText());
      const at = page.url();
      await page.goto(`${url}/#business?thing=machine`, { waitUntil: "load" });
      await page.locator('[data-own-sheet="machine"]').setInputFiles({ name: "floor.csv", mimeType: "text/csv", buffer: Buffer.from(`Machine,State\n${Array.from({ length: 10 }, (_, i) => `Press ${i + 1},${i % 3 ? "Running" : "Down"}`).join("\n")}\n`) });
      await page.locator("[data-own-sheet-view]").getByText("10 machines to add").waitFor();
      await page.locator("[data-own-sheet-keep]").click();
      await page.getByText("10 machines added").waitFor();
      await page.goto(at, { waitUntil: "load" });
      await app.locator('[name="stop"]').first().fill("Belt snapped");
      await page.getByRole("button", { name: "Put them in" }).click();
      await app.locator(".sw-card", { hasText: "Belt snapped" }).first().waitFor();
      check("what is down shows on the board they asked for", /Down\s*1\b/.test(await app.innerText()), (await app.innerText()).slice(0, 300));
      await shot("ready");
      await app.locator('[data-sw-go="s=places"]').click();
      await app.getByText("Press 10", { exact: true }).first().waitFor();
      check("their own machines are in it", /Press 1\b/.test(await app.innerText()), (await app.innerText()).slice(0, 300));
      await shot("machines");
    },
  },
  {
    surface: "app", name: "papers", says: "an owner sends a bill that adds up, one that doesn't and an order, puts the wrong one right, changes one, and sees them side by side",
    // the invented papers are from November and December 2026; no model reads them here, a stand-in answers with what is printed
    world: { papers: true, today: "2026-12-21" },
    async go({ page, url, check, shot }) {
      const send = ["purchase_order", "bill_per_hundred", "bill_line_wrong"].map((id) => { const f = paperFile(PAPERS.find((p) => p.id === id)); return { name: f.name, mimeType: "application/pdf", buffer: Buffer.from(f.data, "base64") }; });
      const said = page.locator("[data-papers-said]"), card = (no) => page.locator(".pp-ask", { hasText: no }), row = (no) => page.locator(".pp-used tr", { hasText: no });
      await page.goto(`${url}/#business`, { waitUntil: "load" });
      await page.click('a[href="#business?papers=1"]');
      await page.waitForSelector("[data-papers]", { state: "attached" });
      await page.setInputFiles("[data-papers]", send);
      await said.filter({ hasText: "I read 3 papers." }).waitFor();
      check("two add up and one waits", /2 add up and are in use\. 1 needs a look/.test(await said.innerText()), await said.innerText());
      check("the line that is wrong is named", (await card("PA-20988").innerText()).includes("80 at 4.85 is $388.00, and the line reads $428.00"), await card("PA-20988").innerText());
      check("the order and its bill are side by side", (await page.locator(".pp-beside").innerText()).includes("billed at $13.15/C, ordered at $12.90/C. $3.00 more on 1,200"), await page.locator(".pp-beside").innerText());
      await shot("sent");
      await card("PA-20988").locator('[name="line.1.amount"]').fill("388.00");
      await card("PA-20988").locator('[name="total"]').fill("388.00");
      await card("PA-20988").locator('button[value="fix"]').click();
      await row("PA-20988").waitFor();
      check("put right, it is in use", /adds up now and is in use/.test(await said.innerText()), await said.innerText());
      await row("88213").locator('[data-paper-do="reopen"]').click();
      await card("88213").locator('[name="date"]').fill("11/19/2026");
      await card("88213").locator('button[value="fix"]').click();
      await row("88213").waitFor();
      check("one in use can be changed", (await row("88213").innerText()).includes("Nov 19, 2026"), await row("88213").innerText());
      await page.reload({ waitUntil: "load" });
      await row("88213").waitFor();
      check("they are still there after a reload", (await page.locator(".pp-used tbody tr").count()) === 3, `${await page.locator(".pp-used tbody tr").count()} papers`);
      await shot("in-use");
    },
  },
  {
    surface: "app", name: "fill-in-many", says: "an owner fills in several customers at once; one wrong box and nothing is saved; put right, all are kept, and the save can be put back",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#business?thing=customer`, { waitUntil: "load" });
      await page.click("text=Fill in many at once");
      await page.waitForSelector("[data-sheet=customer]");
      const kind = page.locator('.bs-in[data-prop="kind"]'), days = page.locator('.bs-in[data-prop="terms_days"]'), said = page.locator("[data-sheet-said]");
      for (const i of [0, 1, 2]) await page.locator("[data-tick]").nth(i).check();
      await page.fill('[data-fill] input[name="value"]', "machine shop");
      await page.click("[data-fill] button");
      await days.nth(3).fill("soon");
      check("what is typed is counted", (await page.locator("[data-save]").innerText()) === "Save 4 changes", await page.locator("[data-save]").innerText());
      await page.click("[data-save]");
      await page.waitForSelector(".bs-wrong");
      check("the wrong box says why, and nothing is saved", /Nothing is saved yet/.test(await said.innerText()), await said.innerText());
      await shot("one-wrong");
      await days.nth(3).fill("45");
      await page.click("[data-save]");
      await said.filter({ hasText: "Saved: 4 changes" }).waitFor();
      await shot("saved");
      await page.reload({ waitUntil: "load" });
      await page.waitForSelector("[data-sheet=customer]");
      check("they are there after a reload", (await kind.first().inputValue()) === "machine shop" && (await days.nth(3).inputValue()) === "45", await kind.first().inputValue());
      await kind.first().fill("fabricator");
      await page.click("[data-save]");
      await said.filter({ hasText: "Saved: 1 change" }).waitFor();
      await page.click("[data-undo]");
      await said.filter({ hasText: "Put back" }).waitFor();
      check("a save put back shows what was there before", (await kind.first().inputValue()) === "machine shop", await kind.first().inputValue());
    },
    // the refused save answers 400 with what is wrong
    allow: [/400/],
  },
  {
    surface: "app", name: "fill-in-tool", says: "a tool built for the owner has boxes of its own: they fill in several, save, those leave the list, and the save can be put back; one someone else filled in first is named and let go of by itself",
    async go({ page, url, world, check, shot }) {
      await world.app.keep({ name: "Who has no kind yet", asked: "I never wrote down who is a machine shop", tool: { of: "customer", name: "Who has no kind yet", where: [{ property: "kind", op: "is_empty" }], filters: ["terms_days"], blocks: [
        { id: "count", block: "figures", figures: [{ label: "With no kind", measure: { op: "count" } }, { label: "What they spend", measure: { op: "sum", property: "spend_usd" } }] },
        { id: "rows", block: "table", show: ["account", "last_order", "spend_usd", "kind", "terms_days"], sort: [{ by: "spend_usd", dir: "desc" }], fill: ["kind", "terms_days"] },
        { id: "one", block: "details", show: ["last_order", "spend_usd", "orders"], actions: ["log_quote"] }] } });
      await page.goto(`${url}/#business?tool=Who+has+no+kind+yet`, { waitUntil: "load" });
      await page.waitForSelector(".ws-tool [data-sheet=customer]");
      const names = () => page.locator(".bs-table tbody th").allInnerTexts(), said = page.locator("[data-sheet-said]"), first = await names();
      for (const i of [0, 1]) await page.locator("[data-tick]").nth(i).check();
      await page.fill('[data-fill] input[name="value"]', "machine shop");
      await page.click("[data-fill] button");
      // choosing a row to see its details draws the screen again: nothing typed or ticked is lost to it
      await page.locator(".bs-table tbody th a").nth(2).click();
      await page.locator(".ws-details-t", { hasText: first[2] }).waitFor();
      check("what was typed is still there after a row is chosen", (await page.locator("[data-save]").innerText()) === "Save 2 changes" && (await page.locator('.bs-in[data-prop="kind"]').first().inputValue()) === "machine shop", await page.locator("[data-save]").innerText());
      check("the ticks and the word to set are too", (await page.locator("[data-tick]:checked").count()) === 2 && (await page.inputValue('[data-fill] input[name="value"]')) === "machine shop", `${await page.locator("[data-tick]:checked").count()} ticked`);
      await shot("typed");
      // someone else fills in a third one meanwhile: refused once, named, and let go of by itself
      await page.locator('.bs-in[data-prop="kind"]').nth(2).fill("bakery");
      const key = await page.locator('.bs-in[data-prop="kind"]').nth(2).getAttribute("data-key");
      const set = (value, was) => page.evaluate((c) => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ changes: { kind: "customer", changes: [c] } }) }).then((r) => r.status), { key, property: "kind", value, was });
      check("the other person's save is kept", (await set("fabricator", "")) === 200);
      await page.click("[data-save]");
      const away = page.locator("[data-away]");
      await away.filter({ hasText: `Kind of ${first[2]}: bakery` }).waitFor();
      check("the one that left the list is named, with why", /it is "fabricator" now/.test(await away.innerText()), await away.innerText());
      await shot("refused");
      await away.locator("button").click();
      await page.click("[data-save]");
      await said.filter({ hasText: "Saved: 2 changes" }).waitFor();
      await page.waitForFunction((n) => document.querySelector(".bs-table tbody th")?.innerText === n, first[3]);
      check("the two filled in have left the list", !(await names()).some((n) => n === first[0] || n === first[1]), (await names()).slice(0, 3).join(", "));
      await shot("saved");
      check("the other person takes theirs back", (await set("", "fabricator")) === 200);
      await page.click("[data-undo]");
      await said.filter({ hasText: "Put back" }).waitFor();
      await page.waitForFunction((n) => document.querySelector(".bs-table tbody th")?.innerText === n, first[0]);
      check("put back, they are on it again", (await names()).join() === first.join(), (await names()).slice(0, 3).join(", "));
    },
    // the refused save answers 400 with what is wrong
    allow: [/400/],
  },
  {
    surface: "app", name: "interrupted", says: "a dropped connection or a window made smaller does not lose what the owner was writing",
    async go({ page, url, context, check, shot }) {
      const words = "Which customers owe me the most?";
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.waitForSelector("[data-gap-words]");
      await page.fill("[data-gap-words]", words);
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForTimeout(400);
      check("the words are still there after the window changed size", (await page.inputValue("[data-gap-words]")) === words, await page.inputValue("[data-gap-words]"));
      await context.setOffline(true);
      await page.click("[data-gap-form] button[type=submit]");
      await page.waitForTimeout(400);
      check("a dropped connection is said", /didn't go through/.test(await page.locator("[data-gap-said]").innerText()), await page.locator("[data-gap-said]").innerText());
      check("the button works again", await page.locator("[data-gap-form] button[type=submit]").isEnabled(), "still off");
      await shot("offline");
      await context.setOffline(false);
      await page.click("[data-gap-form] button[type=submit]");
      await page.waitForFunction((w) => document.querySelector("#app").innerText.includes(w), words);
    },
    allow: [/ERR_INTERNET_DISCONNECTED/],
  },
  {
    surface: "app", name: "try-on-list", says: "a price change is tried on every item a built list shows, follows its filter, and nothing is kept",
    async go({ page, url, world, check, shot }) {
      await world.app.keep({ name: "What we sell most", asked: "which items bring in the most", tool: { of: "item", name: "What we sell most", where: [{ property: "sales_usd", op: ">", value: 5000 }], filters: ["supplier"], blocks: [
        { id: "rows", block: "table", show: ["item", "supplier", "sales_usd", "margin_pct"], sort: [{ by: "sales_usd", dir: "desc" }] }] } });
      const address = `${url}/#business?tool=What+we+sell+most`;
      await page.goto(address, { waitUntil: "load" });
      await page.waitForSelector(".ws-tool");
      const open = page.locator(".ws-tool summary", { hasText: "Try a change on" }), all = Number((await open.innerText()).match(/\d+/)?.[0] ?? 1);
      await open.click();
      await shot("form");
      await page.fill('form[data-to] input[name="price"]', "4");
      await page.click("form[data-to] button");
      await page.waitForSelector(".ob-try");
      const said = await page.locator(".ob-try").innerText();
      check("it says what 4% more on all of them comes to", new RegExp(`${all} items: prices up 4%`, "i").test(said) && /You keep \$[\d,]+ more/.test(said), said.slice(0, 400));
      await shot("tried");
      const one = page.locator(".ws-rail a").first();
      await one.click();
      await page.waitForFunction(() => !document.querySelector(".ob-try") && document.querySelector('.ws-rail a[aria-current="true"]'));
      const fewer = await page.locator(".ws-tool summary", { hasText: "Try a change on" }).innerText();
      check("a filter chosen, the change is offered on those alone", Number(fewer.match(/\d+/)?.[0] ?? 1) < all, `${fewer}, of ${all}`);
    },
  },
  {
    surface: "app", name: "odd", says: "mistakes typed into the files are on the map, each opens its own line, and the item's page shows its own",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#business`, { waitUntil: "load" });
      await page.waitForSelector(".ob-odd");
      const said = await page.locator(".ob-odd").innerText();
      check("a slipped decimal, a zero too many and a bill there twice are each said", /slipped decimal/.test(said) && /zero too many/.test(said) && /is there twice/.test(said), said.slice(0, 400));
      await shot("map");
      const row = page.locator(".ob-odd li", { hasText: "slipped decimal" });
      await row.locator("a").click();
      await page.waitForSelector(".om-thing-h");
      check("it opens the line itself, which says the same", /thing=order_line/.test(page.url()) && /slipped decimal/.test(await page.locator(".ob-odd").innerText()), page.url());
      await page.locator('.om-panels a[href*="thing=item"]').first().click();
      await page.waitForFunction(() => /thing=item/.test(location.hash) && document.querySelector(".ob-odd") && document.querySelector(".ob-tr"));
      const own = await page.locator(".ob-odd").innerText();
      check("the item's own page carries it, and only its own", /slipped decimal/.test(own) && !/is there twice/.test(own), own.slice(0, 300));
      await shot("item");
      await page.goto(`${url}/#business`, { waitUntil: "load" });
      await row.getByRole("button", { name: "This is right" }).click();
      await page.waitForFunction(() => /You said 1 line is right/.test(document.querySelector(".ob-odd")?.innerText ?? ""));
      const left = await page.locator(".ob-odd").innerText();
      check("one the owner says is right goes, the others stay, and it says so on the card", !/slipped decimal/.test(left) && /zero too many/.test(left) && /won't show that one again/.test(left), left.slice(0, 500));
      await shot("right");
      await page.reload({ waitUntil: "load" });
      await page.waitForSelector(".ob-odd-r");
      check("it is still gone the next time", !/slipped decimal/.test(await page.locator(".ob-odd").innerText()));
      await page.getByRole("button", { name: "Show it again" }).click();
      await page.waitForFunction(() => /slipped decimal/.test(document.querySelector(".ob-odd")?.innerText ?? ""));
      check("and comes back when they ask for it", !(await page.locator(".ob-odd-r").count()));
    },
  },
  {
    surface: "app", name: "today", says: "Today opens on the work in few words: rows are ticked and handled together, one is taken back, a press made with no connection loses nothing, and what they have on is there whatever its day",
    async go({ page, url, context, check, shot, world }) {
      const row = (kind) => page.locator(`[data-td-of^="${kind}."]`).first(), said = page.locator("[data-td-said]").first(), kept = () => page.waitForResponse((r) => r.request().method() === "POST"), folder = (key) => page.locator(`[data-td-folder="${key}"]`);
      const count = async (key) => Number((await folder(key).innerText()).match(/\d+\s*$/)?.[0] ?? 0);
      await page.goto(`${url}/`, { waitUntil: "load" });
      await row("quiet").waitFor();
      const words = (await page.locator(APP).innerText()).split(/\s+/).filter(Boolean).length;
      check("it opens in few words", words < 600, String(words));
      check("nothing runs off the side", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      check("the first row is open beside the list", (await page.locator("[data-td-pane]:visible").count()) === 1);
      await shot("home");
      const open = await count("open");
      await row("quiet").locator("[data-td-tick]").check();
      await row("dropped").locator("[data-td-tick]").check();
      let sent = kept();
      await page.getByRole("button", { name: "Mark 2 handled" }).click();
      await sent;
      await page.waitForFunction((n) => Number(document.querySelector('[data-td-folder="open"]')?.innerText.match(/\d+\s*$/)?.[0]) === n, open - 2);
      check("two ticked are handled together, and the counts say so at once", (await count("handled")) === 2, String(await count("handled")));
      await folder("handled").click();
      check("each stands under Handled with the day it comes back", (await page.locator("[data-td-of]").count()) === 2 && /[A-Z][a-z]{2} \d/.test(await page.locator("[data-td-of]").first().innerText()));
      await shot("handled");
      await page.locator("[data-td-of] [data-td-row]").first().click();
      sent = kept();
      await page.locator("[data-td-undo]").click();
      await sent;
      await folder("open").click();
      check("and one press opens one again", (await count("open")) === open - 1, String(await count("open")));
      // with the keyboard, and the connection lost midway
      await row("unpaid").locator("[data-td-row]").focus();
      await page.keyboard.press("Enter");
      const note = page.locator("[data-td-note]");
      await note.fill(`${await note.inputValue()}\n\nThanks, "Marcus" & the counter.`);
      const href = decodeURIComponent(await page.locator("[data-td-mail]").getAttribute("href"));
      check("the note is in the email link as it was typed", /^mailto:/.test(href) && href.includes('Thanks, "Marcus" & the counter.'), href.slice(-120));
      await context.setOffline(true);
      await page.getByRole("button", { name: "Paying this week" }).click();
      await page.waitForFunction(() => [...document.querySelectorAll("[data-td-said]")].some((p) => /can't reach Hubricon/.test(p.textContent)));
      check("with no connection it says it can't tell yet, and what was typed stays", (await note.inputValue()).includes("the counter."), await said.innerText());
      await context.setOffline(false);
      sent = kept();
      await page.getByRole("button", { name: "Paying this week" }).click();
      await sent;
      await page.locator("[data-td-undo]").waitFor();
      check("then it is kept", (await count("waiting")) === 1);
      // what they have on, whatever day it is
      const own = (await world.app.store.inputs(world.app.id)).own.filter((o) => o.every !== 0);
      for (const o of own) check(`${o.name} is on Today`, (await folder(`list:${o.name}`).count()) === 1);
      await folder("list:Late on their usual").click();
      await page.locator("[data-td-of] [data-td-row]").first().click();
      check("a row of it opens with the work to do on it", (await page.locator("[data-td-pane] [data-td-press]").count()) > 0, await page.locator("[data-tp-right]").innerText());
      await shot("their-software");
      await page.goto(`${url}/#business`, { waitUntil: "load" });
      await page.locator('[data-customers-show="slipping"]').click();
      const states = await page.locator("[data-customers] tbody tr:visible").evaluateAll((rs) => [...new Set(rs.map((r) => r.dataset.state))]);
      check("every customer is on Your business, and those slipping are a press away", states.join() === "slipping" && /bought \$[\d,]+ from you/.test(await page.locator(".cu-says:visible").innerText()), states.join());
      if (!(await openSearch(page))) await page.keyboard.press("/");
      await page.keyboard.type("cutting fluid");
      await page.keyboard.press("Enter");
      await page.waitForSelector(".os-sum");
      check("the search opens on Your business, from the one box there is", /q=cutting/.test(page.url()) && await page.locator("input[type=search]").count() === 1, page.url());
      await shot("search");
    },
    allow: [/ERR_INTERNET_DISCONNECTED/],
  },
  {
    surface: "app", name: "worked", says: "an owner works one row of each kind on Today, and each press shows somewhere else in the app",
    async go({ page, url, check, shot }) {
      const kept = () => page.waitForResponse((r) => r.request().method() === "POST"), words = () => page.locator(APP).innerText();
      const open = async (kind) => { await page.goto(`${url}/?${kind}#home`, { waitUntil: "load" }); const b = page.locator(`[data-td-of^="${kind}."] [data-td-row]`).first(); await b.waitFor(); await b.click(); await page.locator("[data-td-pane]:visible").waitFor(); return page.locator("[data-tp-title]").innerText(); };
      const press = async (go) => { const r = kept(); await go(); await r; await page.locator(".td-ok").waitFor(); return page.locator(".td-ok").innerText(); };
      const goto = async (href, wait) => { await page.goto(`${url}/?at=${Date.now()}${href}`, { waitUntil: "load" }); await page.locator(wait).first().waitFor(); };
      const href = () => page.locator("[data-tp-right] .tp-t a, [data-tp-title] a").first().getAttribute("href");

      await open("quiet");
      check("gone quiet opens on what they bought, their usual order and a note", (await page.locator(".td-ms .td-m").count()) === 12 && /Their usual order/.test(await words()) && /Your last order was/.test(await page.locator("[data-td-note]").inputValue()));
      await shot("quiet");
      let at = await href(), said = await press(() => page.getByRole("button", { name: "Order's coming" }).click());
      check("it says what was kept and the day it comes back", /Order's coming/.test(said) && /Back here/.test(said), said);
      await goto(at, "[data-room-body=business]");
      check("what they said is on that customer's page", /Order's coming/.test(await words()), (await words()).slice(0, 600));

      await open("unpaid");
      const box = page.locator("[data-td-inv]").first(), no = (await page.locator("[data-tp-right] .is-tick tr").first().innerText()).match(/Invoice (\S+)/)?.[1], note = () => page.locator("[data-td-note]").inputValue();
      check("behind on paying opens on the invoices, and they are in the note", Boolean(no) && (await note()).includes(no), no);
      await box.uncheck();
      check("one unticked leaves the note", !(await note()).includes(no), await note());
      await shot("unpaid");
      at = await href();
      await press(() => page.getByRole("button", { name: "Something's wrong with it" }).click());
      await goto(at, "[data-room-body=business]");
      check("and that is on their page too", /Something's wrong with it/.test(await words()));

      await open("dropped");
      await shot("dropped");
      at = await href();
      await press(() => page.getByRole("button", { name: "Buying elsewhere" }).click());
      await goto(at, "[data-room-body=business]");
      check("why they stopped an item is on their page", /Buying elsewhere/.test(await words()));

      await open("cost_up");
      const item = page.locator("[data-td-price]").first(), typed = item.locator("[data-td-typed]"), was = await item.locator("[data-td-pic]").innerText(), itemAt = await item.locator(".ow-named").getAttribute("href");
      await item.locator('[data-td-step="0.05"]').click();
      check("the price moves, and what they keep moves with it", (await item.locator("[data-td-pic]").innerText()) !== was);
      const price = `$${await typed.inputValue()}`;
      await shot("price");
      said = await press(() => page.locator("[data-td-use]").click());
      check("the price kept is the one on the page", said.includes(price) || /new prices/.test(said), said);
      await goto(itemAt, "[data-room-body=business]");
      check("the item has the new price", (await words()).includes(price), (await words()).slice(0, 700));

      await open("not_arrived");
      await page.locator('[data-td-day] [name="day"]').fill(await page.locator('[data-td-day] [name="day"]').getAttribute("min"));
      await shot("never-came");
      at = await href();
      said = await press(() => page.locator("[data-td-day] button").click());
      check("the order says the day it is coming", /Coming [A-Z][a-z]{2} \d+/.test(said), said);
      await goto(at, "[data-room-body=business]");
      check("its supplier's page has the day it is expected", /Coming [A-Z][a-z]{2} \d+/.test(await words()), (await words()).slice(0, 700));

      await open("billed_twice");
      check("billed twice opens on both bills, and a note asking about it that doesn't say how many came", (await page.locator(".td-paper").count()) === 2 && /twice/.test(await page.locator("[data-td-note]").inputValue()) && !/We had one delivery/i.test(await page.locator("[data-td-note]").inputValue()), await page.locator("[data-td-note]").inputValue());
      await shot("billed-twice");
      said = await press(() => page.getByRole("button", { name: "One, I'll pay it once" }).click());
      at = await page.locator("[data-td-pane] .td-q .ow-named").getAttribute("href");
      check("it waits until it is put right", /Pay it once/.test(said) && /Back here/.test(said), said);
      await goto(at, "[data-room-body=business]");
      check("the bill to put right is on that supplier's page", /Bills to put right[\s\S]*Billed twice[\s\S]*Not yet/i.test(await words()), (await words()).slice(0, 900));

      await open("far_off");
      await shot("wrong-price");
      await press(() => page.getByRole("button", { name: /I'll fix it$/ }).click());
      at = await page.locator("[data-td-pane] .td-q .ow-named").getAttribute("href");
      await goto(at, "[data-room-body=business]");
      check("the invoice to put right is on that customer's page, with what it should be", /Invoices to put right[\s\S]*Wrong price[\s\S]*\$[\s\S]*Not yet/i.test(await words()), (await words()).slice(0, 900));

      await page.goto(`${url}/?end#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="waiting"]').click();
      check("those who will come back to them wait in one place", (await page.locator("[data-td-of]").count()) === 5, String(await page.locator("[data-td-of]").count()));
      await shot("waiting");
      check("nothing runs off the side", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.locator('[data-td-of^="billed_twice."] [data-td-row]').first().click();
      said = await press(() => page.locator("[data-tp-right]").getByRole("button", { name: "Yes, it's put right" }).click());
      check("put right, it is handled", /Put right/.test(said), said);
    },
  },
  {
    surface: "app", name: "worked-software", says: "an owner moves a job on from Today, in a piece of software they turned on, takes it back, and finishes it",
    async go({ page, url, check, shot }) {
      const read = (body) => page.evaluate(async (b) => (await fetch("/api/owner", b ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) } : {})).json(), body);
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.locator("[data-td-row]").first().waitFor();
      const today = (await read()).view.calendar, day = (n) => new Date(Date.parse(today) + n * 864e5).toISOString().slice(0, 10);
      await read({ software: { do: "on", words: "I want to see which job runs on which press and when", answers: { start: "none", places: "Press 1, Press 2" }, today } });
      const id = (await read()).view.software.on[0].id, job = (shop_job, press, run_day, hours, due) => ({ shop_job, customer: "Kestrel Machine", press, run_day, hours, due });
      await read({ software: { do: "rows", id, lines: [job("1043", "Press 1", day(0), "30", day(1)), job("1045", "", "", "3", day(6)), job("1046", "Press 2", day(-3), "5", day(-1))], today } });
      await page.goto(`${url}/?in#home`, { waitUntil: "load" });
      const folder = page.locator(`[data-td-folder="app:${id}"]`), row = (name) => page.locator("[data-td-of]", { hasText: name }).locator("[data-td-row]"), side = page.locator("[data-tp-right]"), count = async () => Number((await folder.innerText()).match(/\d+\s*$/)?.[0]);
      const step = async (name) => { const r = page.waitForResponse((x) => x.request().method() === "POST"); await side.getByRole("button", { name, exact: true }).click(); await r; };
      await folder.click();
      check("the jobs that need somebody are in its folder", (await count()) === 3 && (await page.locator("[data-td-of]").count()) === 3, await folder.innerText());
      await row("1043").click();
      check("one that will end late says so, and not that its day is gone", /The work ends after that/.test(await side.innerText()) && !/has passed/.test(await side.innerText()), await side.innerText());
      await row("1046").click();
      check("one whose day is gone says that", /Its day has passed/.test(await side.innerText()), await side.innerText());
      await step("Under way");
      await side.locator("[data-td-undo]").waitFor();
      check("one press moves it on", /1046: Under way/.test(await side.innerText()), await side.innerText());
      await shot("moved-on");
      await step("Undo");
      await side.getByRole("button", { name: "Under way", exact: true }).waitFor();
      await step("Under way");
      await side.locator("[data-td-undo]").waitFor();
      await page.goto(`${url}/?again#home`, { waitUntil: "load" });
      await folder.click();
      await row("1046").click();
      await step("Done");
      await page.waitForFunction((k) => /2\s*$/.test(document.querySelector(`[data-td-folder="${k}"]`)?.innerText ?? ""), `app:${id}`);
      check("finished, it no longer counts as needing somebody", (await count()) === 2, await folder.innerText());
      await page.goto(`${url}/?at#business?app=${id}&key=1046`, { waitUntil: "load" });
      await page.locator("[data-software]").waitFor();
      check("and the software itself has it as done", /Done/.test(await page.locator("[data-software]").innerText()), (await page.locator("[data-software]").innerText()).slice(0, 400));
    },
  },
  {
    surface: "app", name: "gap-built", says: "a gap on Today opens what we would build for it, already worked out; turned on there, the gap on Today says so, and it is still there after a reload",
    async go({ page, url, check, shot }) {
      const name = "Cost went up more than price", gap = () => page.locator('[data-td-of^="cost_up."] [data-td-row]').first(), panel = page.locator("[data-tp-right]");
      await page.goto(`${url}/`, { waitUntil: "load" });
      await gap().waitFor();
      const title = await gap().innerText();
      await gap().click();
      await panel.getByRole("link", { name: "Catch the next one for me" }).click();
      const at = page.locator(`[data-bs][data-at="${name}"]`), on = page.getByRole("button", { name: "Turn it on" });
      await at.waitFor();
      check("it opens on its own screen, worked out on their files and not on yet", (await on.count()) === 1 && (await at.locator("tbody tr").count()) > 0, await at.innerText());
      await shot("ready");
      const sent = page.waitForResponse((r) => r.request().method() === "POST");
      await on.click();
      await sent;
      await on.waitFor({ state: "detached" });
      await shot("on");
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.reload({ waitUntil: "load" });
      check("it is a folder on Today at once, with how many are on it", /\d/.test(await page.locator(`[data-td-folder="list:${name}"]`).innerText()));
      await gap().click();
      check("the row is still open, and says they have software watching it", (await panel.innerText()).includes("You have software watching this") && (await gap().innerText()) === title, await panel.innerText());
      await shot("today");
    },
  },
  {
    surface: "app", name: "gap-nothing", says: "an ask nothing here is near: it says so, keeps their words, hands them whole to their own AI, and has a row in Build that opens it again; then they say it another way",
    async go({ page, url, check, shot }) {
      const words = "It takes me two days to quote from a customer's drawings", near = page.locator("[data-near-screen]");
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.waitForSelector("[data-gap-words]");
      await page.fill("[data-gap-words]", words);
      await page.click("[data-gap-form] button[type=submit]");
      await near.waitFor();
      const said = await near.innerText();
      check("it says there is nothing ready, with their words on it", /There's no ready list for that[\s\S]*Ask your Claude/.test(said) && said.includes(words) && !ABOUT_WORDS.test(said) && !/Running/.test(said), said);
      check("there is one way on, and nothing to open or turn on", (await near.locator(".nr-none button").count()) === 1 && (await near.locator("[data-gap-open], .hb-on, .hb-safe").count()) === 0, await near.locator(".nr-none").innerText());
      await shot("nothing", { fullPage: true });
      await near.locator(".nr-none [data-mcp-open]").click();
      await page.locator("[data-mcp-words]").waitFor();
      check("their words go with them to their own AI", (await page.locator("[data-mcp-words]").innerText()).includes(words), await page.locator("[data-mcp-words]").innerText());
      await shot("own-ai");
      const at = page.url();
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      const row = page.locator('[data-built-row][data-state="plan"]', { hasText: words });
      await row.waitFor();
      await shot("built");
      await row.locator("th a").click();
      await near.waitFor();
      check("its row in Build opens the same screen", page.url() === at, `${page.url()} and ${at}`);
      await page.fill("[data-gap-words]", "which items sell slowest");
      await page.click("[data-gap-form] button[type=submit]");
      await page.locator('[data-build="Slowest sellers"]').waitFor();
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.locator(".bt-all").waitFor();
      check("said another way, the first way of saying it is gone", !(await page.locator(".bt-all").innerText()).includes(words), "both kept");
    },
  },
  {
    surface: "app", name: "waits", says: "a customer who stopped paying and a purchase order that never came are on the map, and their page lists what waits",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#business`, { waitUntil: "load" });
      await page.waitForSelector(".ob-flow");
      const card = page.locator(".ob-flow"), said = await card.innerText();
      check("invoices and purchase orders each say how many are past the usual", /Invoices to be paid[\s\S]*\d+ past the usual/.test(said) && /Purchase orders to arrive[\s\S]*\d+ past the usual/.test(said), said.slice(0, 600));
      await card.scrollIntoViewIfNeeded();
      await shot("map");
      const first = card.locator(".ob-odd-l a").first(), name = await first.innerText();
      await first.click();
      await page.waitForFunction((n) => document.querySelector(".om-thing-h")?.textContent.includes(n) && document.querySelector(".ob-flow"), name);
      const own = await page.locator(".ob-flow").innerText();
      check("their page says how their invoices stand and their own usual", /Invoices to be paid[\s\S]*\d+ waiting/.test(own) && own.includes(`${name} usually pays`), own.slice(0, 600));
      const unpaid = page.locator(".tt-c", { hasText: "Not paid yet" }), first1 = (await unpaid.locator("tbody a").first().innerText()).trim();
      check("each unpaid invoice is on the page once, in the table of them", !own.includes(first1), `${first1} is in both`);
      await shot("customer");
      await unpaid.locator("tbody a").first().click();
      await page.waitForFunction(() => /thing=order/.test(location.hash));
      check("each opens the invoice itself", /thing=order/.test(page.url()), page.url());
    },
  },
  {
    surface: "app", name: "offline-map", says: "a screen that can't be fetched leaves the owner where they were, and says so",
    async go({ page, url, context, check, shot }) {
      await page.goto(`${url}/#business`, { waitUntil: "load" });
      const box = page.locator("[data-business-search] input[name=q], .ob form[role=search] input[name=q]").first();
      await openSearch(page);
      await box.waitFor();
      await context.setOffline(true);
      await box.fill("cutting fluid");
      await box.press("Enter");
      await page.waitForSelector("[data-lost]");
      check("the words they searched for are kept", (await box.inputValue()) === "cutting fluid", await box.inputValue());
      await shot("offline");
      await context.setOffline(false);
      await box.press("Enter");
      await page.waitForSelector("[data-lost]", { state: "detached" });
      check("the same search works once they are back", /q=cutting/.test(page.url()), page.url());
    },
    allow: [/ERR_INTERNET_DISCONNECTED/],
  },
  {
    surface: "app", name: "first-file", says: "a first-time owner sends the wrong report and is told which to run, then two years at once, answers the one question, and keeps a first list without knowing what to say",
    world: { fresh: true },
    async go({ page, url, check, shot }) {
      const csv = (name, rows) => ({ name, mimeType: "text/csv", buffer: Buffer.from(rows.map((r) => r.join(",")).join("\n")) });
      const HEAD = ["Customer", "Invoice No", "Invoice Date", "Product", "Qty", "Unit Price", "Amount"], shops = ["Alder Fabrication", "Corbin Hardware", "Delmar Pump"];
      const year = (y, day) => shops.flatMap((who, s) => Array.from({ length: 11 }, (_, m) => [who, `${y}${s}${m}`, day(y, m + 1, 2 + s), m % 2 ? "Hex bolt" : "Anchor chain", 10 + m, "2.00", `${(10 + m) * 2}.00`]));
      const said = page.locator("[data-said]").first(), send = (files) => page.locator("[data-upload]").first().setInputFiles(files);
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.waitForSelector('[data-state="setup"]');
      await send(csv("MADE-UP-summary.csv", [["Sales by Customer Summary"], ["Tidewater"], [], ["", "Total"], ...shops.map((w) => [w, "100.00"])]));
      await page.waitForFunction(() => /This is a summary/.test(document.querySelector("[data-said]")?.textContent ?? ""));
      check("a summary is named, with the report to run instead", /Run Sales by Customer Detail instead/.test(await said.innerText()), await said.innerText());
      await shot("wrong-report");
      const two = (n) => String(n).padStart(2, "0");
      // the second file's days read either way, in no order that settles it
      await send([csv("MADE-UP-2025.csv", [HEAD, ...year(2025, (y, m, d) => `${y}-${two(m)}-${two(d)}`)]), csv("MADE-UP-2026.csv", [HEAD, ...year(2026, (y, m, d) => `${two(d + (m % 3))}/${two(m)}/${y}`)])]);
      await page.waitForSelector('.ow-pick select[name="dates"]');
      await shot("which-day");
      await page.selectOption('.ow-pick select[name="dates"]', "day");
      await page.click(".ow-pick button");
      await page.waitForFunction(() => /MADE-UP-2025[^]*MADE-UP-2026/.test(document.querySelector("[data-said]")?.textContent ?? ""));
      await page.click("[data-read] > summary");
      const read = await page.locator(".op-read").innerText();
      check("both files are in, added up a year at a time", /\$1,980 sold, Jan 2, 2025 to Nov \d, 2026/.test(read) && /2025: \$990 · 2026: \$990/.test(read), read);
      await shot("map");
      await page.waitForSelector("[data-gap-form]");
      await page.fill("[data-gap-words]", "I have no idea, just make it easier");
      await page.click("[data-gap-form] button[type=submit]");
      await page.waitForFunction(() => /No need to know yet/.test(document.querySelector("[data-gap-said]")?.textContent ?? ""));
      const lists = await page.locator(".op-found [data-own-keep]").count();
      check("an owner with nothing to say has lists from their own file to choose from", lists >= 2, String(lists));
      await shot("choices");
      await page.locator(".op-found [data-own-keep]").first().click();
      await page.waitForSelector('[data-stage="done"]');
      check("the first list is theirs", /^Built: /.test(await page.locator(".ow-welcome").innerText()), await page.locator(".ow-welcome").innerText());
      await shot("kept");
    },
    allow: [/422/],
  },
  {
    surface: "app", name: "first-words", says: "a first-time owner says what they still do by hand, and what is near it stands in one card with their words",
    world: { fresh: true },
    async go({ page, url, check, shot }) {
      const lines = Array.from({ length: 24 }, (_, i) => [["Alder Fabrication", "Corbin Hardware", "Delmar Pump"][i % 3], 500 + i, `2026-0${1 + (i % 5)}-${10 + i % 9}`, i % 2 ? "Hex bolt" : "Anchor chain", 10, "2.00", "20.00"].join(","));
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.waitForSelector('[data-state="setup"]');
      await page.locator("[data-upload]").first().setInputFiles({ name: "MADE-UP-sales.csv", mimeType: "text/csv", buffer: Buffer.from(["Customer,Invoice No,Invoice Date,Product,Qty,Unit Price,Amount", ...lines].join("\n")) });
      await page.waitForSelector("[data-gap-form]");
      await page.fill("[data-gap-words]", "I check every Monday who hasn't ordered in 3 weeks");
      await page.click("[data-gap-form] button[type=submit]");
      await page.waitForSelector("[data-near-for] .nr-none");
      const heard = await page.locator("[data-near-for]").first().evaluate((card) => {
        const c = card.getBoundingClientRect(), left = (q) => { const el = card.querySelector(q), r = document.createRange(); r.selectNodeContents(el); return Math.round(r.getBoundingClientRect().left - c.left); }, none = getComputedStyle(card.querySelector(".nr-none"));
        return { lefts: [".yr-asked", ".nr h3", ".nr-none p"].map(left), sides: [none.borderLeftWidth, none.borderRightWidth, none.borderTopWidth].join() };
      });
      check("what they said, the list near it and the line under it are rows of one card, on one left edge inside it", new Set(heard.lefts).size === 1 && heard.lefts[0] >= 12 && heard.sides === "0px,0px,0px", JSON.stringify(heard));
      await shot("heard");
    },
  },
  {
    surface: "app", name: "stock-count", says: "a stock count dropped in is named for what it is",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      await page.locator("input[type=file]").first().setInputFiles({ name: "count.csv", mimeType: "text/csv", buffer: Buffer.from("Product Code,Product,On Hand,Count Date\nHX-1,Hex cap screw,40,2026-06-01\nHX-2,Flat washer,12,2026-06-01\n") });
      await page.waitForFunction(() => /I read/.test(document.querySelector("[data-said]")?.textContent ?? ""));
      const said = await page.locator("[data-said]").first().innerText();
      check("it says stock count", said === "I read 2 lines of your stock count.", said);
      await shot("read");
      // one from before it does not take its place until they say so
      await page.locator("input[type=file]").first().setInputFiles({ name: "count-may.csv", mimeType: "text/csv", buffer: Buffer.from("Product Code,Product,On Hand,Count Date\nHX-1,Hex cap screw,90,2026-05-01\n") });
      await page.getByRole("button", { name: "Keep the newer one" }).waitFor();
      const older = await page.locator("[data-said]").first().innerText();
      check("an older count is said to be older", older === "count-may.csv: this count is from May 1, 2026. The one in use is newer, from June 1, 2026, so it stays and nothing changed.", older);
      await shot("older");
      await page.getByRole("button", { name: "Use the older one" }).click();
      await page.waitForFunction(() => /I read 1 line of your stock count/.test(document.querySelector("[data-said]")?.textContent ?? ""));
    },
    allow: [/422/],
  },
  {
    surface: "app", name: "several-files", says: "files dropped together are all read before anything is asked, so a question left open loses none of the others",
    async go({ page, url, world, check, shot }) {
      const open = async () => { await page.goto(`${url}/`, { waitUntil: "load" }); await page.waitForSelector(APP); }, { store, id } = world.app;
      await open();
      const had = (await store.inputs(id)).rows, last = had.reduce((m, r) => (r.when > m ? r.when : m), ""), who = `"${had.at(-1).who}"`, day = (n) => new Date(Date.parse(`${last}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
      const f = (name, ...lines) => ({ name, mimeType: "text/csv", buffer: Buffer.from(lines.join("\n")) }), bare = "Customer,Date,Item,Qty,Unit Price,Amount", refs = `${bare},Ref`;
      await page.locator("input[type=file]").first().setInputFiles([f("one.csv", refs, `${who},${day(-9)},Made-up peg,1,11,11,KM`, `${who},${day(-6)},Made-up peg,2,11,22,KM`), f("two.csv", refs, `${who},${day(-5)},Made-up peg,3,11,33,KM`, `${who},${day(-1)},Made-up peg,4,11,44,KM`), f("three.csv", `Invoice No,${bare}`, `990003,${who},${day(1)},Made-up peg,5,11,55`)]);
      await page.waitForSelector(".ow-pick");
      const pegs = async () => (await store.inputs(id)).rows.filter((r) => r.what === "Made-up peg").map((r) => r.cents / 100).sort((x, y) => x - y).join();
      check("the last file is in before the first question", (await pegs()) === "55", await pegs());
      const asked = await page.locator("[data-said]").first().innerText(), box = await page.locator(".ow-pick").innerText();
      check("the question names its file, and the one behind it is named", /^one\.csv: .*under Ref, KM stands/.test(asked) && /1 more file waits after this one: two\.csv\./.test(box), `${asked} / ${box}`);
      await shot("asked");
      await open();
      const today = await page.locator(APP).innerText();
      check("left there, Today names both that wait", /Send one\.csv and two\.csv again/.test(today), today.slice(0, 600));
      // no invoice numbers and only some of the sales: neither is added, and each is said by name
      await page.locator("input[type=file]").first().setInputFiles([f("one.csv", refs, `${who},${day(-9)},Made-up peg,1,11,11,KM`, `${who},${day(-6)},Made-up peg,2,11,22,KM`), f("two.csv", refs, `${who},${day(-5)},Made-up peg,3,11,33,KM`, `${who},${day(-1)},Made-up peg,4,11,44,KM`)]);
      await page.waitForSelector(".ow-pick");
      await page.click('.ow-pick button[type="submit"]');
      await page.waitForFunction(() => !document.querySelector(".ow-pick") && /two\.csv wasn't added, and nothing changed\. It has no invoice numbers/.test(document.querySelector("[data-said]")?.textContent ?? ""), null, { timeout: 60000 });
      check("a file with no invoice numbers and only some of the sales is not added, and nothing changed", (await pegs()) === "55", await pegs());
      check("Today says both weren't added", /one\.csv and two\.csv weren't added\./.test(await page.locator(".ow-hold[data-waits]").innerText()), await page.locator(APP).innerText());
      const told = await page.locator("[data-said] .ow-told").allInnerTexts();
      check("each file is named once in what is said of it", told.length === 2 && told.every((t) => /^(one|two)\.csv wasn't added, and nothing changed\./.test(t)), told.join(" / "));
      await shot("not-added");
      const next = `Invoice No,${bare}\n990004,${who},${day(4)},Made-up peg,6,11,66`;
      await page.locator("input[type=file]").first().setInputFiles([f("four.csv", next)]);
      await page.waitForFunction(() => /1 line/.test(document.querySelector("[data-said]")?.textContent ?? ""), null, { timeout: 60000 });
      check("the line stays while no file covers those days", await page.locator(".ow-hold[data-waits]").count() === 1);
      await page.click("[data-wait-out]");
      await page.waitForFunction(() => !document.querySelector(".ow-hold[data-waits]"), null, { timeout: 60000 });
      check("let go, the line is gone", (await pegs()) === "55,66", await pegs());
    },
    allow: [/422/],
  },
  {
    surface: "app", name: "next-file", says: "this week's sales and bills sent together: Today says what they changed, an invoice left out is voided on the owner's word, and the wrong file comes back out",
    async go({ page, url, world, check, shot }) {
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      const { rows, bills } = await world.app.store.inputs(world.app.id), last = rows.reduce((m, r) => (r.when > m ? r.when : m), "");
      const day = (n) => new Date(Date.parse(`${last}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10), cash = (c) => (c / 100).toFixed(2), q = (s) => `"${String(s).replace(/"/g, '""')}"`;
      const week = rows.filter((r) => r.when >= day(-10)), mid = week.filter((r) => r.when > day(-9) && r.when < day(-1)), gone = mid[0].invoice, sale = rows.findLast((r) => r.cents > 0), bill = bills.findLast((b) => !b.credit && b.unitCents > 500 && b.code);
      const line = (r) => [r.invoice, r.when, q(r.who), q(r.code), r.qty, cash(r.unitCents), cash(r.cents)].join(",");
      const sales = ["Invoice No,Date,Customer,Item,Qty,Unit Price,Amount", ...week.filter((r) => r.invoice !== gone).map(line), line({ ...sale, invoice: "990001", when: day(2) }), line({ ...sale, invoice: "990002", when: day(3), who: "Brand New Shop" })].join("\n");
      const up = Math.round(bill.unitCents * 1.1), costs = `Bill No,Bill Date,Supplier,Item Code,Description,Qty,Unit Cost,Amount\n99001,${day(2)},${q(bill.supplier)},${q(bill.code)},${q(bill.what)},2,${cash(up)},${cash(up * 2)}\n`;
      const sent = [{ name: "this-week.csv", text: sales }, { name: "new-bills.csv", text: costs }].map((f) => ({ name: f.name, mimeType: "text/csv", buffer: Buffer.from(f.text) }));
      await page.locator("input[type=file]").first().setInputFiles(sent);
      await page.waitForFunction(() => /new-bills\.csv: I read/.test(document.querySelector("[data-said]")?.textContent ?? ""), null, { timeout: 60000 });
      await toFolder(page, "since");
      const words = await page.locator("[data-since]").innerText();
      check("the new orders and the new customer", /2 new orders, \$/.test(words) && /1 customer ordered for the first time in your files/.test(words) && /Brand New Shop/.test(words), words);
      check("the cost that went up", /1 cost went up/.test(words) && /up 10/.test(words), words);
      check("the invoice left out, by number", new RegExp(`not in this file[\\s\\S]*${gone}`).test(words), words);
      await shot("since");
      await page.click("[data-file-gone]");
      await page.waitForFunction(() => /counts for nothing now/.test(document.querySelector("[data-said]")?.textContent ?? ""), null, { timeout: 60000 });
      const kept = (await world.app.store.inputs(world.app.id)).rows, sum = (xs) => xs.reduce((s, r) => s + r.cents, 0);
      check("the voided invoice counts for nothing, and no sale is lost or doubled", sum(kept) === sum(rows) - sum(rows.filter((r) => r.invoice === gone)) + sale.cents * 2, String(sum(kept)));
      page.on("dialog", (d) => d.accept().catch(() => {}));
      for (const kind of ["invoices", "bills"]) { await page.click(`[data-since] [data-file-out=${kind}]`); await page.waitForFunction(() => /Taken out/.test(document.querySelector("[data-said]")?.textContent ?? ""), null, { timeout: 60000 }); await page.waitForFunction((k) => !document.querySelector(`[data-since] [data-file-out=${k}]`), kind); }
      const back = await world.app.store.inputs(world.app.id);
      check("both taken out, every figure is as it was", sum(back.rows) === sum(rows) && back.rows.length === rows.length && back.bills.length === bills.length, `${back.rows.length} ${rows.length}`);
      check("and the card is gone", !(await page.locator("[data-since]").count()));
    },
  },
  {
    surface: "app", name: "list-whole", says: "a built list reads whole: no value cut off, the filters open beside it, and a row far down opens on screen",
    async go({ page, url, world, check, shot }) {
      await world.app.keep({ name: "What each order was", asked: "I look each order up by hand", tool: { of: "order", name: "What each order was", where: [], filters: ["account"], blocks: [
        { id: "count", block: "figures", figures: [{ label: "Orders", measure: { op: "count" } }] },
        { id: "rows", block: "table", show: ["order", "account", "date", "lines", "units", "total_usd"], sort: [{ by: "total_usd", dir: "desc" }] },
        { id: "one", block: "details", show: ["account", "date", "total_usd"], actions: ["add_note"] }] } });
      await page.goto(`${url}/#business?tool=What+each+order+was`, { waitUntil: "load" });
      const rows = page.locator(".ws-tool-table tbody tr"), panel = page.locator(".ws-details"), top = async (l) => (await l.boundingBox())?.y ?? null;
      await rows.first().waitFor();
      const cut = await page.$$eval(".ws-tool-table tbody :is(th, td)", (cells) => cells.filter((c) => { const b = c.getBoundingClientRect(), s = c.closest(".ws-scroll").getBoundingClientRect(); return !b.width || b.right > s.right + 1; }).length);
      check("no value is cut off sideways", cut === 0, `${cut} cells`);
      const filter = page.locator(".ws-filter a").first(), fold = page.locator(".ws-rail-f");
      check("the filters stay open beside the list", (await filter.isVisible()) && !(await fold.isVisible()), "folded");
      await shot("list");
      const third = rows.nth(2), name = (await third.locator("th").innerText()).trim();
      await third.evaluate((t) => t.scrollIntoView({ block: "center", behavior: "instant" }));
      await third.locator("th a").click();
      await page.waitForFunction((n) => /selected=/.test(location.hash) && document.querySelector(".ws-details-t")?.textContent.includes(n) && scrollY === 0, name);
      const at = await panel.locator(".ws-details-t").boundingBox();
      check("what was chosen is on screen without scrolling", at != null && at.y < page.viewportSize().height - 100, `${at?.y}px down`);
      await shot("chosen");
    },
  },
  {
    surface: "app", name: "memory", says: "an owner keeps a document, asks in plain words and reads their own lines back with the source, and takes it out",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#business?told=1`, { waitUntil: "load" });
      const form = page.locator('form[data-memory-form="document"]');
      await form.waitFor();
      await form.locator('[name="name"]').fill("How we run");
      await form.locator('[name="text"]').fill("Payment terms\nAnyone more than 15 days overdue goes on hold.\n\nReturns\nCustom parts cannot be returned.");
      await form.locator("[type=submit]").click();
      await page.waitForSelector('[data-memory-forget^="d"]');
      await shot("kept");
      await openSearch(page);
      await page.fill("[data-search-box] input", "when does a customer go on hold");
      await page.press("[data-search-box] input", "Enter");
      const told = page.locator(".ob-told:has(blockquote b)"); // the passage, under its heading: only the search shows one
      await told.first().waitFor();
      check("the answer is the owner's own line", (await told.first().innerText()).includes("Anyone more than 15 days overdue goes on hold."), await told.first().innerText());
      check("it says which document and which lines", /How we run, lines 1 to 2, kept /.test(await told.first().innerText()), await told.first().innerText());
      await shot("asked");
      page.on("dialog", (d) => d.accept());
      await page.evaluate(() => { location.hash = "business?told=1"; });
      await page.locator('[data-memory-forget^="d"]').click();
      await page.waitForSelector('[data-memory-forget^="d"]', { state: "detached" });
      await page.evaluate(() => { location.hash = "business?q=overdue"; });
      await page.waitForTimeout(600);
      check("once taken out, nothing finds it", !(await page.locator(APP).innerText()).includes("15 days overdue"), "still found");
    },
  },
  {
    surface: "app", name: "phone-rings", says: "a customer calls: their name opens one page that says what they owe, when they last ordered, what they buy and what was promised, from Today or an old link, and each fact opens its source",
    world: { slips: true },
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.locator('[data-tab="business"], a[href="#business"]').first().click();
      await page.locator(".ws-customers tbody a").first().click();
      const top = page.locator('[data-thing-top="customer"]');
      await top.waitFor();
      const name = await page.locator(".om-thing-h h1").innerText(), said = await top.innerText();
      check("what they owe, when they last ordered and what they buy are at the top", /Owes you/.test(said) && /Last ordered/.test(said) && /usually order every \d+ day|too few|which happens with them/.test(said) && /what they usually buy/i.test(said), said.slice(0, 500));
      check("nothing there is empty", !/No value|undefined|NaN/.test(said));
      check("the answer is on the first screen", (await page.locator(".tt-facts").boundingBox()).y < 400, JSON.stringify(await page.locator(".tt-facts").boundingBox()));
      await shot("customer");
      await page.goto("about:blank");
      await page.goto(`${url}/#account=${encodeURIComponent(name)}`, { waitUntil: "load" });
      await top.waitFor();
      check("an old link to the customer opens the same page", /thing=customer/.test(page.url()) && (await page.locator(".om-thing-h h1").innerText()) === name, page.url());
      await top.locator('[data-top="buys"] tbody a').first().click();
      await page.locator('[data-thing-top="item"]').waitFor();
      const item = await page.locator('[data-thing-top="item"]').innerText();
      check("an item says who buys it, its price and cost, and who supplies it", /Price now/.test(item) && /Your cost/.test(item) && /who buys it/i.test(item) && /who supplies it/i.test(item), item.slice(0, 400));
      await shot("item");
      await page.locator('[data-top="suppliers"] tbody a').first().click();
      await page.locator('[data-thing-top="supplier"]').waitFor();
      check("a supplier says what is bought and what went up", /what you buy from them/i.test(await page.locator('[data-thing-top="supplier"]').innerText()));
      await shot("supplier");
    },
  },
  {
    surface: "app", name: "said-loosely", says: "an owner fills an action's form the way they write: what can be read is kept and said back, what can't is said and stays typed, a half-written note survives, and a mistake is taken back out",
    allow: [/^400 \/api\/owner$/, /status of 400 .*\/api\/owner$/],   // the form sent with an item and a price nobody can read, on purpose
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#business?thing=customer`, { waitUntil: "load" });
      await page.locator(".om-every tbody a").first().click();
      await page.locator('[data-thing-top="customer"]').waitFor();
      const form = (act) => page.locator(`form[data-act="${act}"]`), open = (act) => page.locator("details.ob-act", { has: form(act) }).locator("summary").click();
      const said = (re) => page.waitForFunction((s) => new RegExp(s).test([...document.querySelectorAll("[data-act-said], .ob-kept")].map((x) => x.textContent).join(" ")), re.source);
      await open("add_note");
      await form("add_note").locator("textarea").fill("Half a note, and the phone");
      const item = (await page.locator('[data-top="buys"] tbody th a').first().innerText());
      await open("set_agreed_price");
      const price = form("set_agreed_price");
      await price.locator("[name=item]").fill(item); await price.locator("[name=unit_price_usd]").fill("151,90"); await price.locator("[name=from]").fill("next friday");
      await price.locator("[type=submit]").click();
      await said(/could be two numbers/);
      check("a price that could be two is asked about, and everything typed is still there", (await price.locator("[name=item]").inputValue()) === item && (await price.locator("[name=from]").inputValue()) === "next friday");
      await shot("asked");
      await price.locator("[name=unit_price_usd]").fill("$151.9 each");
      await price.locator("[type=submit]").click();
      await said(/Kept: .* at \$151\.90 .* from Fri, /);
      check("the note half written is still there", (await form("add_note").locator("textarea").inputValue()) === "Half a note, and the phone", await form("add_note").locator("textarea").inputValue());
      check("the price agreed is beside the one they pay", /agreed \$151\.90/.test(await page.locator('[data-top="buys"]').innerText()), (await page.locator('[data-top="buys"]').innerText()).slice(0, 300));
      await shot("kept");
      await page.locator('[data-top="buys"] a', { hasText: "agreed $151.90" }).click();
      await page.waitForFunction(() => /thing=agreed_price/.test(location.hash) && document.querySelector('form[data-act="take_out"]'));
      await open("take_out");
      await form("take_out").locator("[type=submit]").click();
      await said(/Taken out: /);
      check("one entered by mistake comes back out, on the customer's page", /thing=customer/.test(page.url()) && !/agreed \$151\.90/.test(await page.locator(".om-main").innerText()));
    },
  },
  {
    surface: "app", name: "ask", says: "an owner taps a question, reads the answer, keeps it as a list, and is told when a question can't be answered",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#business`, { waitUntil: "load" });
      const chips = page.locator(".ak-chips a");
      await chips.first().waitFor();
      check("the map offers questions to tap", (await chips.count()) >= 3, `${await chips.count()}`);
      await shot("offered");
      const q = await chips.first().innerText();
      await chips.first().click();
      const card = page.locator('[data-answer="answer"]'), search = (words) => page.evaluate((w) => { location.hash = `business?q=${encodeURIComponent(w)}`; }, words);   // the box is in the top bar (app/today types in it)
      await card.waitFor();
      check("the tapped question is answered, with how it was read and which file", /How I read it: .+[\s\S]*From: .+/.test(await card.innerText()), `${q}: ${(await card.innerText()).slice(0, 400)}`);
      await search("best customers");
      await page.waitForSelector("[data-answer-keep]");
      const first = card.locator("tbody th a").first();
      check("the names it lists open their pages", /thing=customer&key=/.test(await first.getAttribute("href")), await first.getAttribute("href"));
      await shot("answer");
      await page.click("[data-answer-keep]");
      const built = page.locator("[data-answer-said] a");
      await built.waitFor();
      await shot("kept");
      await search("sales by rep");
      const no = page.locator('[data-answer="unsure"]');
      await no.waitFor();
      check("a question the files can't answer gets no figure, and others to ask", !/\$\d/.test(await no.innerText()) && (await no.locator(".ak-chips a").count()) >= 2, await no.innerText());
      await shot("unsure");
      await page.evaluate(() => { location.hash = "built"; });
      await card.waitFor({ state: "detached" });
      const list = page.getByText(/^Top \d+ customers$/).filter({ visible: true }).first();
      check("the kept list is in Build", await list.waitFor({ timeout: 20000 }).then(() => true, () => false), (await page.locator("main").first().innerText()).slice(0, 500));
      await shot("built");
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.evaluate(() => { location.hash = "business?q=best%20customers"; });
      await card.waitFor();
      check("it fits a smaller desktop", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "scrolls sideways");
      await shot("smaller");
    },
  },
  {
    surface: "app", name: "map-figures", says: "an owner looks up a customer on the map and reads every figure of its orders",
    async go({ page, url, check, shot }) {
      const seen = (sel) => page.locator(sel).evaluateAll((els) => els.filter((e) => e.getClientRects().length && getComputedStyle(e).visibility === "visible").length);
      const top = (sel) => page.locator(sel).first().evaluate((e) => e.getBoundingClientRect().top + scrollY);
      const said = (sel) => page.locator(sel).first().evaluate((r) => [...r.children].filter((c) => c.getClientRects().length).map((c) => c.innerText.trim()));
      const boxes = () => page.locator(".om *").evaluateAll((els) => els.filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)).map((e) => e.className.baseVal ?? e.className));
      await page.goto(`${url}/#business`, { waitUntil: "load" });
      await page.locator(".om-graph .om-node").first().waitFor();
      check("nothing on the map scrolls sideways", (await boxes()).length === 0, (await boxes()).join(", "));
      await shot("map");
      const words = await page.locator(".om-graph .om-word").evaluateAll((els) => els.map((e) => e.getBBox()).flatMap((a, i, all) => all.slice(0, i).filter((b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height)).length);
      check("no word on the drawing covers another", words === 0, String(words));
      await page.hover('.om-node[data-k="item"]');
      check("pointing at a box lights what it is joined to, and only that", await page.locator('.om-node.om-on[data-k="order_line"]').count() === 1 && await page.locator('.om-node.om-on[data-k="payment"]').count() === 0);
      await shot("pointed");
      await page.locator('.om-node[data-k="customer"]').click();
      await page.locator(".om-every tbody a").first().waitFor();
      const row = await said(".om-every tbody tr");
      check("a customer's row says its orders, its last order and its spend", row.length === 4 && /\d{4}/.test(row[2]) && /\$[\d,]+\.\d\d/.test(row[3]), row.join(" | "));
      await shot("customers");
      const name = (await page.locator(".om-every tbody a").first().innerText()).trim();
      await page.locator(".om-every tbody a").first().click();
      await page.waitForFunction((n) => document.querySelector(".om-thing-h h1")?.textContent === n, name);
      const order = await said('.om-panels tr:has(a[href*="thing=order"])');
      check("an order's row says its date, its total and whether it is open", order.length === 4 && /\$[\d,]+\.\d\d/.test(order[2]) && /(Yes|No)$/.test(order[3]), order.join(" | "));
      await shot("customer", { fullPage: true });
      const empty = ".om-obj .ws-props .ws-none", lines = ".om-lineage tbody tr";
      check("every empty property can be read", (await seen(empty)) === (await page.locator(empty).count()), `${await seen(empty)} of ${await page.locator(empty).count()}`);
      check("and every file line", (await seen(lines)) > 0 && (await seen(lines)) === (await page.locator(lines).count()), `${await seen(lines)} of ${await page.locator(lines).count()}`);
      await shot("opened", { fullPage: true });
    },
  },
  {
    surface: "app", name: "quote", says: "an owner writes a quote with several lines, Hubris fills the prices, a changed item loses the old one, and it opens to print adding up",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#business?thing=customer`, { waitUntil: "load" });
      await page.locator(".om-every tbody a").first().click();
      await page.getByRole("link", { name: "Write a quote" }).click();
      await page.waitForSelector("form[data-quote]");
      const box = (i, name) => page.locator("[data-quote-line]").nth(i).locator(`[name=${name}]`), money = (s) => Number(s.replace(/[^\d.]/g, ""));
      const said = async (words) => page.waitForFunction((w) => document.querySelector("[data-quote-said]")?.textContent.includes(w), words);
      // the items the form offers, the ones that sell most first
      const items = await page.$$eval("#qt-items option", (os) => os.map((o) => o.value));
      await box(0, "item").fill(items[0]); await box(0, "qty").fill("12");
      await box(1, "item").fill("Cut to length"); await box(1, "qty").fill("4"); await box(1, "price").fill("18.50");
      await box(1, "price").press("Enter");
      await page.waitForFunction(() => document.querySelector("[data-quote-line] .qt-why"));
      const price = await box(0, "price").inputValue();
      check("a price is filled and can be seen", (await box(0, "price").isVisible()) && Number(price) > 0, `visible ${await box(0, "price").isVisible()}, "${price}"`);
      check("it says where the price is from", /Filled from/.test(await page.locator(".qt-why").first().innerText()), await page.locator(".qt-why").first().innerText());
      await shot("priced");
      await box(0, "item").fill(items[1]);
      check("another item does not keep the first one's price", (await box(0, "price").inputValue()) === "", await box(0, "price").inputValue());
      await page.click("[data-quote-do=keep]");
      await said("Look it over");
      if (!(await box(0, "price").inputValue())) await box(0, "price").fill("20");
      await page.click("[data-quote-do=keep]");
      await page.waitForSelector("[data-doc]");
      const cells = await page.$$eval("[data-doc] .dc-table tbody tr:not([class])", (rs) => rs.map((r) => r.lastElementChild.textContent)), total = await page.locator("[data-doc] .dc-total b").innerText();
      check("it prints every line", cells.length === 2, `${cells.length} lines`);
      check("the lines add up to the total", Math.abs(cells.reduce((s, c) => s + money(c), 0) - money(total)) < 0.005, `${cells.join(" + ")} = ${total}`);
      await shot("paper", { fullPage: true });
    },
  },
  {
    surface: "app", name: "job-and-quote", says: "a job is logged with an item picked from the owner's own, a quote's boxes are named, its page shows every figure without a sideways scroll at 1440 and 1280, and a paper can be a photo", world: { papers: true },
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#business?thing=customer`, { waitUntil: "load" });
      await page.locator(".om-every tbody a").first().click();
      const job = page.locator("form[data-act=log_job]");
      await page.locator("details.ob-act > summary", { hasText: "Log a job" }).click();
      const listed = await job.locator("[name=item]").evaluate((x) => [...(x.list?.options ?? [])].map((o) => o.value));
      check("the item box offers the owner's own items", listed.length > 5, `${listed.length} offered`);
      const plain = await page.$$eval("form[data-act] input[type=number]", (xs) => xs.filter((x) => x.inputMode !== "decimal").map((x) => x.name));
      check("every number box asks for the number keys", !plain.length, plain.join(", "));
      await job.locator("[name=due]").fill("2026-07-10");
      if (listed.length) await job.locator("[name=item]").fill(listed[0]);
      await job.locator("[name=qty]").fill("12");
      await shot("job");
      await job.getByRole("button", { name: "Keep" }).click();
      await page.locator(APP).getByText("J-1", { exact: true }).first().waitFor();

      await page.getByRole("link", { name: "Write a quote" }).click();
      await page.waitForSelector("form[data-quote]");
      const line = page.locator("[data-quote-line]").first();
      await line.locator("[name=item]").fill("Cut to length"); await line.locator("[name=qty]").fill("1250"); await line.locator("[name=price]").fill("18.50");
      await shot("quote");
      await page.click("[data-quote-do=keep]");
      await page.waitForSelector("[data-doc]");
      for (const width of [1440, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        const out = await page.$$eval("[data-doc] :is(td.ws-num, .dc-total b)", (xs) => xs.filter((x) => { const r = x.getBoundingClientRect(), p = x.closest("[data-doc]").getBoundingClientRect(); return !r.width || r.left < p.left || r.right > p.right; }).map((x) => x.textContent));
        check(`at ${width}, every figure is on the page as it opens`, !out.length, out.join(", "));
        const slides = await page.$$eval("[data-doc], [data-doc] *", (xs) => xs.filter((x) => x.scrollWidth > x.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(x).overflowX)).map((x) => x.className));
        check(`at ${width}, nothing on it scrolls sideways`, !slides.length, slides.join(", "));
        await shot(`paper-${width}`, { fullPage: true });
      }
      await page.goto(`${url}/#business?papers=1`);
      const send = page.locator("label:has([data-papers])");
      await send.waitFor();
      check("a paper can be a photo, taken or chosen", await send.locator("input").evaluate((x) => /image\/\*/.test(x.accept) && x.multiple && !x.hasAttribute("capture")), "not offered");
      const words = (await send.innerText()).trim();
      check("the button says what it does here", words === "Choose papers", words);
      await shot("papers");
    },
  },
  {
    surface: "app", name: "running-low", says: "with no amounts given (lib/order_amounts.js), what is running low is listed by supplier and every amount is the owner's to type; the pages carry what was typed and nothing else",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, had = await store.inputs(id), at = new Date().toISOString(), end = had.rows.reduce((m, r) => (r.when > m ? r.when : m), ""), back = (iso, n) => new Date(Date.parse(iso) - n * 86400000).toISOString().slice(0, 10);
      const sold = new Map();
      for (const r of had.rows) if (r.when > back(end, 112) && r.qty > 0) sold.set(r.code, (sold.get(r.code) ?? 0) + r.qty / 16);
      const items = [...new Map(had.bills.filter((b) => !b.credit && sold.get(b.code) > 5).map((b) => [b.code, b])).values()].slice(0, 6);
      await store.putInput(id, "stock_count", { name: "count.csv", at, rows: items.map((b, i) => ({ line: i + 2, code: b.code, what: b.what, supplier: b.supplier, onHand: Math.max(1, Math.round(sold.get(b.code) * 0.4)), counted: end, casePack: null, minOrder: null, quotedLead: 10 })) });
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="card:orders"]').click();
      await page.waitForSelector("[data-buying=orders]");
      const card = await page.locator("[data-buying]").innerText(), folder = await page.locator('[data-td-folder="card:orders"]').innerText();
      check("Today says what is running low and that the owner says how many", /Running low\s*\d/.test(folder) && /You say how many of each\./.test(card) && !/number/.test(card), card);
      await shot("today");
      await page.locator("[data-buying] .ws-btn-1").click();
      await page.waitForSelector("form[data-paperwork]");
      const boxes = () => page.$$eval("[data-pw-row]", (rs) => rs.map((r) => [r.querySelector("[name=qty]").value, r.querySelector("[data-pw-tick]").checked]));
      check("every box is empty and nothing is ticked", (await boxes()).length > 1 && (await boxes()).every(([q, on]) => q === "" && !on), JSON.stringify(await boxes()));
      check("the screen says to type how many", /Type how many you want of each\./.test(await page.locator(".ws-tool-w").innerText()), await page.locator(".ws-tool-w").innerText());
      await shot("list", { fullPage: true });
      await page.locator("[data-pw-row] [name=qty]").first().fill("37");
      await page.locator("[data-pw-make]").click();
      await page.waitForSelector(".dc-paper");
      const paper = await page.$$eval(".dc-table tbody tr:not([class])", (rs) => rs.map((r) => r.cells[2].textContent.trim()));
      check("the order carries what was typed and no other item", paper.length === 1 && paper[0] === "37", paper.join(", "));
      await shot("made", { fullPage: true });
    },
  },
  {
    surface: "app", name: "this-week", amounts: true, says: "on Monday every supplier's order is ready on Today: one press opens them all on one screen with only the odd lines marked, a number is changed, and each one prints, saves or copies alone",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, had = await store.inputs(id), at = new Date().toISOString(), DAY = 86400000;
      const back = (iso, n) => new Date(Date.parse(iso) - n * DAY).toISOString().slice(0, 10), end = had.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="card:orders"]').click();
      await page.waitForSelector("[data-buying=count]");
      check("with no stock count it asks for that one thing", /Send a stock count/.test(await page.locator("[data-buying] .ws-btn-1").innerText()));
      await page.locator("[data-buying]").scrollIntoViewIfNeeded();
      await shot("no-count");
      await page.getByRole("link", { name: "See what sold" }).click();
      await page.waitForSelector("form[data-paperwork]");
      check("and still shows what sold since each was last bought, with no number made up", (await page.locator('[data-l="Sold since"]').count()) > 0 && (await page.$$eval("[data-pw-row] [name=qty]", (xs) => xs.every((x) => x.value === ""))));
      await shot("known", { fullPage: true });
      // the count is made the day the files end, of every item bought: most about two weeks with last week's order on its way, some eight weeks, a few nearly out with nothing coming. Orders took 9 to 13 days
      const pace = new Map();
      for (const r of had.rows) if (r.when > back(end, 112) && r.qty) pace.set(r.code, (pace.get(r.code) ?? 0) + r.qty / 16);
      const items = [...new Map(had.bills.filter((b) => !b.credit && pace.has(b.code)).map((b) => [b.code, b])).values()], nos = [...new Set(had.bills.map((b) => b.bill))];
      await store.putInput(id, "stock_count", { name: "count.csv", at, rows: items.map((b, i) => ({ line: i + 2, code: b.code, what: b.what, supplier: b.supplier, onHand: Math.round(pace.get(b.code) * (i % 9 === 4 ? 0.4 : i % 3 ? 2.2 : 8)), counted: end, casePack: null, minOrder: null, quotedLead: null })) });
      // one item is ordered again while an order of it is long overdue: the line in doubt
      await store.putInput(id, "purchase_orders", { name: "orders.csv", at, rows: had.bills.filter((b) => !b.credit).map((b, i) => ({ line: i + 2, po: `N-${nos.indexOf(b.bill)}`, supplier: b.supplier, code: b.code, what: b.what, qty: b.qty, ordered: back(b.when, 9 + (nos.indexOf(b.bill) % 5)), received: b.when }))
        .concat(items.flatMap((b, i) => (i % 9 === 4 || i % 3 === 0 ? [] : [{ line: 90000 + i, po: i === 1 ? "N-SLOW" : `N-L${b.supplier[0]}`, supplier: b.supplier, code: b.code, what: b.what, qty: Math.ceil(pace.get(b.code)), ordered: back(end, i === 1 ? 70 : 4), received: null }])))
        // and one that never came, of an item nearly out: enough of it that nothing more is ordered
        .concat([{ line: 99999, po: "N-LOST", supplier: items[4].supplier, code: items[4].code, what: items[4].what, qty: Math.ceil(pace.get(items[4].code) * 20), ordered: back(end, 70), received: null }]) });
      await page.goto(`${url}/?again#home`, { waitUntil: "load" });
      const gaps = await page.locator("[data-tp-middle]").innerText();
      await page.locator('[data-td-folder="card:orders"]').click();
      await page.waitForSelector("[data-buying=orders]");
      const card = page.locator("[data-buying]"), said = await card.innerText();
      check("this week's orders are a folder on Today with how many, and no dollars on them", !/\$/.test(said) && /This week's orders\s*\d/.test(await page.locator('[data-td-folder="card:orders"]').innerText()), said.slice(0, 200));
      check("an order that never came is a gap once, and the orders say what still rests on it", /N-LOST from .* never came/.test(gaps) && /1 item is left off because an order that is overdue still counts/.test(said) && !/N-LOST/.test(said), said);
      await shot("today");
      await card.locator(".ws-btn-1").click();
      await page.waitForSelector("form[data-paperwork]");
      const again = page.locator(".mk-late li", { hasText: "N-LOST" });
      check("and names it beside a way to order it again", (await again.count()) === 1 && /batch=purchase_order/.test(await again.locator("a").getAttribute("href")), await page.locator(".mk-left").allInnerTexts().then((x) => x.join(" ")));
      const orders = await page.locator("[data-pw-order]").count(), rows = await page.locator("[data-pw-row]:not([data-wait])").count(), odd = await page.locator("[data-pw-row][data-odd]").count();
      const wait = await page.$$eval("[data-pw-row][data-wait]", (xs) => xs.map((x) => x.querySelector("[name=qty]").value === "" && !x.querySelector("[data-pw-tick]").checked && x.querySelector(".by-wait").textContent.length > 20));
      check("a line that waits for an answer is empty, unticked and says what is missing", wait.length > 0 && wait.length < rows / 3 && wait.every(Boolean), `${wait.length} beside ${rows}`);
      check("one press opens every order, each number filled in", new RegExp(`Look over the ${orders} orders`).test(said) && said.includes(`${rows} items from ${orders} suppliers`) && await page.$$eval("[data-pw-row]:not([data-wait]) [name=qty]", (xs) => xs.length > 0 && xs.every((x) => Number(x.value) > 0)), `${orders} orders, ${rows} lines`);
      check("only the odd lines are marked, each with its reason", odd > 0 && odd < rows / 2 && (await page.$$eval("[data-odd] .by-why", (xs) => xs.every((x) => x.textContent.length > 20))), `${odd} of ${rows}`);
      check("nothing runs off the side", await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await shot("orders", { fullPage: true });
      await page.locator("[data-pw-show=odd]").click();
      check("one press shows only those", (await page.locator("[data-pw-row]:visible").count()) === odd);
      await shot("to-check");
      await page.locator("[data-pw-show=all]").click();
      const first = page.locator("[data-pw-row]").first(), was = Number(await first.locator("[name=qty]").inputValue());
      await first.locator("[name=qty]").fill(String(was + 7));
      await page.locator("[data-pw-make]").click();
      await page.waitForSelector(".by-each");
      check("a page for each supplier, with the number changed", (await page.locator(".dc-paper").count()) === orders && (await page.locator(".dc-paper").first().innerText()).includes((was + 7).toLocaleString("en-US")));
      await page.evaluate(() => { window.said = []; window.print = () => { window.said.push(document.title); }; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t) => { window.copied = t; } } }); });
      await page.locator("[data-doc-one='1']").click();
      await page.emulateMedia({ media: "print" });
      check("one order prints or saves alone, under its own number", (await page.locator(".dc-paper:visible").count()) === 1 && /^Purchase order /.test(await page.evaluate(() => window.said[0])));
      await page.emulateMedia({ media: null });
      await page.evaluate(() => dispatchEvent(new Event("afterprint")));
      await page.locator("[data-pw-copy]").nth(1).click();
      const words = await page.evaluate(() => window.copied), second = await page.locator(".by-each li p").nth(1).innerText();
      check("one order copies alone, as words", words.includes(second.split(" ").slice(1).join(" ")) && /Quantity/.test(words), words.slice(0, 160));
      await shot("made", { fullPage: true });
      await page.goto(`${url}/?done#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="card:orders"]').click();
      await page.waitForSelector("[data-buying]");
      check("and Today says they were made", /This week's \d+ orders? (was|were) made|Already made this week/.test(await page.locator("[data-buying]").innerText()), await page.locator("[data-buying]").innerText());
      await page.locator("[data-buying]").scrollIntoViewIfNeeded();
      await shot("done");
    },
  },
  {
    surface: "app", name: "no-number", amounts: true, says: "a number the files can't give is not made up: an item says what is missing, a small doubt is one press away, and sales over 14 days old give no numbers at all and say what to send",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, had = await store.inputs(id), at = new Date().toISOString(), end = had.rows.reduce((m, r) => (r.when > m ? r.when : m), ""), back = (iso, n) => new Date(Date.parse(iso) - n * 86400000).toISOString().slice(0, 10);
      const sold = new Map();
      for (const r of had.rows) if (r.when > back(end, 112) && r.qty > 0) sold.set(r.code, (sold.get(r.code) ?? 0) + r.qty / 16);
      const items = [...new Map(had.bills.filter((b) => !b.credit && sold.has(b.code)).map((b) => [b.code, b])).values()].slice(0, 6), [open, twice] = items;
      await store.putInput(id, "stock_count", { name: "count.csv", at, rows: items.map((b, i) => ({ line: i + 2, code: b.code, what: b.what, supplier: b.supplier, onHand: Math.max(1, Math.round(sold.get(b.code) * 0.4)), counted: end, casePack: null, minOrder: null, quotedLead: 10 })) });
      await store.putInput(id, "purchase_orders", { name: "orders.csv", at, rows: [{ line: 2, po: "N-77", supplier: open.supplier, code: open.code, what: open.what, qty: null, ordered: back(end, 2), received: null },
        // another item's newest order went to someone the count doesn't name
        { line: 3, po: "N-78", supplier: "NORVANE SUPPLY", code: twice.code, what: twice.what, qty: Math.ceil(sold.get(twice.code)), ordered: back(end, 2), received: null }] });
      // and under a week's worth of it on one invoice twice, which would change its order by too little to be worth a word
      const own = had.rows.filter((r) => r.code === twice.code && r.when > back(end, 100) && r.qty > 0).sort((a, b) => a.qty - b.qty)[0], some = Math.max(2, Math.round(sold.get(twice.code) * 0.8)), one = { ...own, line: 900001, qty: some, cents: some * own.unitCents };
      const rows = [...had.rows, one, { ...one, line: 900002 }];
      await store.putInput(id, "invoices", { name: "sales.csv", at, rows });
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="card:orders"]').click();
      await page.waitForSelector("[data-buying=orders]");
      const both = (await page.locator("[data-buying]").innerText()), all = await page.locator('[data-td-folder="card:orders"]').innerText();
      check("with no orders kept Today gives no number and says what to say", /running low, with no number yet\. Say what is on its way from /.test(both) && !/puts a number in doubt/.test(both), `${all} ${both}`);
      await page.locator("[data-buying] .ws-btn-1").click();
      await page.waitForSelector("form[data-paperwork]");
      const boxes = () => page.$$eval("[data-pw-row]", (xs) => xs.map((x) => [x.querySelector("[name=qty]").value, x.querySelector("[data-pw-tick]").checked, x.hasAttribute("data-wait")]));
      check("every line waits: an empty box and no tick", (await boxes()).length > 1 && (await boxes()).every(([q, on, wait]) => q === "" && !on && wait), JSON.stringify(await boxes()));
      const none = page.locator("[data-pw-row]", { hasText: "N-77" });
      await shot("waits", { fullPage: true });
      // one press a supplier, and each order has its numbers
      for (let left = await page.locator("[data-way-none]").count(); left > 0; left--) { await page.locator("[data-way-none]").first().click(); await page.waitForFunction((n) => document.querySelectorAll("[data-way-none]").length < n, left); }
      check("one answer a supplier gives the numbers", (await boxes()).filter(([q, on]) => Number(q) > 0 && on).length >= 3, JSON.stringify(await boxes()));
      check("the line with nothing to go by says what is missing, with an empty box to type in", (await none.count()) === 1 && /No number yet N-77 .* gives no quantity/.test(await none.innerText()) && (await none.locator("[name=qty]").inputValue()) === "" && (await none.locator('[data-l="On order"]').innerText()).trim() === "Not known", await none.innerText());
      // how late a supplier bills is asked in its own block, only now, and only where it would change a number
      const lags = page.locator("[data-lag]"), late = await lags.count();
      check("how late a supplier bills is asked in that supplier's own block, once", (await page.locator("[data-pw-order] [data-lag]").count()) === late && (await page.locator("[data-pw-order]").evaluateAll((xs) => xs.every((x) => x.querySelectorAll("[data-lag]").length <= 1))), `${late} asked`);
      await shot("bill-days", { fullPage: true });
      for (let left = late; left > 0; left--) { await lags.first().locator("[data-lag-days]").fill("0"); await lags.first().locator("[data-lag-save]").click(); await page.waitForFunction((n) => document.querySelectorAll("[data-lag]").length < n, left); }
      check("the answer clears the question", !/How many days after the goods/.test(await page.locator("body").innerText()));
      const how = page.locator("[data-pw-row]", { hasText: twice.what }).locator(".by-how");
      check("how a number was worked out is closed until pressed", (await how.count()) === 1 && !(await how.locator("p").first().isVisible()));
      await how.locator("summary").click();
      check("one press gives each step, and what is seldom put right by looking, but not what is too small to change the order", /^Sells about /.test(await how.locator("p").first().innerText()) && /your newest order for it, of .*, went to NORVANE SUPPLY/.test(await how.innerText()) && !/twice/.test(await how.innerText()), await how.innerText());
      await shot("no-number", { fullPage: true });
      const button = page.locator("[data-pw-make]"), total = await page.locator("[data-pw-total]").innerText();
      await none.locator("[name=qty]").fill("40");
      check("a number typed there ticks it and counts it in", (await none.locator("[data-pw-tick]").isChecked()) && (await page.locator("[data-pw-total]").innerText()) !== total && !(await button.isDisabled()), await page.locator("[data-pw-total]").innerText());
      await shot("type-how-many");
      // the same business, its last three weeks of sales never sent
      const stops = back(end, 21);
      await store.putInput(id, "invoices", { name: "sales.csv", at, rows: rows.filter((r) => r.when <= stops) });
      await store.putInput(id, "stock_count", { name: "count.csv", at, rows: items.map((b, i) => ({ line: i + 2, code: b.code, what: b.what, supplier: b.supplier, onHand: 1 + i, counted: stops, casePack: null, minOrder: null, quotedLead: 10 })) });
      await store.putInput(id, "purchase_orders", { name: "orders.csv", at, rows: [] });
      await page.goto(`${url}/?old#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="card:orders"]').click();
      await page.waitForSelector("[data-buying=old]");
      const card = await page.locator("[data-buying]").innerText();
      check("sales too old to order from: Today says how old and what to send", /Your newest sales are \d+ days old, too old to order from\. Send your sales since/.test(card) && (await page.locator("[data-buying] [data-upload]").count()) === 1, card);
      await page.locator("[data-buying]").scrollIntoViewIfNeeded();
      await shot("old-today");
      await page.locator("[data-buying] a.ws-btn").click();
      await page.waitForSelector("form[data-paperwork]");
      check("the items stay in view, and none has a number", (await page.locator("[data-pw-row]").count()) > 0 && await page.$$eval("[data-pw-row]", (xs) => xs.every((x) => x.querySelector("[name=qty]").value === "" && !x.querySelector("[data-pw-tick]").checked)));
      await shot("old-orders", { fullPage: true });
    },
  },
  {
    surface: "app", name: "in-one-box", amounts: true, says: "what a supplier bills by the box and the shop sells one by one gets no number until the owner says how many are in a box, once; the order is then in whole boxes; and a count that names no unit is asked about once for the whole sheet",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, had = await store.inputs(id), at = new Date().toISOString(), end = had.rows.reduce((m, r) => (r.when > m ? r.when : m), ""), back = (iso, n) => new Date(Date.parse(iso) - n * 86400000).toISOString().slice(0, 10);
      const sold = new Map(), many = new Map();
      for (const r of had.rows) if (r.when > back(end, 112) && r.qty > 0) sold.set(r.code, (sold.get(r.code) ?? 0) + r.qty / 16);
      for (const b of had.bills) if (!b.credit && b.qty > 0) many.set(b.code, (many.get(b.code) ?? 0) + 1);
      const items = [...new Map(had.bills.filter((b) => !b.credit && sold.get(b.code) > 5 && many.get(b.code) > 4).map((b) => [b.code, b])).values()].slice(0, 5), it = items[0], IN = 24;
      // the same goods billed by the box of 24 at the price of a box, and nothing in the file that says so
      await store.putInput(id, "bills", { name: "bills.csv", at, rows: had.bills.map((b) => (b.code === it.code ? { ...b, qty: Math.max(1, Math.round(b.qty / IN)), unitCents: b.unitCents * IN, cents: Math.max(1, Math.round(b.qty / IN)) * b.unitCents * IN } : b)) });
      await store.putInput(id, "stock_count", { name: "count.csv", at, rows: items.map((b, i) => ({ line: i + 2, code: b.code, what: b.what, supplier: b.supplier, onHand: Math.max(1, Math.round(sold.get(b.code) * 0.4)), counted: end, unit: "EA", casePack: null, minOrder: null, quotedLead: 10 })) });
      // every bill had its order, so what is on its way is known, and the box is the one thing missing
      await store.putInput(id, "purchase_orders", { name: "orders.csv", at, rows: (await store.inputs(id)).bills.filter((b) => !b.credit).map((b, i) => ({ line: i + 2, po: `N-${b.bill}`, supplier: b.supplier, code: b.code, what: b.what, qty: b.qty, ordered: back(b.when, 10), received: b.when })) });
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="card:orders"]').click();
      await page.waitForSelector("[data-buying=orders]");
      const card = await page.locator("[data-buying]").innerText();
      check("Today says one has no number yet, and doesn't say none is in doubt", /1 more has no number yet/.test(card) && !/puts a number in doubt/.test(card), card);
      await page.locator("[data-buying] .ws-btn-1").click();
      await page.waitForSelector("form[data-paperwork]");
      const ask = page.locator("[data-sheet=item]"), box = ask.locator("[data-prop=box_of]");
      check("the screen asks how many are in one box, and what made it ask", (await box.count()) === 1 && (await ask.innerText()).includes("How many are in one box?") && (await ask.locator(".qt-why").innerText()).length > 20, await ask.innerText());
      const row = page.locator("[data-pw-row]", { hasText: it.what });
      const waits = async () => (await row.count()) === 1 && (await row.locator("[name=qty]").inputValue()) === "" && !(await row.locator("[data-pw-tick]").isChecked()) && /No number yet/.test(await row.innerText());
      check("and the item has no number until it is answered", await waits(), (await row.allInnerTexts()).join(" "));
      await shot("asked", { fullPage: true });
      await box.fill(String(IN));
      await ask.locator("[data-save]").click();
      await box.waitFor({ state: "detached" });
      const says = await row.first().innerText(), qty = Number(await row.first().locator("[name=qty]").inputValue());
      check("one answer gives the number, in whole boxes, and says both", qty > 0 && qty % IN === 0 && new RegExp(`${qty / IN} box(es)? of ${IN}`).test(says), `${qty}: ${says}`);
      check("and it isn't asked again", (await page.locator("[data-prop=box_of]").count()) === 0);
      check("the line links to where the number is kept", /thing=item/.test((await row.first().getByRole("link", { name: "Change how many are in one" }).getAttribute("href")) ?? ""));
      await shot("answered", { fullPage: true });
      const undo = page.locator("[data-undo]:visible");
      check("the last answer can still be put back", (await undo.count()) === 1, String(await undo.count()));
      await undo.first().click();
      await box.waitFor();
      check("and then it is asked again, with no number until it is", await waits(), (await row.allInnerTexts()).join(" "));
      await box.fill(String(IN));
      await ask.locator("[data-save]").click();
      await box.waitFor({ state: "detached" });
      await page.goto(`${url}/?again#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="card:orders"]').click();
      await page.waitForSelector("[data-buying=orders]");
      check("it is kept: Today has the number the next time too", !/no number yet/.test(await page.locator("[data-buying]").innerText()), await page.locator("[data-buying]").innerText());
      await shot("next-time");
      // the next count is made in boxes, and the sheet doesn't say so
      const inBoxes = async (day) => store.putInput(id, "stock_count", { name: "count.csv", at, rows: items.map((b, i) => ({ line: i + 2, code: b.code, what: b.what, supplier: b.supplier, onHand: b.code === it.code ? 2 : Math.max(1, Math.round(sold.get(b.code) * 0.4)), counted: day, casePack: null, minOrder: null, quotedLead: 10 })) });
      await inBoxes(end);
      await page.goto(`${url}/?count#business?thing=stock&batch=purchase_order`, { waitUntil: "load" });
      await page.waitForSelector("form[data-paperwork]");
      const sheet = page.locator("[data-count]"), words = await sheet.innerText();
      check("a count that says no unit is asked about once, with its own line read both ways", (await sheet.count()) === 1 && /Is this count in singles or in cases\?/i.test(words) && /2 counted\. In singles that is 2\. In boxes of 24 it is 48\./.test(words), words);
      check("and what it holds has no number until then", await waits());
      await shot("count", { fullPage: true });
      await sheet.locator("summary").click();
      check("It's mixed opens those items only", (await sheet.locator("details li").count()) === 1);
      await shot("count-mixed");
      await sheet.locator('[data-count-in="cases"]').click();
      await sheet.waitFor({ state: "detached" });
      check("one press reads the whole sheet by it", (await row.locator('[data-l="On hand"]').innerText()).trim() === "48" && Number(await row.locator("[name=qty]").inputValue()) > 0, await row.innerText());
    },
  },
  {
    surface: "app", name: "on-its-way", amounts: true, says: "a shop that keeps no purchase orders: what is on order says it isn't known, each supplier's order asks once what is already on its way, with no number until it is answered, and the answer takes it off",
    allow: [/400/],
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, had = await store.inputs(id), at = new Date().toISOString(), end = had.rows.reduce((m, r) => (r.when > m ? r.when : m), ""), back = (iso, n) => new Date(Date.parse(iso) - n * 86400000).toISOString().slice(0, 10);
      const sold = new Map(), many = new Map();
      for (const r of had.rows) if (r.when > back(end, 112) && r.qty > 0) sold.set(r.code, (sold.get(r.code) ?? 0) + r.qty / 16);
      for (const b of had.bills) if (!b.credit && b.qty > 0) many.set(b.code, (many.get(b.code) ?? 0) + 1);
      const items = [...new Map(had.bills.filter((b) => !b.credit && sold.get(b.code) > 5 && many.get(b.code) > 4).map((b) => [b.code, b])).values()].slice(0, 4);
      await store.putInput(id, "stock_count", { name: "count.csv", at, rows: items.map((b, i) => ({ line: i + 2, code: b.code, what: b.what, supplier: b.supplier, onHand: Math.max(1, Math.round(sold.get(b.code) * 0.4)), counted: end, casePack: null, minOrder: null, quotedLead: 10 })) });
      await store.putInput(id, "purchase_orders", { name: "orders.csv", at, rows: [] });
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="card:orders"]').click();
      await page.waitForSelector("[data-buying=orders]");
      await page.locator("[data-buying] .ws-btn-1").click();
      await page.waitForSelector("form[data-paperwork]");
      const order = page.locator("[data-pw-order]").first(), key = await order.getAttribute("data-pw-order"), mine = page.locator(`[data-pw-order="${key}"]`), row = mine.locator("[data-pw-row]").first(), cell = row.locator('[data-l="On order"]'), qty = row.locator("[name=qty]"), way = mine.locator(".mk-way");
      check("what is on order is said not to be known, never none", (await page.locator('[data-l="On order"]').allInnerTexts()).every((x) => x.trim() === "Not known"), (await page.locator('[data-l="On order"]').allInnerTexts()).join(", "));
      check("each supplier's order asks once what is already on its way", (await way.count()) === 1 && /already on its way, or here since your count and not billed yet\?/.test(await way.innerText()), await way.innerText());
      check("until then the box is empty and the line isn't ticked", await page.$$eval("[data-pw-row]", (xs) => xs.length > 0 && xs.every((x) => x.querySelector("[name=qty]").value === "" && !x.querySelector("[data-pw-tick]").checked)));
      await shot("asked", { fullPage: true });
      await way.locator("[data-way-none]").click();
      await mine.locator("[data-way-clear]").waitFor();
      const before = Number(await qty.inputValue());
      check("nothing on its way is none on order, and gives the number", (await cell.innerText()).trim() === "0" && before > 0 && (await row.locator("[data-pw-tick]").isChecked()), await cell.innerText());
      await shot("nothing");
      await mine.locator("[data-way-clear]").click();
      await mine.locator("[data-way-none]").waitFor();
      check("it can be asked again, and then there is no number", (await cell.innerText()).trim() === "Not known" && (await qty.inputValue()) === "");
      await way.locator("summary").click();
      const box = way.locator("[data-way-item]").first(), some = Math.max(1, Math.floor(before / 4));
      await box.fill("lots");
      await way.locator("[data-way-save]").click();
      await page.waitForFunction((k) => /Type how many/.test(document.querySelector(`[data-way="${k}"] [data-way-said]`)?.textContent ?? ""), key);
      check("words that are no number are refused beside the box, and stay typed", (await box.inputValue()) === "lots" && (await box.getAttribute("aria-invalid")) === "true");
      await box.fill(String(some));
      await shot("some-is");
      await way.locator("[data-way-save]").click();
      await mine.locator("[data-way-clear]").waitFor();
      const after = Number(await qty.inputValue());
      check("what is coming counts as on order, and that many fewer are ordered", (await cell.innerText()).trim() === String(some) && after < before && Math.abs(before - some - after) <= 1, `${before} less ${some} is ${after}, on order ${await cell.innerText()}`);
      check("the screen says what was answered, and that it is today's", /You said today that .* These orders go by that\./.test(await way.innerText()), await way.innerText());
      await shot("answered", { fullPage: true });
    },
  },
  {
    surface: "app", name: "paperwork", amounts: true, says: "what is running low becomes one purchase order a supplier, looked over and changed on one screen, printed together, and not offered twice; then statements for the customers who owe",
    allow: [/400/],
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, had = await store.inputs(id), end = had.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
      const recent = new Set(had.rows.filter((r) => r.qty > 0 && Date.parse(end) - Date.parse(r.when) < 40 * 86400000).map((r) => r.code)), by = new Map();
      for (const b of had.bills) if (recent.has(b.code)) (by.get(b.supplier) ?? by.set(b.supplier, new Map()).get(b.supplier)).set(b.code, b.what);
      const four = [...by].sort((a, b) => b[1].size - a[1].size).slice(0, 4).map(([s, items]) => [s, [...items].slice(0, 3)]);
      // counted the day the files end: almost nothing of three items from each of four suppliers
      await store.putInput(id, "stock_count", { name: "count.csv", at: new Date().toISOString(), rows: four.flatMap(([supplier, items], i) => items.map(([code, what], j) => ({ line: 2 + i * 10 + j, code, what, supplier, onHand: 1 + j, counted: end, casePack: null, minOrder: null, quotedLead: null }))) });
      await page.goto(`${url}/#business?thing=stock`, { waitUntil: "load" });
      await page.getByRole("link", { name: "Make purchase orders" }).click();
      await page.waitForSelector("form[data-paperwork]");
      const cards = page.locator("[data-pw-order]"), n = await cards.count(), button = page.locator("[data-pw-make]"), said = page.locator("[data-pw-said]");
      check("there is one order for each supplier", n === four.length && n === 4, `${n} orders`);
      const list = await page.$$eval("[data-pw-row]:not([data-wait])", (rs) => rs.map((r) => Number(r.querySelector("[name=qty]").value)));
      check("each quantity is filled in, and no line that waits for an answer is ticked", (await page.locator("[data-pw-row][data-wait] [data-pw-tick]:checked").count()) === 0 && list.length > 0 && list.every((q) => q > 0), list.join(", "));
      await shot("review", { fullPage: true });
      const first = page.locator("[data-pw-row]").first(), qty = first.locator("[name=qty]");
      await qty.fill("");
      check("an emptied quantity takes the item off", !(await first.locator("[data-pw-tick]").isChecked()));
      await qty.fill("5");
      await qty.press("Enter");
      check("Enter goes to the next row and makes nothing", await page.locator("[data-pw-row]").nth(1).locator("[name=qty]").evaluate((el) => el === document.activeElement) && await page.locator("form[data-paperwork]").count() === 1);
      const dollars = (t) => Number(t.replace(/[^\d.]/g, "")), sums = await page.locator("[data-pw-sum]").allInnerTexts(), allOf = await page.locator("[data-pw-total]").innerText();
      check("what it comes to is said before the press", dollars(allOf) > 0 && Math.abs(sums.reduce((t, s) => t + dollars(s.split("$")[1]), 0) - dollars(allOf)) < 0.01, allOf);
      await qty.fill("lots");
      await button.click();
      await page.waitForFunction(() => document.querySelector("[data-pw-said]").textContent.includes("Type a number"));
      check("a quantity that isn't one is refused beside the button, with everything else still typed", (await page.locator("[data-pw-row]:not([data-wait]) [name=qty]").last().inputValue()) === String(list.at(-1)), await said.innerText());
      await qty.fill("25");
      await page.fill("[name=from]", "12 Foundry Lane\n555 0100");
      await page.fill("[name=ship]", "Ashgrove dock 2\n400 Mill Road");
      check("the button says how many", (await button.innerText()) === `Make ${n} purchase orders`, await button.innerText());
      await button.click();
      await page.waitForSelector(".dc-stack");
      const pages = await page.$$eval(".dc-paper", (ps) => ps.map((p) => ({ words: p.innerText, qty: [...p.querySelectorAll(".dc-table tbody tr:not([class])")].map((r) => Number(r.cells[2].textContent.replace(/,/g, ""))) })));
      const sum = (xs) => xs.reduce((t, x) => t + x, 0);
      check("a page for each supplier", pages.length === n, `${pages.length} pages`);
      check("their lines add up to the list", sum(pages.flatMap((p) => p.qty)) === sum(list) - list[0] + 25, `${sum(pages.flatMap((p) => p.qty))} on paper, ${sum(list) - list[0] + 25} on the list`);
      check("each names its own supplier and no other", pages.every((p) => four.filter(([s]) => p.words.includes(s)).length === 1));
      check("each says where the business is", pages.every((p) => p.words.includes("12 Foundry Lane")));
      check("each says where to deliver", pages.every((p) => p.words.includes("400 Mill Road")));
      await shot("orders", { fullPage: true });
      await page.emulateMedia({ media: "print" });
      check("on paper each starts a new page, with nothing else of the app", (await page.locator(".dc-paper").nth(1).evaluate((p) => getComputedStyle(p).breakBefore)) === "page" && !(await page.locator(".dc-side").isVisible()));
      await page.emulateMedia({ media: null });
      // the same shortage again
      await page.goto(`${url}/#business?thing=stock&batch=purchase_order`);
      await page.waitForSelector(".mk-before");
      check("what was ordered is not offered again", (await page.locator("[data-pw-row]").count()) === 0 || !(await page.locator("[data-pw-row] th").allInnerTexts()).some((t) => pages[0].words.includes(t.split("\n")[0])), `${await page.locator("[data-pw-row]").count()} rows`);
      await shot("made", { fullPage: true });
      check("each opens alone, and the ones made together also open together", (await page.getByRole("link", { name: "Open to print" }).count()) === n && (await page.getByRole("link", { name: `Open all ${n} made together` }).count()) === 1);
      const was = await page.locator("[data-pw-row]").count();
      await page.locator("[data-pw-back]").first().click();
      await page.waitForFunction(() => /taken back/.test(document.querySelector("[data-business-said]")?.textContent ?? ""));
      check("one that was never sent is short again", (await page.locator("[data-pw-row]").count()) > was, `${await page.locator("[data-pw-row]").count()} rows`);
      // statements
      await page.goto(`${url}/#business?thing=customer`);
      await page.getByRole("link", { name: "Make statements" }).click();
      await page.waitForSelector("form[data-paperwork=statement]");
      await page.locator("[data-pw-all]").check(); await page.locator("[data-pw-all]").uncheck();
      check("with none ticked there is nothing to press", await button.isDisabled(), await button.innerText());
      for (const i of [0, 1]) await page.locator("[data-pw-tick]").nth(i).check();
      await shot("customers");
      await button.click();
      await page.waitForSelector(".dc-stack");
      const owed = await page.$$eval(".dc-paper", (ps) => ps.map((p) => { const cents = (t) => Math.round(Number(t.replace(/[^\d.-]/g, "")) * 100); return [[...p.querySelectorAll(".dc-table tbody tr:not([class])")].reduce((t, r) => t + cents(r.lastElementChild.textContent), 0), cents(p.querySelector(".dc-total b").textContent)]; }));
      check("two statements, each adding up to its total", owed.length === 2 && owed.every(([a, b]) => a === b && b > 0), JSON.stringify(owed));
      await shot("statements", { fullPage: true });
    },
  },
  {
    surface: "app", name: "who-buys", says: "an owner clicks from the map to a customer, sees what they stopped buying, opens that item, and sees who buys it and what each pays",
    async go({ page, url, check, shot }) {
      const app = page.locator(APP), card = page.locator(".tt");
      await page.goto(`${url}/#business`, { waitUntil: "load" });
      await page.locator('.om-graph a[href="#business?thing=customer"]').first().focus();
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => location.hash === "#business?thing=customer");
      await page.getByRole("link", { name: "See all" }).click();
      await page.getByRole("link", { name: "Calloway Precision" }).first().click();
      await card.waitFor();
      check("what they stopped buying is said", await card.locator('[data-top="stopped"] tbody tr').count() > 0, (await card.innerText()).slice(0, 300));
      await shot("customer");
      const item = card.locator('[data-top="stopped"] tbody th a').first(), name = (await item.innerText()).trim();
      await item.click();
      await page.locator('[data-thing-top="item"]').waitFor();
      check("the item opens on who buys it", (await app.innerText()).includes(name) && (await card.innerText()).includes("Calloway Precision"), (await card.innerText()).slice(0, 300));
      await shot("item");
    },
  },
  {
    surface: "app", name: "own-kind", says: "an owner sets up a kind of their own from a sheet, fills it, changes it by hand, takes it off the map and puts it back",
    allow: [/^422 \/api\/owner$/, /^409 \/api\/owner$/, /status of (422|409) .*\/api\/owner$/],   // the form sent unfinished, and "it is filled in: take it off?", both on purpose
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, had = (await store.inputs(id)).setup;
      await store.putInput(id, "setup", { rows: { ...had, kinds: {}, kinds_off: {}, entered: { ...(had.entered ?? {}), mold: [] } }, at: new Date().toISOString() });
      const app = page.locator(APP);
      await page.goto(`${url}/#business`, { waitUntil: "load" });
      await page.getByRole("link", { name: "Add a kind of your own" }).click();
      await page.locator("[data-kind-form]").waitFor();
      await shot("blank");
      await page.locator('[data-kind-row] [name="name"]').nth(1).fill("Last serviced");
      await page.locator('[name="kind_name"]').fill("Oven");
      await page.waitForFunction(() => document.querySelectorAll('[data-kind-row] [name="type"]')[1].value === "date");
      await page.getByRole("link", { name: "Cancel" }).click();
      await page.getByRole("link", { name: "Add a kind of your own" }).click();
      await page.locator("[data-kind-form]").waitFor();
      check("cancelled, the form is blank again", await page.locator('[name="kind_name"]').inputValue() === "", await page.locator('[name="kind_name"]').inputValue());
      await page.locator(".om-back a").focus();
      await page.keyboard.press("Tab");
      check("the spreadsheet button is reached by keyboard", await page.evaluate(() => document.activeElement?.matches("[data-kind-sheet]")), await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120)));
      const rows = Array.from({ length: 12 }, (_, i) => [`M-${100 + i}`, { day: "2026-01-31" }, 1200 + i, i % 2 ? "Running" : "Down", `bay ${i}`]);
      const book = xlsxOf({ Trucks: [["Truck", "Miles"], ["T1", 10], ["T2", 20]], Molds: [["Mold number", "Last pulled", "Shots", "State", "Where"], ...rows] });
      await page.locator("[data-kind-sheet]").setInputFiles({ name: "tooling.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(book) });
      await page.getByText("tooling.xlsx: 12 lines read.").waitFor();
      const box = (i, name) => page.locator("[data-kind-row]").nth(i).locator(`[name="${name}"]`);
      check("it is named from the sheet's own heading", await page.locator('[name="kind_name"]').inputValue() === "Mold", await page.locator('[name="kind_name"]').inputValue());
      const types = await page.locator('[data-kind-row] [name="type"]').evaluateAll((xs) => xs.map((x) => x.value));
      check("what goes in each column is told from its values", types.join() === "text,date,number,choices,text", types.join());
      await shot("read");
      await page.getByRole("button", { name: "Put it on your map" }).click();
      check("what is missing is asked for", /Say what a mold is/.test(await page.locator("[data-kind-said]").filter({ hasText: /\S/ }).innerText()), "not asked");
      check("nothing is kept yet", !(await store.inputs(id)).setup.kinds?.mold, "kept");
      await page.locator('[name="kind_means"]').fill("Each mold in the tool room.");
      // another sheet of the file and back: what the owner wrote stays
      await page.locator("[data-kind-tab]").selectOption({ label: "Trucks" });
      await page.getByText("tooling.xlsx: 2 lines read.").waitFor();
      check("another sheet is read, and the owner's own words stay", await page.locator('[name="kind_name"]').inputValue() === "Truck" && await page.locator('[name="kind_means"]').inputValue() === "Each mold in the tool room.", await page.locator('[name="kind_name"]').inputValue());
      await page.locator("[data-kind-tab]").selectOption({ label: "Molds" });
      await page.getByText("tooling.xlsx: 12 lines read.").waitFor();
      await box(2, "unit").fill("shots");
      await box(4, "name").fill("Bay");
      // back, and forward again: the form and its sheet are as they were left
      await page.goBack();
      await page.locator("[data-kind-form]").waitFor({ state: "detached" });
      await page.goForward();
      await page.getByText("This is as you left it.").waitFor();
      check("back and forward keep what was typed", await box(4, "name").inputValue() === "Bay" && await box(2, "unit").inputValue() === "shots" && await page.locator('[name="kind_means"]').inputValue() === "Each mold in the tool room.", "lost");
      await page.getByRole("button", { name: "Put it on your map" }).click();
      const card = page.locator("[data-own-sheet-view]");
      await card.waitFor();
      check("the same sheet is ready to fill it, the renamed column too", /12 molds to add/.test(await card.innerText()) && /bay 3/.test(await card.innerText()), (await card.innerText()).slice(0, 300));
      await shot("kept");
      const size = page.viewportSize();
      await page.setViewportSize({ width: size.width - 40, height: size.height });
      await page.waitForTimeout(400);
      check("a window made smaller keeps the sheet that is waiting", await card.isVisible(), "gone");
      await page.setViewportSize(size);
      await card.locator("[data-own-sheet-keep]").click();
      await card.waitFor({ state: "detached" });
      check("the molds are on its page", (await app.innerText()).includes("M-111"), "not listed");
      await page.getByRole("link", { name: "Change what you keep" }).click();
      await page.locator("[data-kind-form]").waitFor();
      await box(2, "name").fill("Shots run");
      await page.locator("[data-kind-more]").click();
      await box(5, "name").fill("Cavities");
      await box(5, "type").selectOption("number");
      await box(5, "unit").fill("cavities");
      await shot("change");
      page.on("dialog", (d) => d.accept());
      await page.locator("[data-kind-row]").nth(1).locator("[data-kind-less]").click();
      await page.getByRole("button", { name: "Keep these changes" }).click();
      await page.getByText("Kept. Molds are changed on your map.").waitFor();
      const { kinds, entered } = (await store.inputs(id)).setup;
      check("the new name took its values along, and what came off is kept out of sight", entered.mold[0].shots_run === 1200 && entered.mold[0].last_pulled === "2026-01-31" && !kinds.mold.properties.last_pulled && kinds.mold.properties.cavities.unit === "cavities", JSON.stringify([entered.mold[0], Object.keys(kinds.mold.properties)]));
      await page.getByRole("link", { name: "Change what you keep" }).click();
      await page.locator("[data-kind-off]").click();
      await page.getByText("Molds came off your map.").waitFor();
      await page.getByRole("link", { name: "Add a kind of your own" }).click();
      await page.locator("[data-kind-back]").click();
      await page.getByText("Molds are back on your map, with 12 molds.").waitFor();
      check("put back, it is all there", (await app.innerText()).includes("M-111"), "not listed");
      await shot("back");
    },
  },
  {
    surface: "app", name: "shape", says: "an owner builds a tool by hand and sees it on their own numbers before keeping it, changes it, and puts the earlier version back",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, lists = async () => (await store.inputs(id)).own ?? [], before = (await lists()).length;
      const see = page.locator("[data-shape-preview]"), said = page.locator("[data-sh-said]"), app = page.locator(APP);
      const settled = () => page.waitForFunction(() => { const s = document.querySelector("[data-shape-preview]"); return s && !s.hasAttribute("aria-busy"); });
      const part = (k) => page.locator(`[data-sh-rows="${k}"] > li`), pick = async (row, name, v) => { await row.locator(`select[name="${name}"]`).selectOption(v); await settled(); };
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.locator('a[href="#business?shape=1"]').click();
      await page.locator('.sh-kinds a[href*="on=customer"]').waitFor();
      await shot("about");
      await page.locator('.sh-kinds a[href*="on=customer"]').click();
      await page.locator("[data-shape-form]").waitFor();
      check("it is on their own numbers from the first screen", (await see.locator(".ws-table tbody tr").count()) > 3 && /\$/.test(await see.innerText()), await see.innerText());
      check("a chart is there already", /charts/i.test(await see.innerText()) && (await part("charts").count()) === 1, await see.innerText());
      await shot("start", { fullPage: true });
      const tap = page.locator(".sh-ex a").nth(1), says = await tap.innerText();
      check("three to five examples of their own", (await page.locator(".sh-ex a").count()) >= 4 && (await page.locator(".sh-ex a").count()) <= 6, says);
      await tap.click();
      await page.locator('.sh-ex a[aria-current]', { hasText: says.replace(/\s*[\d,]+$/, "") }).waitFor();
      check("one tap shows as many as it said", says.endsWith((await see.locator(".ws-count").first().innerText()).trim()), `${says} / ${await see.locator(".ws-count").first().innerText()}`);
      await shot("example");
      await page.locator(".sh-ex a").first().click();
      await page.locator('.sh-ex a[aria-current]', { hasText: "All" }).waitFor();
      // what the owner never had: how much each customer still owes, and how much of their buying that is
      await page.locator('[data-sh-more="calcs"]').click();
      await part("calcs").last().locator('[name="name"]').fill("Still owed");
      await pick(part("calcs").last(), "how", "linked");
      check("a half-made column says what it needs", /“Still owed”: choose what it is worked out from\./.test(await said.innerText()), await said.innerText());
      await pick(part("calcs").last(), "agg", "sum");
      await pick(part("calcs").last(), "over", "places|total_usd");
      await pick(part("calcs").last(), "cp", "open");
      check("half made, what was shown stays until it is whole again", (await said.innerText()) === "", await said.innerText());
      await page.locator('[data-sh-more="show"]').click();
      await pick(part("show").last(), "p", "still_owed");
      check("the new column is on their numbers", /still owed/i.test(await see.locator(".ws-table thead").innerText()), await see.locator(".ws-table thead").innerText());
      await part("show").last().locator("[data-sh-up]").click();
      await settled();
      await page.waitForFunction(() => /still owed/i.test(document.querySelector("[data-shape-preview] .ws-table thead th:nth-last-child(2)")?.textContent ?? ""));
      await page.locator('[name="sort_p"]').selectOption("still_owed");
      await settled();
      await page.locator('[data-sh-more="where"]').click();
      await pick(part("where").last(), "p", "still_owed");
      await part("where").last().locator('[name="v"]').fill("0");
      await page.locator('[data-sh-more="charts"]').click();
      await pick(part("charts").last(), "agg", "sum");
      await pick(part("charts").last(), "mp", "still_owed");
      await part("charts").last().locator('[name="label"]').fill("Owed in all");
      await page.waitForFunction(() => /owed in all/i.test(document.querySelector("[data-shape-preview]")?.innerText ?? ""));
      const figure = await see.locator(".ws-figure-v").first().innerText();
      check("the total is worked out", /^\$[1-9]/.test(figure), figure);
      check("nothing is kept by looking", (await lists()).length === before, "kept");
      await page.locator('[name="name"]').first().fill("Who owes us");
      await page.locator('[name="every"]').selectOption("1");
      await settled();
      await shot("made", { fullPage: true });
      await page.getByRole("button", { name: "Turn it on", exact: true }).click();
      await page.getByText("Turned on: Who owes us. It shows on Today every Monday.").waitFor();
      check("it opens as the tool it was shown as", (await app.locator(".ws-figure-v").first().innerText()) === figure && (await app.locator(".ws-tool-t").innerText()) === "Who owes us", await app.innerText());
      await shot("kept");
      // changed: one condition more, a column off, then put back
      await page.getByRole("link", { name: "Change it" }).click();
      await page.locator("[data-shape-form]").waitFor();
      const rows = await part("show").count();
      await part("show").nth(1).locator("[data-sh-less]").click();
      await settled();
      await page.waitForFunction((k) => document.querySelectorAll('[data-sh-rows="show"] > li').length === k, rows - 1);
      await page.locator('[name="every"]').selectOption("0");
      await settled();
      // or: one that ordered lately is on it too, whatever they owe
      for (const [p, op, v] of [["still_owed", ">", "5000"], ["last_order", ">=", "7"]]) {
        await page.locator('[data-sh-more="any"]').click();
        await pick(part("any").last(), "p", p);
        await pick(part("any").last(), "op", op);
        await part("any").last().locator('[name="v"]').fill(v);
        await part("any").last().locator('[name="v"]').blur();
        await settled();
      }
      check("any one of two is said and drawn", (await said.innerText()) === "" && (await see.locator(".ws-table tbody tr").count()) > 0 && /any one of these/.test(await page.locator(".sh-or").innerText()), await said.innerText());
      await page.locator(".sh-or").scrollIntoViewIfNeeded();
      await shot("or");
      await page.getByRole("button", { name: "Keep these changes" }).click();
      await page.getByText("Kept: Who owes us, as you changed it.").waitFor();
      const kept = (await lists()).find((o) => o.name === "Who owes us");
      check("the change is kept, with the version before behind it", kept.every === 0 && kept.versions.length === 1 && kept.versions[0].every === 1, JSON.stringify(kept).slice(0, 300));
      page.on("dialog", (d) => d.accept());
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.locator('[data-built-row="Who owes us"] th a').click();
      await page.locator('[data-bs-tab="map"]').click();
      await page.locator('[data-argo] [data-own-back="Who owes us"]').click();
      await page.getByText("Put back: Who owes us").waitFor();
      check("put back, it is as it was", (await lists()).find((o) => o.name === "Who owes us").every === 1, "not put back");
      // through two links: what each supplier's items sold for
      await page.goto(`${url}/#business?shape=1&on=supplier`, { waitUntil: "load" });
      await page.locator("[data-shape-form]").waitFor();
      await page.locator('[data-sh-more="calcs"]').click();
      await part("calcs").last().locator('[name="name"]').fill("Sold of theirs");
      await pick(part("calcs").last(), "how", "linked");
      await pick(part("calcs").last(), "agg", "sum");
      await pick(part("calcs").last(), "over", "bought_from.line_item|amount_usd");
      await page.locator('[data-sh-more="show"]').click();
      await pick(part("show").last(), "p", "sold_of_theirs");
      const theirs = await see.locator(".ws-table tbody tr td:last-child").allInnerTexts();
      check("a supplier's items' sales are added up", theirs.length > 1 && theirs.every((x) => /^\$[1-9]/.test(x)), theirs.join(" "));
      await part("calcs").last().scrollIntoViewIfNeeded();
      await shot("through");
      // from one that is there: a recipe of the book opened in its boxes, then a copy of a kept one
      await page.goto(`${url}/#business?shape=1`, { waitUntil: "load" });
      await page.locator('.sh-kinds a[href*="from="]').first().waitFor();
      await page.locator(".sh-from-h").scrollIntoViewIfNeeded();
      await shot("starts");
      await page.locator('a[href*="from=book%3Aslow_payers"]').click();
      await page.locator("[data-shape-form][data-from]").waitFor();
      await page.locator('[name="name"]').first().fill("Slowest to pay");
      await settled();
      await shot("from");
      await page.getByRole("button", { name: "Turn it on", exact: true }).click();
      await page.getByText("Turned on: Slowest to pay.").waitFor();
      await page.getByRole("link", { name: "Copy it" }).click();
      await page.locator("[data-shape-form][data-from]").waitFor();
      check("a copy has a name of its own", (await page.locator('[name="name"]').first().inputValue()) === "Slowest to pay copy", await page.locator('[name="name"]').first().inputValue());
      await page.getByRole("button", { name: "Turn it on", exact: true }).click();
      await page.getByText("Turned on: Slowest to pay copy.").waitFor();
      check("both are kept", (await lists()).filter((o) => o.name.startsWith("Slowest to pay") && o.recipe === "slow_payers").length === 2, (await lists()).map((o) => o.name).join(", "));
    },
  },
  {
    surface: "app", name: "shelf", says: "an owner who keeps 60 tools finds one by a word, puts it in a group of their own, and Today stays short",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, inputs = await store.inputs(id), asOf = inputs.rows.reduce((m, r) => (r.when > m ? r.when : m), "");
      const own = manyTools(inputs, asOf, MAX_OWN).map((o, i) => ({ ...o, ...(i === 13 ? { name: "Who bought lately" } : {}), ...(i < 5 ? { group: "Money coming in" } : {}) }));
      await store.putInput(id, "own", { name: "Your own", rows: own, at: new Date().toISOString() });
      const lines = page.locator("[data-shelf-says]:visible"), find = page.locator("[data-shelf-find]");
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await find.waitFor();
      check("all 60 are there, a row each", (await page.locator('[data-built-row][data-state="on"]:visible').count()) === MAX_OWN, `${await lines.count()}`);
      check("the drawing holds eight, and says how many more are in the table", (await page.locator(".bw-c", { hasText: "What we built" }).locator(".bw-n").count()) === 8 && /52 more in the table under this/.test(await page.locator(".bw-left").innerText()), await page.locator(".bw").innerText());
      await shot("built");
      await find.fill("bought LATELY");
      check("a word finds one", (await lines.count()) === 1 && /1 found/.test(await page.locator("[data-shelf-none]").innerText()), `${await lines.count()}`);
      await shot("found");
      await lines.first().locator("th a").click();
      await page.locator(".bw-more summary").click();
      await page.locator('.bw-group [name="group"]').fill("money coming in");
      await page.getByRole("button", { name: "Put it there" }).click();
      await page.getByText("Who bought lately is in Money coming in.").waitFor();
      check("it is in the group already there", (await store.inputs(id)).own[13].group === "Money coming in", "not grouped");
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await find.waitFor();
      await find.fill("zebra");
      check("a word none of them says is said", /Nothing here says that/.test(await page.locator("[data-shelf-none]").innerText()), "nothing said");
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder^="list:"]').first().waitFor();
      check("Today names twelve and a way to the rest", (await page.locator('[data-td-folder^="list:"]:visible').count()) === 12 && /48 more/.test(await page.locator(".td-own summary").innerText()), "not twelve");
      await page.locator(".td-own summary").click();
      await page.locator('[data-td-folder^="list:"]').last().click();
      check("one of the rest opens like any other", (await page.locator('[data-td-folder^="list:"]').last().getAttribute("aria-current")) === "true");
      await shot("today");
    },
  },
  {
    surface: "app", name: "own-sheet", says: "an owner fills a kind of their own from their Excel sheet: sees what would be kept, says which column is which, keeps it, and takes it back out",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, { setup } = await store.inputs(id);
      const kind = checkKind({ name: "Machine", means: "Each machine on the shop floor.", properties: { machine: { type: "text", means: "its name on the floor" }, serviced: { type: "date", means: "the last day it was serviced" }, hours: { type: "number", unit: "hours", means: "hours run since" }, state: { type: "text", means: "running or down", choices: ["running", "down"] } } }).kind;
      await store.putInput(id, "setup", { rows: { ...setup, kinds: { machine: kind.spec }, entered: { ...(setup.entered ?? {}), machine: [{ machine: "Press 1", hours: 310, day: "2026-01-02" }] } }, at: new Date().toISOString() });
      await page.goto(`${url}/#business?thing=machine`, { waitUntil: "load" });
      await page.waitForSelector("[data-own-sheet]", { state: "attached" });
      const rows = Array.from({ length: 14 }, (_, i) => [`Lathe ${i + 1}`, { day: "2026-01-31" }, 100 + i, i % 2 ? "Running" : "Down", "bay 2"]);
      const book = xlsxOf({ Repairs: [["Date", "Vendor", "Amount", "Description"], [{ day: "2026-01-31" }, "Bob", 30, "Belt"], [{ day: "2026-01-31" }, "Bob", 40, "Oil"]], Floor: [["Machine name", "Last done", "Hours", "State", "Where"], ["Press 1", { day: "2026-01-31" }, 400, "Parked", "bay 1"], ...rows, ["Total", "", 1500, "", ""]] });
      await page.locator("[data-own-sheet]").setInputFiles({ name: "floor.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from(book) });
      const card = page.locator("[data-own-sheet-view]");
      await card.waitFor();
      const first = await card.innerText();
      check("it says what would be kept, and that nothing is yet", /14 machines to add, 1 machine already here with something different, 1 line left out\. Nothing is kept until you say so\./.test(first), first.slice(0, 300));
      check("a value it can't read is said with its line", /Line 2, state: "Parked" is not one of running, down\./.test(first), first);
      await shot("looked");
      check("the file's other sheet is named", /This file has 2 sheets, and only this one is read/.test(first) && (await card.locator("[data-own-sheet-tab] option:checked").innerText()) === "Floor", first.slice(0, 200));
      check("a column it did not use is named, with the boxes open to say which it is", /Not used: Last done, Where\./.test(first) && await card.locator(".fs-cols").evaluate((d) => d.open), first);
      await card.locator('select[name="serviced"]').selectOption({ label: "Last done" });
      await page.waitForFunction(() => /serviced from nothing to Jan 31, 2026/.test(document.querySelector("[data-own-sheet-view]")?.innerText ?? ""));
      check("the columns stay open while they are being answered", await card.locator(".fs-cols").evaluate((d) => d.open), "closed");
      await card.locator("[data-own-sheet-change]").uncheck();
      await page.waitForFunction(() => document.querySelector("[data-own-sheet-keep]")?.textContent === "Add 14 machines");
      check("a tick taken off stays off, and the button says so", !(await card.locator("[data-own-sheet-change]").isChecked()), "ticked again");
      await card.locator("[data-own-sheet-change]").check();
      await page.waitForFunction(() => document.querySelector("[data-own-sheet-keep]")?.textContent === "Add 14 machines and change 1");
      check("nothing was kept by looking", (await store.inputs(id)).setup.entered.machine.length === 1, "kept");
      await shot("columns");
      await card.locator("[data-own-sheet-keep]").click();
      await card.waitFor({ state: "detached" });
      const said = await page.locator("[data-own-sheet-line]").innerText();
      check("it says what it kept", said === "Kept from floor.xlsx, Floor: 14 machines added, 1 machine changed.", said);
      check("the page lists them", (await page.locator(APP).innerText()).includes("Lathe 14"), "not listed");
      await shot("kept");
      page.on("dialog", (d) => d.accept());
      await page.locator("[data-own-sheet-out]").click();
      await page.waitForFunction(() => /taken out/.test(document.querySelector("[data-own-sheet-line]")?.textContent ?? ""));
      const left = (await store.inputs(id)).setup.entered.machine;
      check("taken back out, it is as it was", left.length === 1 && left[0].hours === 310 && left[0].serviced === undefined, JSON.stringify(left));
    },
  },
  {
    surface: "app", name: "board", says: "a shop with its own machines has a board of them by state and a calendar of their services, moves cards from the Move button, by keyboard and by dragging, on a slow or lost connection too, gives one to someone, and each move is on the machine's page and in the log",
    allow: [/^409 \/api\/owner$/, /status of 409 .*\/api\/owner$/, /ERR_FAILED/, /failed.*\/api\/owner/i],   // the card somebody else had moved, and the connection cut on purpose
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, { setup } = await store.inputs(id);
      const kind = checkKind({ name: "Machine", means: "Each machine on the shop floor.", properties: { machine: { type: "text", means: "its name on the floor" }, state: { type: "text", means: "how it stands", choices: ["Running", "Waiting on parts", "Down"] }, hours: { type: "number", unit: "hours", means: "hours run since its service" }, next_service: { type: "date", means: "the day it is serviced next" }, bay: { type: "text", means: "the bay it stands in" } } }).kind;
      // the month the invented company's day is in (appWorld)
      const day = (n) => `2026-06-${String(n).padStart(2, "0")}`;
      const machine = [["Press 1", "Running", 310, day(4), "A"], ["Press 2", "Running", 120, day(18), "A"], ["Lathe 3", "Down", 980, day(9), "B"], ["Mill 4", "Waiting on parts", 640, null, "B"], ["Saw 5", "Running", 75, day(18), "C"]]
        .map(([m, state, hours, next_service, bay]) => ({ machine: m, state, hours, ...(next_service ? { next_service } : {}), bay, day: "2026-01-02" }));
      await store.putInput(id, "setup", { rows: { ...setup, kinds: { machine: kind.spec }, entered: { ...(setup.entered ?? {}), machine } }, at: new Date().toISOString() });
      const held = async (name) => (await store.inputs(id)).setup.entered.machine.find((m) => m.machine === name);
      const moved = () => store.logs.filter((l) => l.client_id === String(id) && l.detail?.moved);
      const says = (words) => page.waitForFunction((w) => document.querySelector(".bd-said-t")?.textContent.includes(w), words);
      const card = (name) => page.locator(`.bd-card[data-title="${name}"]`), col = (at) => page.locator(`.bd-col[data-at="${at}"]`);

      await page.goto(`${url}/#business?thing=machine`, { waitUntil: "load" });
      await page.click("text=Board by state");
      await page.waitForSelector("[data-board]");
      check("a column for each state, in the order they were set up", (await page.locator(".bd-h h3").allInnerTexts()).join("|") === "Running|Waiting on parts|Down", (await page.locator(".bd-h h3").allInnerTexts()).join("|"));
      await shot("board");

      // the Move button, by the keyboard
      const button = card("Press 1").locator("[data-move]");
      await button.focus(); await page.keyboard.press("Enter");
      await page.waitForSelector(".bd-dialog[open]");
      const choices = await page.locator(".bd-choices button").allInnerTexts();
      check("it offers the other states and not the one it is in", choices.join("|") === "Waiting on parts|Down", choices.join("|"));
      await shot("move");
      { await page.keyboard.press("Tab"); await page.keyboard.press("Enter"); }
      await says("Moved Press 1 to Down.");
      await page.waitForFunction(() => document.querySelector('.bd-col[data-at="Down"] .bd-card[data-title="Press 1"]:not(.is-moving)'));
      check("it is kept", (await held("Press 1")).state === "Down", JSON.stringify(await held("Press 1")));
      check("the keyboard is still on the card that was moved", await page.evaluate(() => document.activeElement?.closest("[data-card]")?.dataset.title) === "Press 1", await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 120)));
      const line = moved().at(-1)?.detail;
      check("the log says who moved what, from where and to where", line?.kind === "machine" && line.moved.from === "Running" && line.moved.to === "Down" && line.who === "owner", JSON.stringify(line));
      await shot("moved");

      await page.locator(".bd-back").click();
      await says("Moved Press 1 to Running.");
      await page.waitForSelector('.bd-col[data-at="Running"] .bd-card[data-title="Press 1"]');
      check("put back, it is as it was", (await held("Press 1")).state === "Running", JSON.stringify(await held("Press 1")));

      await card("Press 2").dragTo(col("Down"));
      await says("Moved Press 2 to Down.");
      await page.waitForSelector('.bd-col[data-at="Down"] .bd-card[data-title="Press 2"]:not(.is-moving)');
      check("dragged, it is kept the same way", (await held("Press 2")).state === "Down", JSON.stringify(await held("Press 2")));

      // somebody else moved it since this page was drawn
      const s2 = (await store.inputs(id)).setup;
      await store.putInput(id, "setup", { rows: { ...s2, entered: { ...s2.entered, machine: s2.entered.machine.map((m) => (m.machine === "Saw 5" ? { ...m, state: "Down" } : m)) } }, at: new Date().toISOString() });
      await card("Saw 5").locator("[data-move]").click();
      await page.locator(".bd-choices button", { hasText: "Waiting on parts" }).click();
      await says("Someone moved Saw 5 since this was drawn: it is Down.");
      await page.waitForFunction(() => document.querySelector('.bd-col[data-at="Down"] .bd-card[data-title="Saw 5"]'));
      check("a card somebody else moved is not moved over", (await held("Saw 5")).state === "Down", JSON.stringify(await held("Saw 5")));

      // a lost connection: the card goes back, it says so, and the next one works
      await page.route("**/api/owner", (r) => (r.request().method() === "POST" ? r.abort() : r.fallback()));
      await card("Saw 5").locator("[data-move]").click();
      await page.locator(".bd-choices button", { hasText: "Running" }).click();
      await says("Saw 5 wasn't moved: no connection.");
      check("with no connection the card goes back where it was", await col("Down").locator('.bd-card[data-title="Saw 5"]:not(.is-moving)').count() === 1 && (await held("Saw 5")).state === "Down", await page.locator("[data-board]").innerText());
      await page.unroute("**/api/owner");
      // kept, and only the answer lost: it stands where it was put, and it says so
      await page.route("**/api/owner*", async (r) => { if (r.request().method() === "POST") { await r.fetch(); await r.abort(); } else await r.fallback(); });
      await card("Lathe 3").locator("[data-move]").click();
      await page.locator(".bd-choices button", { hasText: "Running" }).click();
      await says("Lathe 3 was moved. The line dropped, but that was kept.");
      check("a move whose answer was lost stands where it was put", await col("Running").locator('.bd-card[data-title="Lathe 3"]').count() === 1 && (await held("Lathe 3")).state === "Running" && !(await page.locator(".bd-back").isVisible()), await page.locator("[data-board]").innerText());
      await page.unroute("**/api/owner*");
      // a slow one: two moves of one card made one after the other are both kept, in the order they were made
      let slow = 0;
      await page.route("**/api/owner*", async (r) => { if (r.request().method() === "POST" || slow++ < 1) await new Promise((f) => setTimeout(f, 700)); await r.fallback(); });
      for (const to of ["Running", "Waiting on parts"]) { await card("Saw 5").locator("[data-move]").click(); await page.locator(".bd-choices button", { hasText: to }).click(); }
      check("on the page at once, before it is kept", await col("Waiting on parts").locator('.bd-card[data-title="Saw 5"]').count() === 1, await page.locator("[data-board]").innerText());
      await says("Moved Saw 5 to Waiting on parts.");
      await page.waitForFunction(() => document.querySelector('.bd-col[data-at="Waiting on parts"] .bd-card[data-title="Saw 5"]:not(.is-moving)'));
      check("on a slow connection both moves are kept, in order", (await held("Saw 5")).state === "Waiting on parts" && moved().slice(-2).map((l) => l.detail.moved.to).join("|") === "Running|Waiting on parts", JSON.stringify(moved().slice(-2)));
      await page.unroute("**/api/owner*");
      await page.waitForTimeout(900);

      await page.click("text=Calendar by next service");
      await page.waitForSelector("[data-calendar]");
      check("what has no day yet is under the month", (await page.locator(".cal-tray").innerText()).includes("Mill 4"), await page.locator(".cal-tray").innerText());
      await shot("calendar");
      await card("Mill 4").locator("[data-move]").click();
      await page.fill(".bd-dialog input[type=date]", day(11));
      await shot("day");
      await page.locator(".bd-dialog button[type=submit]").click();
      await says("Moved Mill 4 to");
      check("a day given to it is kept", (await held("Mill 4")).next_service === day(11), JSON.stringify(await held("Mill 4")));
      await card("Lathe 3").dragTo(page.locator(`.cal-day[data-day="${day(16)}"]`));
      await says("Moved Lathe 3 to");
      await page.waitForFunction((d) => document.querySelector(`.cal-day[data-day="${d}"] .bd-card[data-title="Lathe 3"]:not(.is-moving)`), day(16));
      check("dragged to another day, it is kept", (await held("Lathe 3")).next_service === day(16), JSON.stringify(await held("Lathe 3")));
      // to a day this month does not show: it says where it went, and the way there
      await card("Press 1").hover();
      await card("Press 1").locator("[data-move]").click();
      await page.fill(".bd-dialog input[type=date]", "2026-09-10");
      await page.locator(".bd-dialog button[type=submit]").click();
      await says("Moved Press 1 to Sep 10, 2026.");
      await page.click(".bd-said >> text=See it");
      await page.waitForSelector('.cal-day[data-day="2026-09-10"] .bd-card[data-title="Press 1"]');
      await page.click(".cal-nav >> text=Today");
      await page.waitForSelector(`.cal-day[data-day="${day(11)}"]`);
      await page.click(".cal-span >> text=Week");
      await page.waitForSelector(".cal.is-week");
      await shot("week");

      // a view kept is a list like any other
      await page.click("[data-own-keep]");
      await page.waitForFunction(() => /Turned on: Machines by next service/.test(document.querySelector("[data-yours-said]")?.textContent ?? ""));
      check("kept, it is one of the owner's lists", (await store.inputs(id)).own.some((o) => o.name === "Machines by next service"), "not kept");
      await page.goto(`${url}/#business?tool=Machines+by+next+service`, { waitUntil: "load" });
      await page.waitForSelector("[data-calendar]");
      await shot("kept");

      // given to someone from the card, and a half-typed note is not lost to somebody else's save
      await card("Mill 4").hover();
      await card("Mill 4").locator("[data-work-open]").click();
      await page.waitForSelector("[data-work-panel] textarea[name=note]");
      await page.fill("[data-work-panel] textarea[name=note]", "Ask about the belt");
      const s3 = (await store.inputs(id)).setup;
      await store.putInput(id, "setup", { rows: { ...s3, entered: { ...s3.entered, machine: s3.entered.machine.map((m) => (m.machine === "Press 2" ? { ...m, next_service: day(23) } : m)) } }, at: new Date().toISOString() });
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await page.waitForTimeout(600);
      check("a note half typed stays while somebody else's move comes in", await page.inputValue("[data-work-panel] textarea[name=note]") === "Ask about the belt", "gone");
      await page.selectOption("[data-work-panel] select[name=who]", { index: 1 });
      await page.click("[data-work-panel] button[type=submit]");
      await page.waitForFunction(() => /You|owner/i.test(document.querySelector('.bd-card[data-title="Mill 4"] .bd-who a')?.textContent ?? ""));
      await page.waitForFunction((d) => document.querySelector(`.cal-day[data-day="${d}"] .bd-card[data-title="Press 2"]`), day(23));
      await shot("given");

      await card("Mill 4").locator(".bd-t").click();
      await page.waitForSelector(".om-obj-acts");
      const its = await page.locator(APP).innerText();
      check("the change is on the machine's own page", its.includes("Mill 4") && its.includes(new Date(`${day(11)}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })), its.slice(0, 500));
      await shot("page");
    },
  },
  {
    surface: "app", name: "jobs-board", says: "the warehouse finishes a job on the jobs board and puts it back, a job is moved to another day on the calendar, and nobody without the right is offered a move",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, who = (await store.inputs(id)).rows[0].who;
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      const kept = await page.evaluate(async ([due, who]) => {
        const post = (args) => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ act: { name: "log_job", kind: "customer", key: who, args: { due, ...args } } }) }).then((r) => r.status);
        return [await post({ what: "Brackets, 40", price_usd: 5317.91 }), await post({ what: "Stair rail", price_usd: 1200 }), await post({ what: "Gate hinge", due: "2026-06-08" })];
      }, ["2026-06-15", who]);
      check("three jobs are logged", kept.every((s) => s === 200), kept.join(" "));
      const job = async (n) => (await store.inputs(id)).setup.entered.job[n];
      const says = (words) => page.waitForFunction((w) => document.querySelector(".bd-said-t")?.textContent.includes(w), words);
      await page.goto(`${url}/#business?thing=job&view=calendar&by=due`, { waitUntil: "load" });
      await page.reload();
      await page.waitForSelector("[data-calendar] .bd-card");
      check("what is past its day is said to be late", /\b1 late/.test(await page.locator(".cal-h").innerText()) && await page.locator('.cal-day[data-day="2026-06-08"] .wo-late').count() === 1, await page.locator(".cal-h").innerText());
      await shot("due");
      await page.locator(".bd-card [data-move]").first().focus();
      await page.keyboard.press("Enter");
      await page.click(".bd-dialog >> text=A week later");
      await says("Moved ");
      check("the job is due a week later", (await store.inputs(id)).setup.entered.job.every((j) => j.due.endsWith("-15")), JSON.stringify((await store.inputs(id)).setup.entered.job));

      await page.goto(`${url}/as/warehouse`, { waitUntil: "load" });
      await page.waitForSelector("[data-staff]");
      await page.evaluate(() => { location.hash = "business?thing=job&view=board&by=status"; });
      await page.waitForSelector("[data-board] .bd-card");
      const seen = await page.locator(APP).innerText();
      check("warehouse: the jobs and not a dollar", /Brackets/.test(seen) && !/\$\s?\d/.test(seen), seen);
      await shot("warehouse");
      const title = await page.locator(".bd-col[data-at=open] .bd-card").first().getAttribute("data-title"), n = (await store.inputs(id)).setup.entered.job.findIndex((j) => title.includes(j.job));
      await page.locator(".bd-col[data-at=open] [data-move]").first().click();
      await page.locator(".bd-choices button", { hasText: "Done" }).click();
      await says("Moved ");
      await page.waitForSelector(".bd-col[data-at=done] .bd-card:not(.is-moving)");
      check("the job is done, with the day it was done", (await job(n)).status === "done" && /^\d{4}-\d{2}-\d{2}$/.test((await job(n)).done), JSON.stringify(await job(n)));
      await shot("done");
      await page.click(".bd-back");
      await page.waitForFunction(() => !document.querySelector(".bd-col[data-at=done] .bd-card") && !document.querySelector(".is-moving"));
      check("put back, it is open with no day done", (await job(n)).status === "open" && !(await job(n)).done, JSON.stringify(await job(n)));

      await page.goto(`${url}/as/sales`, { waitUntil: "load" });
      await page.waitForSelector("[data-staff]");
      await page.evaluate(() => { location.hash = "business?thing=job&view=board&by=status"; });
      await page.waitForSelector("[data-board] .bd-card");
      check("sales: the board says who can move them, and offers no move", /Only the owner, manager, office or warehouse can move these\./.test(await page.locator(APP).innerText()) && await page.locator("[data-move]").count() === 0, (await page.locator(APP).innerText()).slice(0, 400));
      await shot("sales");
    },
  },
  {
    surface: "app", name: "staff", says: "someone the owner added lands on their own Today, opens the lists their role may see, and meets no figure hidden from it",
    async go({ page, url, world, check, shot }) {
      const { rows } = await world.app.store.inputs(world.app.id), spent = new Map();
      for (const r of rows) spent.set(r.who, (spent.get(r.who) ?? 0) + r.cents);
      const best = [...spent].sort((a, b) => b[1] - a[1])[0][0];
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      // the owner logs a job and a quote for their biggest customer, and keeps one more list
      const kept = await page.evaluate(async (who) => {
        const post = (body) => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.status);
        return [await post({ act: { name: "log_job", kind: "customer", key: who, args: { what: "Brackets", due: "2026-06-01", price_usd: 5317.91 } } }),
          await post({ act: { name: "log_quote", kind: "customer", key: who, args: { what: "Spring order", date: "2026-06-10", total_usd: 9241.57 } } })];
      }, best);
      check("the owner's job and quote are kept", kept.every((s) => s === 200), kept.join(" "));
      for (const [role, sees, jobs] of [["sales", true, false], ["office", true, true], ["warehouse", false, true]]) {
        await page.goto(`${url}/as/${role}`, { waitUntil: "load" });
        await page.waitForSelector("[data-staff]");
        const words = await page.locator(APP).innerText(), money = /\$\s?\d/;
        check(`${role}: their day is on it`, jobs ? /Job to finish, late/.test(words) : /Quote waiting/.test(words) && !/Job to finish/.test(words), words);
        check(`${role}: the same three parts the owner works in, with the first row open`, (await page.locator('[data-tp="today"] [data-td-pane]:visible').count()) === 1, words);
        check(`${role}: ${sees ? "their lists are on it" : "not a dollar on it"}`, sees ? /Your lists/i.test(words) : !money.test(words), words);
        check(`${role}: no word of Build`, !/\bBuil[dt]\b/.test(words), words);
        await shot(role);
        const lists = [];
        for (const f of await page.locator('[data-staff] [data-td-folder^="list:"]').all()) {
          await f.click();
          lists.push(await page.locator('[data-tp-middle] a[href*="tool="]').first().getAttribute("href"));
          const at = await page.locator(APP).innerText();
          check(`${role}: ${await f.innerText()} is worked here, with ${sees ? "no cost" : "no dollar"}`, (sees ? !/unit cost|last cost|left after cost|margin|costs you/i.test(at) : !money.test(at)) && !/\bBuil[dt]\b/.test(at), at);
        }
        if (lists.length) await shot(`${role}-worked`);
        check(`${role}: a list to open`, lists.length > 0, words);
        for (const [i, href] of lists.entries()) {
          await page.evaluate((h) => { location.hash = h; }, href);
          await page.waitForSelector("[data-room-body=business] .ws-tool-t");
          const seen = await page.locator(APP).innerText();
          check(`${role}: ${href} shows ${sees ? "no cost" : "no dollar"}`, sees ? !/unit cost|last cost|left after cost|margin/i.test(seen) : !money.test(seen), seen);
          if (!i) await shot(`${role}-list`);
          await page.click("text=Back to Today");
          await page.waitForSelector("[data-staff]");
          // how the same list is built, by its address: what it stands on, cut to what they may see, and nothing to change it by
          await page.evaluate((h) => { location.hash = h; }, href.replace("tool=", "build="));
          await page.locator("[data-wiring]").waitFor();
          const built = await page.locator(APP).innerText();
          check(`${role}: how it is built shows ${sees ? "no cost" : "no dollar"}, not the owner's words, and no button that changes it`, (sees ? !/unit cost|last cost|left after cost|margin|supplier bill/i.test(built) : !money.test(built)) && !/You said|You asked/.test(built) && !(await page.locator("[data-own-keep], [data-own-drop], .bw-acts").count()), built);
          if (!i) await shot(`${role}-build`, { fullPage: true });
          await page.click("text=Back to Today");
          await page.waitForSelector("[data-staff]");
        }
      }
    },
  },
  {
    surface: "app", name: "slow-line", says: "on a slow connection a press shows it was heard and a late answer never replaces the screen opened since; going back lands where the list was left",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#business?thing=customer`, { waitUntil: "load" });
      const row = page.locator(".om-every tbody a");
      await row.first().waitFor();
      // left far down the list, opened, and back
      await row.nth(30).scrollIntoViewIfNeeded();
      const name = await row.nth(30).innerText(), rowAt = () => row.nth(30).evaluate((e) => Math.round(e.getBoundingClientRect().top)), down = () => row.nth(30).evaluate((e) => Math.round(scrollY + (e.closest(".ws-scroll")?.scrollTop ?? 0)));
      const left = await rowAt(), far = await down();
      await row.nth(30).click();
      await page.waitForFunction((n) => document.querySelector(".om-thing-h h1")?.textContent === n, name);
      check("a page opened from a list starts at its top", (await page.evaluate(() => scrollY)) === 0, await page.evaluate(() => scrollY));
      await page.goBack();
      await page.waitForSelector(".om-every");
      await page.waitForTimeout(100);
      const now = await rowAt();
      check("going back lands where the list was left", far > 0 && Math.abs(now - left) < 60, `the row was at ${left}, ${far} down, and is back at ${now}`);
      // a slow signal: the first screen asked for answers last
      let slow = true;
      await page.route(/business=thing%3Dsupplier(%26|&|$)/, async (r) => { if (slow) await new Promise((ok) => setTimeout(ok, 3000)); await r.continue(); });
      await page.evaluate(() => { location.hash = "business?thing=supplier"; });
      const heard = await page.waitForFunction(() => document.body.classList.contains("is-waiting") && document.querySelector("[data-waiting]").textContent).then((h) => h.jsonValue());
      check("a tap on a slow signal shows it was heard", heard === "Opening.", heard);
      await page.evaluate(() => { location.hash = "business?thing=item"; });
      await page.waitForFunction(() => document.querySelector(".om-thing-h h1")?.textContent === "Items");
      await page.waitForFunction(() => !document.body.classList.contains("is-waiting"));
      await page.waitForTimeout(200);
      const title = await page.locator(".om-thing-h h1").innerText();
      check("a late answer does not replace the screen opened since", title === "Items", title);
      slow = false;
      // a list's chosen row, and "Back to the list"
      await page.evaluate(() => { location.hash = "business?tool=Past%20due"; });
      const mine = page.locator(".ws-tool-table tbody th a");
      await mine.first().waitFor();
      await mine.nth(12).scrollIntoViewIfNeeded();
      const at = await page.evaluate(() => scrollY);
      await mine.nth(12).click();
      await page.waitForSelector(".ws-details.is-chosen");
      check("the search box is in the bar, open", (await page.locator("[data-search-box]").isVisible()) && !(await page.locator("[data-search-open]").isVisible()));
    },
  },
  {
    surface: "app", name: "get-out", says: "an owner downloads a list, a grid and a kind of their own with every row, prints a list, and has their weekly report on the morning they chose; a warehouse person's file has no figure hidden from them",
    world: { today: "2026-12-21" },   // a Monday
    allow: [/^422 \/api\/owner$/, /status of 422 .*\/api\/owner$/],   // the report saved with no list ticked, on purpose
    async go({ page, url, world, check, shot }) {
      await page.clock.setFixedTime(new Date("2026-12-21T16:00:00Z"));
      const { store, id, keep } = world.app, { setup } = await store.inputs(id), xlsx = "Download as a spreadsheet";
      const kind = checkKind({ name: "Machine", means: "Each machine on the shop floor.", properties: { machine: { type: "text", means: "its name on the floor" }, serviced: { type: "date", means: "the last day it was serviced" }, hours: { type: "number", unit: "hours", means: "hours run since" } } }).kind;
      // sixty of them, ten more than its page lists, and one whose name a spreadsheet would run as a formula
      const machines = Array.from({ length: 60 }, (_, i) => ({ machine: i ? `Press ${i}` : "=1+1", serviced: "2026-11-02", hours: 100.5 + i, day: "2026-12-01" }));
      await store.putInput(id, "setup", { rows: { ...setup, kinds: { machine: kind.spec }, entered: { ...(setup.entered ?? {}), machine: machines } }, at: new Date().toISOString() });
      await keep({ name: "Every machine", asked: "every machine and when it was serviced", tool: { name: "Every machine", of: "machine", blocks: [{ id: "t", block: "table", show: ["machine", "serviced", "hours"], limit: 5 }] } });
      await keep({ name: "Every customer", asked: "every customer and what they spent", tool: { name: "Every customer", of: "customer", blocks: [{ id: "t", block: "table", show: ["account", "last_order", "spend_usd"], sort: [{ by: "spend_usd", dir: "desc" }], limit: 5 }] } });
      await keep({ name: "Sold in lines", asked: "every line by item", tool: { name: "Sold in lines", of: "order_line", filters: ["item"], blocks: [{ id: "t", block: "table", show: ["date", "account", "item", "qty"], limit: 5 }] } });
      await keep({ name: "Sold by month", asked: "what each customer bought by month", tool: { name: "Sold by month", of: "order_line", blocks: [{ id: "p", block: "pivot", rows: [{ property: "account" }], column: { property: "date", bucket: "month" }, measures: [{ op: "sum", property: "amount_usd" }], limit: 5 }] } });
      // moved to inside the app, as its own links do: the screen before is gone once its heading is
      const go = async (hash, wait) => { await page.evaluate((h) => { document.querySelector(".ow-main")?.replaceChildren(); location.hash = h; }, hash); await page.waitForSelector(wait); };
      const open = (hash, wait) => go(`#business?${hash}`, wait);
      await page.goto(`${url}/`, { waitUntil: "load" }); await page.waitForSelector(APP);

      await open("thing=machine", "[data-download]");
      await shot("kind");
      let f = await saved(page, page.getByRole("button", { name: xlsx }));
      check("the kind's file has all sixty, where its page lists fifty", f.sheets.Machines?.length === 61, `${f.sheets.Machines?.length} lines in ${f.name}`);
      check("a date is a date, a number is a number, and a name that looks like a formula is its own words", f.sheets.Machines?.[1] === "=1+1,2026-11-02,100.5", f.sheets.Machines?.[1]);
      check("the page says what was saved", (await page.locator("[data-download-said]").innerText()) === `Saved as ${f.name}`, await page.locator("[data-download-said]").innerText());

      await open("tool=Every+customer", "[data-download]");
      const total = (await store.inputs(id)).rows.reduce((m, r) => m.add(r.who), new Set()).size;
      f = await saved(page, page.getByRole("button", { name: xlsx }));
      check("the list's file has every customer, where its screen shows five", total > 5 && f.sheets["Every customer"].length === total + 1, `${f.sheets["Every customer"].length} lines for ${total} customers`);
      check("it says whose it is and the files' last day", /Ashgrove|Business/.test(f.sheets["About this file"].join()) && /last day/.test(f.sheets["About this file"].join()), f.sheets["About this file"].join(" | "));
      await shot("list");
      await page.getByRole("link", { name: "Print", exact: true }).click();
      await page.waitForSelector(".dc-paper");
      const paper = await page.locator(".dc-paper").innerText();
      check("the page to print has the business's name, the files' last day and every customer", paper.includes(world.app.business) && /Through [A-Z][a-z]+ \d+, 2026/.test(paper) && (await page.locator(".dc-table tbody tr").count()) === total, paper.slice(0, 200));
      await shot("paper");
      await page.emulateMedia({ media: "print" });
      check("on paper there are no buttons and no bar", !(await page.getByRole("button", { name: xlsx }).isVisible()) && !(await page.locator(".dc-side").isVisible()), "a button prints");
      await shot("printed", { fullPage: true });
      await page.emulateMedia({ media: null });

      await open("tool=Sold+by+month", "[data-download]");
      f = await saved(page, page.getByRole("button", { name: xlsx }));
      check("the grid's file has every customer and a column a month", f.sheets["Sold by month"].length === total + 1 && f.sheets["Sold by month"][0].split(",").length > 6, f.sheets["Sold by month"][0]);
      await page.getByRole("link", { name: "Print", exact: true }).click();
      await page.waitForSelector(".dc-paper");
      await shot("grid-paper");

      // a filter pressed, and Download pressed at once: the file is the filtered one, never the list just left
      await open("tool=Sold+in+lines", "[data-download]");
      const at = await page.getByRole("button", { name: xlsx }).boundingBox(), early = [];
      page.on("download", (d) => early.push(d.suggestedFilename()));
      // both presses land before the filtered screen is there
      await page.evaluate(() => { document.querySelector('.ob-built a[href*="f.item"]').click(); });
      await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await page.waitForFunction(() => /f\.item/.test(document.querySelector("[data-download]")?.dataset.download ?? ""));
      f = await saved(page, page.getByRole("button", { name: xlsx }));
      check("a file asked for right after a filter is filtered, and its name says so", early.every((n) => /item/.test(n)) && /item/.test(f.name) && /Only,/.test(f.sheets["About this file"].join("\n")), `${early.join(", ")}: ${f.sheets["About this file"].join(" | ")}`);

      // the weekly report: Wednesday first, so Monday's Today says nothing of it, then Monday
      await go("#built", "[data-room-body=built]");
      await page.getByRole("link", { name: /Weekly report/ }).click();
      await page.waitForSelector("form[data-report]");
      await shot("report-new");
      const pick = async (day) => { await page.locator('form[data-report] select[name="day"]').selectOption({ label: `${day} morning` }); await page.locator('form[data-report] button[type="submit"]').click(); await page.waitForFunction((d) => document.querySelector("[data-report-said]")?.textContent.includes(`every ${d} morning`), day); };
      for (const box of await page.locator('form[data-report] input[name="list"]').all()) await box.uncheck();
      await page.locator('form[data-report] button[type="submit"]').click();
      await page.waitForFunction(() => /Tick at least one/.test(document.querySelector("[data-report-said]")?.textContent ?? ""));
      for (const name of ["Every machine", "Every customer"]) await page.getByLabel(name, { exact: true }).check();
      await pick("Wednesday");
      await go("#home", ".td");
      check("on Monday, Today says nothing of a Wednesday report", (await page.locator("[data-report-ready]").count()) === 0, "it is there");
      await open("report=1", ".wp-set");
      await page.locator(".wp-set > summary").click();
      await pick("Monday");
      check("what was kept is said where the owner is looking", await page.locator("[data-report-said]").evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), "off the screen");
      await shot("report");
      await go("#home", ".td");
      await toFolder(page, "month");
      await page.waitForSelector("[data-report-ready]");
      check("on Monday, Today has the Monday report, with its lists named", /Every machine/.test(await page.locator("[data-report-ready]").innerText()), await page.locator("[data-report-ready]").innerText());
      await shot("today");
      await page.locator("[data-report-ready]").getByRole("link", { name: "Open it" }).click();
      await page.waitForSelector(".dc-paper");
      const report = await page.locator(".dc-paper").innerText();
      check("the report has both lists and the business's name", /Every machine/.test(report) && /Every customer/.test(report) && report.includes(world.app.business), report.slice(0, 200));
      f = await saved(page, page.getByRole("button", { name: xlsx }));
      check("its file has a sheet a list, every row", f.sheets["Every machine"]?.length === 61 && f.sheets["Every customer"]?.length === total + 1, Object.entries(f.sheets).map(([k, v]) => `${k} ${v.length}`).join(", "));

      await page.goto(`${url}/as/warehouse`, { waitUntil: "load" });
      await page.waitForSelector("[data-staff]");
      await page.evaluate(() => { location.hash = "#business?tool=Every+customer"; });
      await page.waitForSelector("[data-download]");
      await shot("warehouse");
      f = await saved(page, page.getByRole("button", { name: xlsx }));
      check("the warehouse's file has every customer and no figure hidden from them", f.sheets["Every customer"].length === total + 1 && f.sheets["Every customer"][0] === "Account,Last order", f.sheets["Every customer"][0]);
    },
  },
  {
    surface: "app", name: "work", says: "an owner gives three late invoices to the office person, who marks one waiting with a note from their own Today; the owner reads it, and a later file with one paid closes it without a tap",
    async go({ page, url, world, check, shot }) {
      const { app } = world, list = "#business?tool=Late+invoices", words = () => page.locator(APP).innerText();
      await app.keep({ name: "Late invoices", asked: "Who owes me past the due day?", recipe: "late_invoices", inputs: {}, every: "day" });
      // the office person has signed in once, so they are one of the people
      await page.goto(`${url}/as/office`, { waitUntil: "load" });
      await page.waitForSelector("[data-staff]");
      check("nothing is theirs yet", !/MINE/.test(await words()), await words());

      await page.goto(`${url}/${list}`, { waitUntil: "load" });
      const bar = page.locator('form[data-work="many"]'), said = bar.locator("[data-work-said]"), ticks = page.locator("[data-work-tick]");
      await bar.waitFor();
      const open = async () => { const m = (await page.locator(".wo-open").innerText()).match(/^([\d,]+) still open, past due \$([\d,.]+)/); return m ? m.slice(1).map((x) => Number(x.replace(/,/g, ""))) : [NaN, NaN]; };
      const [before, dollars] = await open();
      check("how many and how much is still open", before > 3 && dollars > 0, await page.locator(".wo-open").innerText());
      await bar.locator("button").click();
      check("a save with nothing ticked says so", (await said.innerText()) === "Tick the ones it is for first.", await said.innerText());
      for (const i of [0, 1, 2]) await ticks.nth(i).check();
      const keys = await ticks.evaluateAll((all) => all.slice(0, 3).map((t) => t.dataset.key));
      await bar.locator('[name="who"]').selectOption({ label: "Sam Invented" });
      await bar.locator('[name="due"]').fill("2026-06-19");
      await shot("ticked");
      await bar.locator("button").click();
      await said.filter({ hasText: "3 rows: given to Sam Invented." }).waitFor();
      await shot("given");

      await page.goto(`${url}/as/office`, { waitUntil: "load" });
      const mine = page.locator('form[data-work="mine"]');
      await mine.first().waitFor();
      check("the three are on the office person's own Today", (await mine.count()) === 3 && /3 are yours to finish/.test(await words()), await words());
      await shot("office-today");
      const waits = page.locator(`form[data-work="mine"][data-key=${JSON.stringify(keys[0])}]`);
      await waits.locator('[name="note"]').fill("Promised for Friday");
      // the same row is changed on another device first: nothing typed is lost, and a second tap keeps it
      const other = await page.evaluate(async (f) => (await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ work: { list: f.list, rows: [{ kind: f.kind, key: f.key, at: f.at }], set: { due: "2026-06-22" }, today: true } }) })).status, await waits.evaluate((f) => ({ ...f.dataset })));
      await waits.locator('button[value="waiting"]').click();
      const card = page.locator('[data-work-card="mine"] [data-work-said]');
      await card.filter({ hasText: "was changed since you opened this" }).waitFor();
      check("a row changed elsewhere says so, and the note is still in its box", other === 200 && (await waits.locator('[name="note"]').inputValue()) === "Promised for Friday" && /due Jun 22/.test(await words()), await words());
      await waits.locator('button[value="waiting"]').click();
      await page.locator('[data-work-card="mine"] [data-work-said]').filter({ hasText: "Marked waiting." }).waitFor();
      check("it says waiting, with the note kept", /Waiting/.test(await page.locator(".wo-mine", { has: waits }).innerText()) && (await waits.locator('[name="note"]').inputValue()) === "Promised for Friday", await words());
      await shot("office-waiting");

      await page.goto(`${url}/`, { waitUntil: "load" });
      await toFolder(page, "work");
      await page.locator('[data-work-card="team"]').waitFor();
      const team = await page.locator('[data-work-card="team"]').innerText();
      check("the owner's Today says who has them, and the note", /Sam Invented: 3 \(1 waiting\)/.test(team) && /Promised for Friday/.test(team), team);
      await shot("owner-today");

      // the next export has that invoice paid: the owner sends the file, and nothing else is done
      const { rows } = await app.store.inputs(app.id), no = keys[0].split("|").at(-1), paid = rows.filter((r) => r.invoice === no);
      const csv = [["Invoice No", "Invoice Date", "Customer", "Customer No", "Product Code", "Product", "Qty", "Unit Price", "Line Amount", "Due Date", "Paid Date"],
        ...paid.map((r) => [r.invoice, r.when, r.who, r.whoNo, r.code, `"${r.what.replace(/"/g, '""')}"`, r.qty, (r.unitCents / 100).toFixed(2), (r.cents / 100).toFixed(2), r.due, "2026-06-04"])].map((r) => r.join(",")).join("\n");
      await page.locator('[data-td-folder="open"]').click();   // where a newer file is sent
      await page.locator("input[type=file]").first().setInputFiles({ name: "MADE-UP-paid.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
      await page.waitForFunction(() => /I read/.test(document.querySelector("[data-said]")?.textContent ?? ""));
      await toFolder(page, "work");
      const news = await page.locator('[data-work-card="team"]').innerText();
      check("the owner's Today says it closed by itself", /Closed by itself: no longer on the list/.test(news) && /Sam Invented: 2/.test(news), news);
      await shot("owner-closed");
      await page.evaluate((h) => { location.hash = h; }, list);
      await page.locator(".wo-closed").waitFor();
      const [after, left] = await open(), cents = paid.reduce((s, r) => s + r.cents, 0);
      check("one fewer is open, by that invoice's dollars", after === before - 1 && Math.abs(dollars - left - cents / 100) <= 1, `${before} ${dollars}, then ${after} ${left}`);
      await page.locator(".wo-closed summary").first().click();
      const history = await page.locator(".wo-closed").innerText();
      check("the list keeps what happened to it", history.includes(no) && /marked it waiting and wrote .Promised for Friday/.test(history) && /You gave it to Sam Invented/.test(history), history);
      await shot("list-closed");

      await page.goto(`${url}/as/office`, { waitUntil: "load" });
      await mine.first().waitFor();
      check("the office person is told, and has two left", (await mine.count()) === 2 && /closed by itself on/.test(await words()), await words());
      await shot("office-after");
    },
    // the change that came second answers 409
    allow: [/409/],
  },
  {
    surface: "app", name: "pages", says: "an owner puts three kept tools on one page, gives it to the warehouse, who sees it first on Today without what is hidden from them, and leaves it open on a wall screen that says when the connection is gone",
    allow: [/ERR_INTERNET_DISCONNECTED/],
    async go({ page, url, world, check, shot, context }) {
      const { app } = world, { store, id } = app, { setup } = await store.inputs(id);
      const kind = checkKind({ name: "Machine", means: "Each machine on the shop floor.", properties: { machine: { type: "text", means: "its name on the floor" }, bay: { type: "text", means: "where it stands" }, state: { type: "text", means: "running or down", choices: ["running", "down"] }, waiting_on: { type: "text", means: "what it needs to run again" } } }).kind;
      const down = [["Press 4", "North", "Belt, due Tuesday"], ["Laser 2", "South", "New lens"], ["Lathe 1", "North", "Operator"]].map(([machine, bay, waiting_on]) => ({ machine, bay, state: "down", waiting_on, day: "2026-01-02" }));
      const running = Array.from({ length: 9 }, (_, i) => ({ machine: `Mill ${i + 1}`, bay: i % 2 ? "North" : "South", state: "running", day: "2026-01-02" }));
      await store.putInput(id, "setup", { rows: { ...setup, kinds: { ...(setup.kinds ?? {}), machine: kind.spec }, entered: { ...(setup.entered ?? {}), machine: [...down, ...running] } }, at: new Date().toISOString() });
      // on a kind only this business has, which is on no other map
      await store.putInput(id, "own", { name: "Your own", rows: [...((await store.inputs(id)).own ?? []), { name: "Machines down", asked: "Which machines are down?", every: 0, tool: { of: "machine", name: "Machines down", where: [{ property: "state", op: "=", value: "down" }], filters: [], blocks: [{ id: "figs", block: "figures", figures: [{ label: "Down now", measure: { op: "count" }, where: [] }] }, { id: "rows", block: "table", show: ["machine", "bay", "waiting_on"], sort: [{ by: "machine", dir: "asc" }], limit: 20 }] } }], at: new Date().toISOString() });
      await app.keep({ name: "Late invoices", asked: "Who owes me past the due day?", recipe: "late_invoices", inputs: {}, every: "day" });
      await app.keep({ name: "What we ship", asked: "What do we ship most?", every: 0, tool: { of: "item", name: "What we ship", where: [], filters: [], blocks: [{ id: "bars", block: "bar", x: "item", measure: { op: "sum", property: "sales_usd" } }, { id: "rows", block: "table", show: ["item", "sales_usd"], sort: [{ by: "item", dir: "asc" }], limit: 20 }] } });
      // the warehouse has signed in once, so they are one of the people
      await page.goto(`${url}/as/warehouse`, { waitUntil: "load" });
      await page.waitForSelector("[data-staff]");

      const see = page.locator("[data-page-preview]"), said = page.locator("[data-page-form] [data-sh-said]"), parts = page.locator("[data-pg-row]");
      const settled = () => page.waitForFunction(() => { const s = document.querySelector("[data-page-preview]"); return s && !s.hasAttribute("aria-busy"); });
      const pick = async (i, name, v) => { await parts.nth(i).locator(`select[name="${name}"]`).selectOption(v); await settled(); };
      const more = async () => { const had = await parts.count(); await page.locator("[data-pg-more]").click(); await parts.nth(had).waitFor(); await settled(); };
      await page.goto(`${url}/#business?tool=Machines+down`, { waitUntil: "load" });
      await page.getByRole("link", { name: "Put it on a page" }).click();
      await page.locator("[data-page-form]").waitFor();
      check("it opens with that tool on it, on their own numbers", (await parts.count()) === 1 && /Laser 2/.test(await see.innerText()), await see.innerText());
      await page.locator('[name="name"]').fill("Shop floor");
      await more();
      await pick(1, "as", "figures"); await pick(1, "from", "Late invoices");
      await more();
      await pick(2, "as", "chart");
      await parts.nth(2).locator('select[name="from"]').selectOption({ label: "What we ship: bars by item" }); await settled();
      await more();
      await pick(3, "from", "Late invoices");
      await more();
      await pick(4, "as", "note");
      check("a half-made part says what it needs", (await said.innerText()) === "Write the note, or take that part off.", await said.innerText());
      await parts.nth(4).locator('[name="words"]').fill("Second shift starts at 3:00. Check press 4 first.");
      await page.waitForFunction(() => /Check press 4/.test(document.querySelector("[data-page-preview]")?.innerText ?? ""));
      // moved, taken off, and put back where it was
      await parts.nth(4).locator("[data-pg-up]").click(); await settled();
      await page.waitForFunction(() => document.querySelectorAll('[data-pg-row]')[3]?.querySelector('[name="words"]'));
      await parts.nth(0).locator("[data-pg-less]").click(); await settled();
      await page.locator("[data-pg-undo]:not([hidden])").waitFor();
      check("a part taken off is gone from the look, and says so", (await parts.count()) === 4 && !/Laser 2/.test(await see.innerText()) && /Taken off: Machines down/.test(await page.locator("[data-pg-undo]").innerText()), await page.locator("[data-pg-undo]").innerText());
      await page.locator("[data-pg-back]").click(); await settled();
      await page.waitForFunction(() => document.querySelectorAll("[data-pg-row]").length === 5);
      check("the undo puts it back where it was", /Machines down/.test(await parts.nth(0).locator('select[name="from"]').inputValue()), "elsewhere");
      await page.getByLabel("Sam Invented").check(); await settled();
      await page.waitForFunction(() => /Sam Invented won't see/.test(document.querySelector("[data-page-form]")?.innerText ?? ""));
      check("it says what they won't see", /Sam Invented won't see .*What we ship.*: hidden for their role/.test(await page.locator("[data-page-form]").innerText()), await page.locator("[data-page-form]").innerText());
      check("nothing is kept by looking", !(await store.inputs(id)).setup.pages?.length, "kept");
      await shot("made", { fullPage: true });
      await page.getByRole("button", { name: "Keep it", exact: true }).click();
      await page.getByText("Kept: Shop floor. It is now first on Today for Sam Invented.").waitFor();
      await shot("page", { fullPage: true });
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.locator(".pg-built").waitFor();
      check("Built names it and who it is for", /Shop floor 5 parts, first on Today for Sam Invented/.test((await page.locator(".pg-built").innerText()).replace(/\s+/g, " ")), await page.locator(".pg-built").innerText());
      await page.locator(".pg-built").scrollIntoViewIfNeeded();
      await shot("built");
      const wallHref = `#business?page=${(await store.inputs(id)).setup.pages[0].id}&wall=1`;

      // on the wall, as it is left open: everything on a full HD screen, nothing cut off
      const size = page.viewportSize();
      await page.setViewportSize({ width: 1920, height: 1080 });
      await page.goto(`${url}/${wallHref}`, { waitUntil: "load" });
      await page.locator("[data-wall] .pg-part").first().waitFor();
      await page.waitForTimeout(500);
      const fits = () => page.evaluate(() => ({ page: document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth, cut: [...document.querySelectorAll("[data-wall] .pg-b")].filter((b) => b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1).map((b) => b.closest(".pg-part").innerText.slice(0, 40)), small: Math.min(...[...document.querySelectorAll("[data-wall] tbody :is(th, td)")].map((x) => parseFloat(getComputedStyle(x).fontSize))) }));
      const one = await fits();
      check("the wall fits 1920 by 1080 with nothing to scroll or cut off", one.page && !one.cut.length, JSON.stringify(one));
      check("its rows are large enough to read across a room", one.small >= 22, `${one.small}px`);
      check("every machine down is on it", /Laser 2/.test(await page.locator("[data-wall]").innerText()) && /Press 4/.test(await page.locator("[data-wall]").innerText()), await page.locator("[data-wall]").innerText());
      check("no menu is on it", !(await page.locator(".ow-top").isVisible()) && !(await page.locator(".ow-tabs").isVisible()), "a menu");
      check("it says the day the files reach and when it was checked", /Files to \w+ \d+, \d{4}\s*Checked \d+:\d\d [AP]M/.test(await page.locator(".wall-at").innerText()), await page.locator(".wall-at").innerText());
      await page.waitForTimeout(3200);
      await shot("wall");
      // a machine is mended while it is left open: it is off the wall the next time the page checks itself
      await context.setOffline(true);
      await page.locator("[data-wall-lost]:not([hidden])").waitFor();
      check("with the connection gone it says the numbers are old", /^No connection\. These numbers are from .*, not from now\./.test(await page.locator("[data-wall-lost]").innerText()), await page.locator("[data-wall-lost]").innerText());
      check("and still nothing is cut off, nor any machine gone from it", /Press 4/.test(await page.locator("[data-wall]").innerText()) && (await fits()).page && !(await fits()).cut.length, JSON.stringify(await fits()));
      await shot("wall-lost");
      const now = (await store.inputs(id)).setup;
      await store.putInput(id, "setup", { rows: { ...now, entered: { ...now.entered, machine: now.entered.machine.map((m) => (m.machine === "Laser 2" ? { ...m, state: "running" } : m)) } }, at: new Date().toISOString() });
      await context.setOffline(false);
      await page.locator("[data-wall-lost]").waitFor({ state: "hidden" });
      check("back on, it shows today's numbers by itself", !/Laser 2/.test(await page.locator("[data-wall]").innerText()) && /Press 4/.test(await page.locator("[data-wall]").innerText()), await page.locator("[data-wall]").innerText());
      await page.keyboard.press("Escape");
      await page.locator("[data-page-off]").waitFor();
      check("Escape leaves the wall for the page", await page.locator(".ow-top").isVisible(), page.url());
      await page.setViewportSize(size);

      // the warehouse: first on their Today, without the dollars, and with no word of what is hidden
      await page.goto(`${url}/as/warehouse`, { waitUntil: "load" });
      await page.locator("[data-today-page]").waitFor();
      const mine = await page.locator("[data-today-page]").innerText();
      check("their Today opens on the page, and on nothing beside it", await page.evaluate(() => document.querySelector('[data-td-folder="card:pages"]')?.getAttribute("aria-current") === "true" && document.querySelector("[data-tp-middle] [data-today-page]")?.checkVisibility() && ![...document.querySelectorAll("[data-td-pane]")].some((x) => x.checkVisibility())), "not first");
      check("they see the machines and the note", /Press 4/.test(mine) && /Second shift/.test(mine), mine);
      check("nothing hidden from them is on it, nor said to be", !/What we ship|\$|hidden/i.test(mine), mine);
      await shot("warehouse-today", { fullPage: true });
      await page.locator('[data-today-page] a[href*="wall=1"]').click();
      await page.locator("[data-wall]").waitFor();
      check("their wall holds back the same", !/What we ship|\$/.test(await page.locator("[data-wall]").innerText()), await page.locator("[data-wall]").innerText());
      check("at their own width it reads too", await page.locator('[data-wall] tbody th').first().evaluate((x) => { const r = x.getBoundingClientRect(), b = x.closest(".pg-b").getBoundingClientRect(); return r.height > 10 && r.bottom <= b.bottom + 1; }), "cut off");
      await shot("warehouse-wall");

      // taken out, and put back
      await page.goto(`${url}/${wallHref.replace("&wall=1", "")}`, { waitUntil: "load" });
      await page.locator("[data-page-off]").click();
      await page.getByText("Taken out: Shop floor.").waitFor();
      await page.locator("[data-page-back]").click();
      await page.getByText("Put back: Shop floor.").waitFor();
      check("put back, it is on Build again", await page.locator('.pg-built a[href*="pages="]').first().isVisible(), "gone");
    },
  },
  {
    surface: "app", name: "rules", says: "an owner says orders over $5,000 go to Maria, sees how often that would have happened, and switches it on; a file with one lands, and it is on Maria's own Today; the owner undoes it",
    async go({ page, url, world, check, shot }) {
      const { app } = world, words = () => page.locator(APP).innerText(), said = page.locator("[data-rule-said]"), see = page.locator("[data-rule-preview]");
      await page.goto(`${url}/as/sales`, { waitUntil: "load" });
      await page.waitForSelector("[data-staff]");
      app.db.store.business_people = app.db.store.business_people.map((p) => (p.id === "staff-sales" ? { ...p, name: "Maria Invented" } : p));

      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.locator(".ru-built").scrollIntoViewIfNeeded();
      await shot("built-empty");
      await page.locator(".ru-built a", { hasText: "Add a rule" }).click();
      const form = page.locator("[data-rule-form]"), box = (n) => form.locator(`[name="${n}"]`);
      const looked = () => page.waitForFunction(() => !document.querySelector("[data-rule-preview]")?.hasAttribute("aria-busy"));
      const pick = async (n, v) => { const back = page.waitForResponse((r) => r.request().method() === "POST" && /api\/owner/.test(r.url())); await box(n).last().selectOption(v); await back; await looked(); };
      await form.waitFor();
      check("an empty form says what to choose", /Choose what it watches first/.test(await page.locator(".ru").innerText()), await words());
      await pick("about", { label: "Orders" });
      await form.locator("[data-sh-more]").click();
      await pick("p", { label: "Total" });
      await pick("op", ">");
      await box("v").fill("5,000");
      await pick("what", { label: "Give it to someone" });
      await pick("who", { label: "Maria Invented" });
      await box("days").fill("3");
      await see.getByText("due 3 days later").first().waitFor();
      const seen = await see.innerText(), now = Number(seen.match(/matches now · ([\d,]+)/i)?.[1].replace(/,/g, ""));
      check("it says what it does, what matches now, and how often it would have happened", /When an order's total is over \$5,000, give it to Maria Invented, due 3 days later\./i.test(seen) && now >= 0 && /(Once|times)\s+Over the \d+ days to/i.test(seen), seen);
      await shot("form");
      await see.scrollIntoViewIfNeeded();
      await shot("preview");
      await form.locator("button[type=submit]").click();
      await said.filter({ hasText: "Orders for Maria Invented is on. It starts with the next new one." }).waitFor();
      check("what matches now is left as it was", /Nothing yet/.test(await words()) && new RegExp(`${now.toLocaleString("en-US")} match`).test(await words()), await words());
      await shot("on");

      // the next export: one order over, one under
      const { rows } = await app.store.inputs(app.id), like = rows.at(-1), day = rows.reduce((m, r) => (r.when > m ? r.when : m), "");
      const csv = [["Invoice No", "Invoice Date", "Customer", "Customer No", "Product Code", "Product", "Qty", "Unit Price", "Line Amount"],
        ["INV-990001", 100, 77], ["INV-990002", 1, 50]].map((r, i) => (i ? [r[0], day, like.who, like.whoNo, like.code, `"${like.what.replace(/"/g, '""')}"`, r[1], r[2].toFixed(2), (r[1] * r[2]).toFixed(2)] : r)).map((r) => r.join(",")).join("\n");
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      await page.locator("input[type=file]").first().setInputFiles({ name: "MADE-UP-orders.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
      await page.waitForFunction(() => /I read/.test(document.querySelector("[data-said]")?.textContent ?? ""));

      await page.goto(`${url}/as/sales`, { waitUntil: "load" });
      await page.locator('form[data-work="mine"]').first().waitFor();
      const hers = await words();
      check("the one over $5,000 is on Maria's own Today, and only that one", /1 is yours to finish/.test(hers) && /990001/.test(hers) && !/990002/.test(hers), hers);
      await shot("maria-today");

      await page.goto(`${url}/#business?rule=r1`, { waitUntil: "load" });
      await page.locator("[data-rule-undo]").waitFor();
      check("its page says what it did", /990001 went to Maria Invented, due/.test(await words()), await words());
      await shot("done");
      await page.locator("[data-rule-undo]").click();
      await said.filter({ hasText: "Undone:" }).waitFor();
      check("one tap takes it back", /Undone/.test(await page.locator(".ru-runs").innerText()) && !(await page.locator("[data-rule-undo]").count()), await words());
      await shot("undone");
      await page.locator('[data-rule-do="off"]').click();
      await said.filter({ hasText: "is off. What it did stays." }).waitFor();
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.locator(".ru-built li").first().scrollIntoViewIfNeeded();
      check("Built lists it, off", /Orders for Maria Invented\s+Off/i.test(await page.locator(".ru-built").innerText()), await page.locator(".ru-built").innerText());
      await shot("built");
      await page.goto(`${url}/#business?tool=Orders+for+Maria+Invented`, { waitUntil: "load" });
      await page.getByText("Do something with new ones").waitFor();
      await page.getByText("Do something with new ones").click();
      await form.waitFor();
      check("a list opens the form on itself", /Each time something new comes onto Orders for Maria Invented/.test(await form.innerText()), await form.innerText());
      await shot("from-a-list");

      // a kind of their own: a machine past 500 hours gets a service job, and the ones past it now get theirs at once
      const { setup, setupAt } = await app.store.inputs(app.id), p = (type, means) => ({ type, means });
      await app.store.swapInput(app.id, "setup", { at: "2026-06-13T10:00:00.000Z", was: setupAt, rows: { ...setup, entered: { ...setup.entered, machine: [{ machine: "Saw 1", hours: 620 }, { machine: "Saw 2", hours: 120 }] }, kinds: { ...setup.kinds,
        machine: { name: "Machine", plural: "Machines", means: "What we cut with.", key: "machine", title: "machine", properties: { machine: p("text", "its name"), hours: p("number", "hours run") } },
        service_job: { name: "Service job", plural: "Service jobs", means: "Work on a machine.", key: "job", title: "job", properties: { job: p("text", "what it is"), machine: p("text", "the machine"), due: p("date", "when") }, links: [{ by: "machine", to: "machine", says: "is for", back: "has" }] } } } });
      await page.goto(`${url}/#business?rule=new&on=machine`, { waitUntil: "load" });
      await form.waitFor();
      await form.locator("[data-sh-more]").click();
      await pick("p", { label: "Hours" });
      await pick("op", ">");
      await box("v").first().fill("500");
      await pick("what", { label: "Add one of your own things" });
      if (!(await form.locator("[data-rule-fill]").count())) await pick("kind", { label: "Service job" });
      await see.getByText("Adds Service job: Saw 1").waitFor();
      await shot("own-kind");
      await box("now").check();
      await form.locator("button[type=submit]").click();
      await said.filter({ hasText: "Service job: Saw 1 added" }).waitFor();
      check("the machine past 500 hours has its service job, and the other has none", (await app.store.inputs(app.id)).setup.entered.service_job?.map((x) => x.machine).join() === "Saw 1", await words());

      await page.goto(`${url}/#business?rule=new&on=customer`, { waitUntil: "load" });
      await form.waitFor();
      await box("now").check();
      await looked();
      await form.locator("button[type=submit]").click();
      await said.filter({ hasText: /on Today/ }).waitFor();
      await page.goto(`${url}/`, { waitUntil: "load" });
      await toFolder(page, "work");
      await page.locator("[data-rules-card]").scrollIntoViewIfNeeded();
      check("what a rule tells the owner is on Today", /new from the rules, this week/.test(await page.locator("[data-rules-card]").innerText()), await page.locator("[data-rules-card]").innerText());
      await shot("today");
    },
  },
  {
    surface: "app", name: "month", world: { day: 29, today: "2026-07-01" }, says: "on the first of July the owner opens what June came to from Today: its paid invoices are the ones the files settled, a figure opens its rows, it prints on one or two pages, and a list nobody opened is taken out",
    async go({ page, url, world, check, shot }) {
      const { app } = world, words = () => page.locator(APP).innerText();
      const list = { every: "day", asked: "Who owes me past the due day?" };
      await app.keep({ ...list, name: "Late invoices", recipe: "late_invoices", inputs: {} });
      await app.keep({ name: "Big and open", asked: "What is open over 2,000?", every: "day", tool: { of: "order", name: "Big and open", where: [{ property: "open", op: "=", value: true }, { property: "total_usd", op: ">", value: 2000 }], filters: [], blocks: [{ id: "rows", block: "table", show: ["account", "total_usd", "due"], sort: [{ by: "total_usd", dir: "desc" }], limit: 20 }] } });
      await page.goto(`${url}/as/office`, { waitUntil: "load" });
      await page.waitForSelector("[data-staff]");

      // June, as it would have gone: the sales file as it stood on each of these days, with the pass that follows a file
      const { store, id } = app, end = await store.inputs(id), sam = { id: "staff-office", name: "Sam Invented", role: "office", sees_costs: false, sees_prices: true };
      await store.putInput(id, "own", { name: "Your own", rows: end.own.map((o) => ({ ...o, made_at: "2026-05-20T15:00:00.000Z" })), at: "2026-05-20T15:00:00.000Z" });
      const work = async (at, who, nos, set) => {
        const inputs = await store.inputs(id), seat = who === sam ? seatOf(sam) : seatOf({ role: "owner" });
        const r = workAnswer(inputs, { list: "Late invoices", rows: nos.map((key) => ({ kind: "order", key, at: settle(inputs).work.find((e) => e.key === key)?.at ?? "" })), set }, { at, today: at.slice(0, 10), me: who === sam ? sam : { id: "owner", name: "Owner" }, seat, people: [sam] });
        if (r.say) throw new Error(r.say);
        await store.putInput(id, "setup", { rows: r.setup, at });
        await store.log({ client_id: id, at, trigger: "owner", what: r.log.what, detail: { ...r.log.detail, ...(who === sam ? { by: "office@invented.example", role: "office" } : {}) } });
      };
      const asOf = (day) => end.rows.filter((r) => r.when <= day).map((r) => (r.paid && r.paid > day ? { ...r, paid: undefined } : r));
      const days = ["2026-06-01", "2026-06-08", "2026-06-15", "2026-06-22", "2026-06-29"], late = new Set();
      for (const day of days) {
        const at = `${day}T15:00:00.000Z`, rows = asOf(day), reach = rows.reduce((m, r) => (r.when > m ? r.when : m), "");
        await store.putInput(id, "invoices", { name: "sales.csv", rows, at });
        await store.log({ client_id: id, at, trigger: "owner", what: "file_in", detail: { kind: "invoices", name: `MADE-UP-sales-${day}.csv`, lines: rows.length } });
        await runAgent({ store, clientId: id, trigger: "file", now: new Date(at) });
        // counted here from the lines themselves: every invoice late, or open and over 2,000, on one of these days
        const bills = new Map();
        for (const r of rows) { const k = `${r.who}|${r.invoice}`, b = bills.get(k) ?? bills.set(k, { cents: 0, due: r.due, paid: r.paid }).get(k); b.cents += r.cents; }
        for (const [k, b] of bills) if (!b.paid && ((b.due && b.due < reach && b.cents) || b.cents > 200000)) late.add(k);
        if (day === days[1]) {
          const on = rowsOnLists(await store.inputs(id)).find((l) => l.name === "Late invoices").on.rows.map((r) => r.key);
          await work(`${day}T16:00:00.000Z`, null, on.slice(0, 5), { who: sam.id });
          await work(`${day}T17:00:00.000Z`, sam, on.slice(0, 2), { state: "done" });
        }
      }
      await store.log({ client_id: id, at: "2026-05-19T15:00:00.000Z", trigger: "owner", what: "alerts_on", detail: {} });
      app.saw({ at: "2026-05-19T15:00:00.000Z", what: "today" });
      app.saw({ at: "2026-06-09T15:00:00.000Z", what: "list", key: "Late invoices" });
      const last = new Map();
      for (const r of asOf(days.at(-1))) { const k = `${r.who}|${r.invoice}`, b = last.get(k) ?? last.set(k, { cents: 0 }).get(k); b.cents += r.cents; b.paid = r.paid; }
      const paid = [...late].filter((k) => last.get(k)?.paid && last.get(k).cents > 0), dollars = Math.round(paid.reduce((s, k) => s + last.get(k).cents, 0) / 100);

      await page.goto(`${url}/`, { waitUntil: "load" });
      await toFolder(page, "month");
      const card = page.locator(".mo-card");
      await card.waitFor();
      check("Today says what June came to", new RegExp(`WHAT JUNE CAME TO[\\s\\S]*${paid.length} invoices`, "i").test(await card.innerText()), await card.innerText());
      await card.scrollIntoViewIfNeeded();
      await shot("today");
      await card.click();
      const paper = page.locator(".mo .dc-paper"), fig = page.locator(".mo-fig", { hasText: "have since been paid" });
      await paper.waitFor();
      check("the paid invoices and their dollars are the ones counted from the files", paid.length > 3 && (await fig.locator("summary").innerText()).endsWith(`: ${paid.length}, $${dollars.toLocaleString("en-US")}`), `${paid.length} $${dollars}; ${await fig.locator("summary").innerText()}`);
      await shot("june", { fullPage: true });
      await fig.locator("summary").click();
      check("the figure opens its rows", (await fig.locator("li").count()) === Math.min(paid.length, 101), String(await fig.locator("li").count()));
      check("by person is there, with no score", /Sam Invented/.test(await words()) && !/rank|score|best|saved/i.test(await words()), await words());
      await shot("june-rows", { fullPage: true });
      await fig.locator("summary").click();
      const came = page.locator(".mo-table .mo-fig").nth(4);
      await came.locator("summary").click();
      await came.scrollIntoViewIfNeeded();
      await shot("figure-open");
      await page.emulateMedia({ media: "print" });
      check("on paper the rows and the buttons stay off", !(await fig.locator("li").first().isVisible()) && !(await page.locator("[data-doc-print]").isVisible()) && !(await page.locator("[data-own-drop]").first().isVisible()), "still drawn");
      const pdf = await page.pdf({ format: "Letter", preferCSSPageSize: true }), pages = (pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length;
      check("it prints on one or two pages", pages >= 1 && pages <= 2, `${pages} pages`);
      await page.setViewportSize({ width: 816, height: 1056 }); await shot("paper", { fullPage: true }); await page.setViewportSize({ width: 1440, height: 900 });
      await page.emulateMedia({ media: null });

      page.once("dialog", (d) => d.accept());
      const drop = page.locator('[data-own-drop="Big and open"]');
      await drop.click();
      await page.locator("[data-yours-said]").filter({ hasText: "Taken out: Big and open." }).waitFor();
      check("the page says it is out", /Taken out since\./.test(await words()) && !(await drop.count()), await words());
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      const from = page.locator('a[href="#business?month=last"]');
      await from.waitFor();
      check("Built leads to it any time", await from.isVisible(), "no link");
      await from.click();
      await paper.waitFor();
      check("it opens on the month just over", /What June 2026 came to/.test(await words()), await words());
    },
  },
  {
    surface: "app", name: "sign-out", says: "signing out shows the sign-in screen, and going back does not get in",
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      await page.locator("details:has([data-sign-out]) summary").first().click();
      await page.locator("[data-sign-out]").first().click();
      await page.waitForSelector(APP, { state: "detached" });
      await page.goto(`${url}/app`, { waitUntil: "load" });
      await page.waitForTimeout(500);
      check("the business is not shown to someone signed out", (await page.locator(APP).count()) === 0, "the app opened");
      check("the sign-in screen asks who they are", (await page.locator('input[type="email"]').count()) > 0, (await page.locator("body").innerText()).slice(0, 160));
      await shot("signed-out");
    },
    allow: [/401/],
  },
  {
    surface: "admin", name: "team-and-practice", says: "a team is made from names, what is typed is never lost, and a practice call never reaches a real one",
    // a Tuesday morning, so there is somebody to call
    world: { now: () => new Date("2026-12-22T16:00:00Z") },
    async go({ page, world: w, check, shot, phone }) {
      await page.goto(`${w.url}/admin`, { waitUntil: "load" });
      await page.waitForSelector("[data-path]");
      check("an empty page says the one next thing", (await page.locator("[data-health]").innerText()) === "Next: add your first team.", await page.locator("[data-health]").innerText());
      await shot("today");
      await page.click("[data-path] .ow-action");
      await page.fill("#tm-lead", "Dana Cole");
      await page.fill("#tm-names", "Ana Ruiz\nBo Li");
      await page.click("[data-new-team] [type=submit]");
      await page.waitForSelector("[data-rep]");
      check("both people are on the team", (await page.locator("[data-rep]").count()) === 2, `${await page.locator("[data-rep]").count()}`);
      await page.fill("#tm-lead", "Sam Becker");
      await page.setInputFiles("[data-makers]", { name: "TX.csv", mimeType: "text/csv", buffer: Buffer.from(inventedList("TX", 700)) });
      await page.waitForFunction(() => /700 numbers added/.test(document.querySelector("[data-said]")?.textContent ?? ""));
      check("a name half typed is still there after a list went in", (await page.inputValue("#tm-lead")) === "Sam Becker", await page.inputValue("#tm-lead"));
      await page.waitForFunction(() => /600 numbers/.test(document.querySelector("[data-team]")?.textContent ?? ""));
      await shot("team");
      const sent = [];
      page.on("request", (r) => { if (r.method() === "POST") sent.push(r.postData()); });
      await page.goto(`${w.url}/admin#practice`);
      await page.click('[data-flow="problem"]');
      await page.check("[data-ok-to-text]");
      await page.click("[data-throw]");
      const box = await page.locator("[data-thrown]").boundingBox();
      check("what the owner says is on the screen", box.y >= 0 && box.y < (phone ? 844 : 900), `${box.y}`);
      await shot("practice");
      await page.click("[data-thrown] [data-objection]");
      await page.click('[data-outcome="meet_booked"]');
      await page.locator('[data-meet-form] [name="at"]').first().click();
      await page.waitForSelector("text=Next practice call");
      check("nothing of a practice call is sent", sent.length === 0, sent.join(" "));
      await page.click("text=End practice");
      await page.click('a[href="#caller"]');
      await page.waitForSelector("[data-call]");
      check("the first real call starts at the first step, with no consent ticked", (await page.locator('[data-flow-at="who"]').count()) === 1 && !(await page.isChecked("[data-ok-to-text]")), "practice carried over");
      await page.click('[data-outcome="no_answer"]');
      await page.waitForFunction(() => /DIALS\s*1/.test(document.querySelector(".cl-strip")?.textContent ?? ""));
      const [row] = await w.sql("select l.ok_to_text, a.objections from call_attempts a join call_leads l on l.id = a.lead_id");
      check("and saves no consent and no objection", row.ok_to_text === false && row.objections.length === 0, JSON.stringify(row));
    },
  },
  {
    surface: "admin", name: "five-step-call", says: "a call runs on the five steps, in the caller's own words, and the words are there on the next call",
    world: { now: () => new Date("2026-12-22T16:00:00Z") },
    async go({ page, world: w, check, shot, phone }) {
      const STEPS = ["who", "intro", "problem", "deal", "demo"], at = () => page.locator("[data-flow-at]").getAttribute("data-flow-at");
      const seen = async (sel) => { const b = await page.locator(sel).first().boundingBox(); return Boolean(b) && b.y >= 0 && b.y + b.height <= (phone ? 844 : 900); };
      // practice: all five, the caller's own words, and a demo booked from inside the last step
      await page.goto(`${w.url}/admin#practice`, { waitUntil: "load" });
      await page.waitForSelector("[data-flow-at]");
      check("the call opens on who they have", (await at()) === "who", await at());
      for (const k of STEPS) {
        await page.click(`.fl-bar [data-flow="${k}"]`);
        check(`${k} is one tap away and the bar stays in sight`, (await at()) === k && (await seen(`.fl-bar [data-flow="${k}"]`)), await at());
        check(`${k} is called a flow, not a line to read`, (await page.locator(".cl-script .cl-say").count()) === 0, "a line to read is on it");
      }
      await page.click('.fl-bar [data-flow="problem"]');
      await page.fill("[data-own-words]", "What's still on the whiteboard out there?");
      await shot("practice-problem");
      const first = await page.locator(".cl-first").innerText();
      await page.click('[data-outcome="meet_booked"]');
      check("booking happens inside the last step", (await at()) === "demo" && (await page.locator('[data-flow-at="demo"] [data-meet-form]').count()) === 1, await at());
      check("and the form is on the screen", await seen("[data-meet-form]"), "out of sight");
      await shot("practice-booking");
      await page.locator('[data-meet-form] [name="at"]').first().click();
      await page.click("[data-booked-next]");
      await page.waitForSelector("[data-flow-at]");
      check("the next call is another owner, from the first step", (await at()) === "who" && (await page.locator(".cl-first").innerText()) !== first, await at());
      await page.click('.fl-bar [data-flow="problem"]');
      check("their words are there on the next call", (await page.inputValue("[data-own-words]")) === "What's still on the whiteboard out there?", await page.inputValue("[data-own-words]"));

      // two reps on one phone, each on their own link
      await page.goto(`${w.url}/admin#teams`);
      await page.fill("#tm-lead", "Dana Cole");
      await page.fill("#tm-names", "Ana Ruiz\nBo Li");
      await page.click("[data-new-team] [type=submit]");
      await page.waitForSelector("[data-rep]");
      await page.setInputFiles("[data-makers]", { name: "TX.csv", mimeType: "text/csv", buffer: Buffer.from(inventedList("TX", 700)) });
      await page.waitForFunction(() => /600 numbers/.test(document.querySelector("[data-team]")?.textContent ?? ""));
      const links = await page.locator("[data-rep] a[href*='/team#']").evaluateAll((all) => all.map((a) => new URL(a.href).hash));
      const open = async (hash) => { await page.goto("about:blank"); await page.goto(`${w.url}/team${hash}`, { waitUntil: "load" }); await page.waitForSelector("[data-flow-at]"); };
      await open(links[0]);
      check("the number to call is on the first screen", await seen(".tm-call"), "below the fold");
      await shot("rep-first");
      const STEP_SHOTS = { who: "rep-1", intro: "rep-2", problem: "rep-3", deal: "rep-4", demo: "rep-5" };
      for (const k of STEPS) {
        await page.click(`.fl-bar [data-flow="${k}"]`);
        check(`the rep sees where they are on ${k}`, (await at()) === k && (await seen('.fl-bar [aria-current="step"]')) && (await seen("[data-flow-at] h3")), await at());
        await shot(STEP_SHOTS[k]);
      }
      await page.click('.fl-bar [data-flow="intro"]');
      await page.fill("[data-own-words]", "Hey, it's Ana with Hubricon.");
      await page.click('[data-side="pushback"]');
      await page.locator("[data-side-at] summary").first().click();
      await shot("rep-pushback");
      await page.click('[data-side=""]');
      check("what they push back with leaves the step where it was", (await at()) === "intro" && (await page.inputValue("[data-own-words]")) === "Hey, it's Ana with Hubricon.", await at());
      const called = await page.locator("[data-number]").getAttribute("data-number");
      await page.click('[data-mark="meet_booked"]');
      check("a demo is saved from the last step", (await at()) === "demo" && await page.locator('[data-meet-form] [name="at"]').evaluate((el) => el === document.activeElement), await at());
      check("with its form on the screen", await seen("[data-meet-form]"), "out of sight");
      const under = await page.evaluate(() => document.querySelector(".fl-bar").getBoundingClientRect().top - document.querySelector(".ow-top").getBoundingClientRect().bottom);
      check("the five steps stop under the top bar", under >= -1, `${under}px`);
      await shot("rep-booking");
      await page.fill('[data-meet-form] [name="at"]', "2026-12-24T14:00");
      await page.fill('[data-meet-form] [name="email"]', "rosa@bluffgear.example");
      await page.click('.fl-bar [data-flow="deal"]');
      await page.click('.fl-bar [data-flow="demo"]');
      check("a time half typed is kept while they look back a step", (await page.inputValue('[data-meet-form] [name="at"]')) === "2026-12-24T14:00", await page.inputValue('[data-meet-form] [name="at"]'));
      await page.click("[data-meet-form] [type=submit]");
      await page.waitForFunction((id) => document.querySelector("[data-number]")?.dataset.number !== id, called);
      check("the next number opens on the first step", (await at()) === "who", await at());
      const [meet] = await w.sql("select count(*)::int as n from meets");
      check("the demo is saved", meet.n === 1, JSON.stringify(meet));
      await page.click('.fl-bar [data-flow="intro"]');
      check("the rep's words are there on the next call", (await page.inputValue("[data-own-words]")) === "Hey, it's Ana with Hubricon.", await page.inputValue("[data-own-words]"));
      await shot("rep-next-call");
      await open(links[1]);
      await page.click('.fl-bar [data-flow="intro"]');
      check("another rep on the same phone never sees them", (await page.inputValue("[data-own-words]")) === "", await page.inputValue("[data-own-words]"));
      await open(links[0]);
      await page.click('.fl-bar [data-flow="intro"]');
      check("and they are still there when the page is opened again", (await page.inputValue("[data-own-words]")) === "Hey, it's Ana with Hubricon.", await page.inputValue("[data-own-words]"));
    },
  },
  {
    surface: "admin", name: "closer-runs-demo", says: "a closer opens only the demos given to them, with no sign-in, and what the owner says reaches Hagen",
    // only a browser holding Hagen's cookie is Hagen's, so the closer's below is signed out
    world: { now: () => new Date("2026-12-22T16:00:00Z"), access: async (r) => (/hagen=1/.test(r.headers.get("cookie") ?? "") ? "ok" : "signin") },
    async go({ page, world: w, check, shot }) {
      const BLUFF = "00000000-0000-4000-a000-000000000001", CEDAR = "00000000-0000-4000-a000-000000000002";
      await w.sql("insert into meets (id, business, first_name, city, phone, tz, starts_at, meet_link, figures) values ($1, 'Bluff Gear', 'Rosa', 'Waco', '2542000000', 'America/Chicago', '2026-12-23T20:00:00Z', 'https://meet.google.com/abc-defg-hij', $3), ($2, 'Cedar Plating', 'Ben', 'Canton', '3302000000', 'America/New_York', '2026-12-23T21:00:00Z', null, null)",
        [BLUFF, CEDAR, JSON.stringify({ accounts: 86, asOf: "2026-12-20", map: { customer: 86, item: 412, order: 1893, order_line: 5240, price: 967, payment: 1711, first: "2025-12-20", last: "2026-12-20" } })]);
      await page.context().addCookies([{ name: "hagen", value: "1", url: w.url }]);
      await page.goto(`${w.url}/admin#demos`, { waitUntil: "load" });
      await page.fill("#cp-names", "Kim Vale");
      await page.click("[data-closers-form] [type=submit]");
      await page.waitForSelector("[data-closer]");
      // two picks close together on a slow line, with another name half typed: both are kept, and so is the name
      await page.route("**/api/admin", async (r) => { if (r.request().method() === "POST") await new Promise((ok) => setTimeout(ok, 500)); await r.continue(); });
      await page.fill("#cp-names", "Christopher Montgomery");
      await page.selectOption(`[data-give="${CEDAR}"]`, { label: "Kim Vale" });
      await page.selectOption(`[data-give="${BLUFF}"]`, { label: "Kim Vale" });
      await page.waitForFunction(() => /2 coming up/.test(document.querySelector("[data-closer]")?.textContent ?? ""));
      check("a name half typed is still there after a pick", (await page.inputValue("#cp-names")) === "Christopher Montgomery", await page.inputValue("#cp-names"));
      await page.click("[data-closers-form] [type=submit]");
      await page.waitForFunction(() => document.querySelectorAll("[data-closer]").length === 2);
      check("the box is empty once the name is added", (await page.inputValue("#cp-names")) === "", await page.inputValue("#cp-names"));
      await page.dblclick("[data-closer-off] >> nth=0");
      await page.selectOption(`[data-give="${CEDAR}"]`, { label: "Christopher Montgomery" });
      await page.waitForFunction(() => /1 coming up/.test(document.querySelector("[data-closer]")?.textContent ?? ""));
      check("it says whose it is now", /Cedar Plating's demo is Christopher Montgomery's now/.test(await page.locator("[data-closers-said]").innerText()), await page.locator("[data-closers-said]").innerText());
      check("a double click takes nobody off", (await page.locator("[data-closer]").count()) === 2, "taken off");
      const [card, pick] = [await page.locator("[data-coming]").boundingBox(), await page.locator(`[data-give="${CEDAR}"]`).boundingBox()];
      check("a long name's picker fits its card", pick.x + pick.width <= card.x + card.width, `${pick.x + pick.width} past ${card.x + card.width}`);
      check("their link can be copied, on a phone too", await page.locator("[data-copy-closer]").first().isVisible(), "no button");
      await shot("given");
      const [kim] = await w.sql("select id, link_no from closers where name = 'Kim Vale'");

      const theirs = await page.context().browser().newContext({ viewport: page.viewportSize(), timezoneId: "America/New_York", serviceWorkers: "block" });
      try {
        await theirs.route((u) => u.origin !== w.url && /^https?:$/.test(u.protocol), (r) => r.abort());
        const mine = await theirs.newPage(), wrong = [];
        theirs.on("page", (p) => p.on("pageerror", (e) => wrong.push(e.message)));
        const see = async (name, p) => {
          const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          check(`${name} is no wider than the screen`, over <= 1, `${over}px too wide`);
          await p.screenshot({ path: await shot.path(name) });
        };
        await mine.goto(w.links.closer(kim), { waitUntil: "load" });
        await mine.waitForSelector("[data-demo-of]");
        const text = await mine.locator("main").innerText();
        check("only the demo given to them is there", /Bluff Gear/.test(text) && !/Cedar/.test(text), text.slice(0, 200));
        check("the time is the owner's, and theirs beside it", /2:00\sPM CST/.test(text) && /3:00\sPM where you are/.test(text), text.slice(0, 300));
        check("no price is on it", !/\$/.test(text), text);
        await see("closers-page", mine);
        await mine.fill("#cp-room", "https://evil.example/room");
        await mine.click("[data-room-form] [type=submit]");
        await mine.waitForFunction(() => /isn't a Google Meet link/.test(document.querySelector("[data-room-said]")?.textContent ?? ""));
        await mine.fill("#cp-room", "https://meet.google.com/kim-room-one");
        await mine.click("[data-room-form] [type=submit]");
        await mine.waitForSelector('a[href="https://meet.google.com/kim-room-one"]');
        const seen = await mine.locator("[data-room-said]").boundingBox();
        check("what was saved is said where they are looking", seen.y >= 0 && seen.y + seen.height <= mine.viewportSize().height, JSON.stringify(seen));
        const press = await page.request.get(`${w.url}/join/${BLUFF}`, { maxRedirects: 0 });
        check("the owner's link leads to their closer's own room", press.headers().location === "https://meet.google.com/kim-room-one", press.headers().location);
        await see("closers-room", mine);
        const [presenter] = await Promise.all([theirs.waitForEvent("page"), mine.click("[data-open-presenter]")]);
        await presenter.waitForSelector("[data-answer]", { state: "attached" }).catch(() => {});
        const stage = await theirs.newPage();
        await stage.goto(`${w.url}/demo?meet=${BLUFF}`, { waitUntil: "load" });
        await stage.waitForFunction(() => /Bluff Gear/.test(document.body.innerText));
        check("the demo opens with their name on it", true);
        check("the presenter has no word about signing in", !(await presenter.locator(".dm-meet-say").count()), "it asked");
        // on to the questions, one answer typed, and saved
        for (let i = 0; i < 12 && !(await presenter.locator("[data-answer]:visible").count()); i++) await presenter.keyboard.press("ArrowRight");
        await presenter.locator("[data-answer]:visible").first().fill("QuickBooks and a whiteboard");
        for (let i = 0; i < 20 && !(await presenter.locator("[data-save-answers]:visible").count()); i++) { await presenter.locator("body").press("ArrowRight"); await presenter.evaluate(() => document.activeElement?.blur()); await presenter.keyboard.press("ArrowRight"); }
        await presenter.locator("[data-save-answers]:visible").dblclick();
        await presenter.waitForFunction(() => /One answer saved/.test(document.querySelector("[data-saved]")?.textContent ?? ""));
        await see("presenter", presenter);
        const kept = await w.sql("select payload from funnel_events where kind = 'demo_done'");
        check("a double click saves once, under the closer's name", kept.length === 1 && kept[0].payload.by === "Kim Vale", JSON.stringify(kept));
        await stage.goto(`${w.url}/demo?meet=${CEDAR}#presenter`, { waitUntil: "load" });
        await stage.waitForSelector(".dm-meet-say");
        check("someone else's demo shows nothing of theirs", !/Cedar|Ben|Canton/.test(await stage.locator("body").innerText()), (await stage.locator("body").innerText()).slice(0, 200));
        check("nothing broke on the closer's side", !wrong.length, wrong.join("; "));
      } finally { await theirs.close(); }

      await page.goto(`${w.url}/admin#today`, { waitUntil: "load" });
      await page.goto(`${w.url}/admin#demos`, { waitUntil: "load" });
      await page.waitForFunction(() => /Answers saved/.test(document.querySelector("[data-coming]")?.textContent ?? ""));
      const heard = await page.locator(".ow-main").innerText();
      check("what the owner said is under Demos", /QuickBooks and a whiteboard/.test(heard), heard.slice(-300));
      await shot("heard");
    },
  },
  ...BUILD,
  ...TODAY,
  ...TOGETHER,
  ...MADE,
];
