/**
 * What a person does on each surface, and what proves it worked. One entry a journey, run by scripts/verify/verify.mjs
 * at each width in WIDTHS (or `widths`). `go` is handed { page, url, world, shot, check, phone, context }:
 *   check(what, ok, saw)  one claim, in plain words, with what was seen when it is false
 *   shot(name)            a picture kept as evidence
 * Beside its own checks every journey fails on an uncaught error, an error in the console, a request to this machine
 * that failed, a broken picture, or a page wider than the screen.
 * Add a journey with the feature it proves. Never loosen a check to get one through: a failing check is a finding.
 */
import { PAGES } from "../build-pages.mjs";
import { BEATS } from "../../lib/demo.js";
import { fileFor, redirectFor } from "./world.mjs";

export const WIDTHS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
/** The signed-in app. The sign-in screen wears the same class, and has no room. */
const APP = ".ow-app[data-room]";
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

const fillApplication = async (page, { revenue }) => {
  for (const [name, value] of Object.entries({ first: "Rosa", email: "rosa@example.com", business: "Trinity Metal Works" })) await page.fill(`[name=${name}]`, value);
  for (const [name, value] of Object.entries({ industry: "manufacturing", revenue, team: "11_50", start: "month" })) await page.selectOption(`[name=${name}]`, value);
  await page.fill("[name=pain]", "Every Monday I go through invoices by hand to see who stopped ordering.");
};
const DEMO_FOR = "/demo?for=Trinity%20Metal%20Works&first=Rosa&city=Plano";
const demoReady = (page) => page.waitForSelector(".wk-bar");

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
    surface: "book", name: "too-small", says: "a business under the minimum is told so and offered no time",
    async go({ page, url, world, check, shot }) {
      await page.goto(`${url}/book`, { waitUntil: "load" });
      await fillApplication(page, { revenue: "under_250k" });
      await page.click("#bk-next");
      await page.waitForURL(/not-a-fit/);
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
    surface: "app", name: "gap", says: "an owner says a gap in their own words, a list is ready, they keep it, and it is still there after a reload",
    async go({ page, url, check, shot }) {
      const words = "Norden put fasteners up again and I only saw it when the bill came. Which suppliers went up on me, and on what?";
      await page.goto(`${url}/#built`, { waitUntil: "load" });
      await page.waitForSelector("[data-gap-words]");
      await page.fill("[data-gap-words]", words);
      await page.click("[data-gap-form] button[type=submit]");
      const keep = page.locator('[data-own-keep^="g:"]');
      await keep.waitFor();
      check("their own words are on the page", (await page.locator(APP).innerText()).includes("Norden put fasteners up again"), "not shown");
      await shot("ready");
      await keep.click();
      await page.waitForSelector('[data-own-drop="Suppliers that went up"]');
      await page.reload({ waitUntil: "load" });
      await page.waitForSelector("[data-gap-words]");
      check("the list is still built after a reload", (await page.locator('[data-own-drop="Suppliers that went up"]').count()) === 1, "gone");
      await shot("built");
    },
  },
  {
    surface: "app", name: "drop-folder-off", says: "while live connections are off, Settings says nothing of a drop folder", widths: ["desktop"],
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#wiring`, { waitUntil: "load" });
      // the rows that wait on the server are in
      await page.locator("[data-passkeys] [data-passkey-add]").waitFor();
      await page.waitForTimeout(500);
      check("no drop folder is offered", !(await page.locator("[data-live-row]").isVisible()) && !/drop folder/i.test(await page.locator(APP).innerText()), await page.locator(APP).innerText());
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
      await page.reload({ waitUntil: "load" });
      await page.locator("[data-live-off]").waitFor();
      check("it is still on after a reload", /acme-exports\/daily\s*On/.test(await row.innerText()), await row.innerText());
      await page.click("[data-live-off]");
      await page.waitForTimeout(700);
      await page.click("[data-live-off]");
      await said.filter({ hasText: "What it brought stays here" }).waitFor();
      check("nothing is on", (await page.locator("[data-live-off]").count()) === 0, await row.innerText());
      await page.evaluate(() => { location.hash = "business?q=Folder%20Test"; });
      await page.locator(APP).getByText("Folder Test Fabrication").first().waitFor();
      await shot("kept");
    },
    allow: [/422/],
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
      await page.fill(".ob-search input", "when does a customer go on hold");
      await page.press(".ob-search input", "Enter");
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
];
