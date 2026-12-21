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
