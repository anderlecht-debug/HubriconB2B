/**
 * Hubris, Poneglyph, Argo and Hermes seen working as one (docs/build/TOGETHER.md): journeys of the signed-in app, in the shape
 * journeys.mjs says. One of them drives the real connector over its own protocol, with the key made in the app.
 */
import { assistant } from "../trial/connector.mjs";
import { PLANTED } from "../trial/next_files.mjs";

const APP = ".ow-app[data-room]", FILE = "MADE-UP-invoices-this-week.csv";
const nextFile = async (url, kind) => (await fetch(`${url}/files/next-${kind}.csv`)).text();
/** Sends a file the way an owner does, and keeps the order the stages were drawn in. */
async function sendWatched(page, name, text, then = '[data-passing] a[href*="moved="]') {
  await page.evaluate(() => { window.__stages = []; new MutationObserver(() => { const at = document.querySelector("[data-passing]")?.className.match(/at-(\w+)/)?.[1]; if (at && window.__stages.at(-1) !== at) window.__stages.push(at); }).observe(document.body, { subtree: true, childList: true }); });
  await page.locator("input[data-upload]").first().setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
  await page.locator(then).first().waitFor();
  return page.evaluate(() => window.__stages);
}
const late = (days) => ({ table: "orders", where: [{ field: "open", op: "=", value: true }, { field: "days_past_due", op: ">", value: days }] });

/** Opens one of Today's folders under "This week" (lib/owner_page.js todayFolders): yes, orders, work, ready, pages, since or month. */
export const toFolder = (page, key) => page.locator(`[data-td-folder="card:${key}"]`).click();

export const TOGETHER = [
  {
    surface: "app", name: "file-through", world: { lists: true }, says: "an owner sends this week's invoices and watches the file go through, then opens the same picture again and follows one new thing on it back to its line",
    async go({ page, url, check, shot }) {
      const text = await nextFile(url, "invoices");
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      const stages = await sendWatched(page, FILE, text), card = page.locator("[data-passing]");
      check("each stage was drawn in the order the work was done", ["read", "beside", "joined", "map", "lists", "today"].every((s, i, all) => stages.indexOf(s) > (i ? stages.indexOf(all[i - 1]) : -1)), stages.join(" "));
      const words = await card.innerText();
      check("it says what was read, what was left out of the count and what is new", /lines read of/.test(words) && /\d+ new/.test(words) && /you had already, counted once/.test(words), words);
      check("each system is named with its job", ["Hubris\\s+reads", "Poneglyph\\s+maps", "Argo\\s+checks"].every((w) => new RegExp(w).test(words)), words);
      await shot("sent");
      // Today's middle column is narrow beside the two others: no box, heading or figure in the drawing is cut or runs over the next
      for (const width of [1280, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(500); // the page is drawn again at a new width, and the picture stays on it
        const cut = await card.evaluate((x) => [...x.querySelectorAll(".bw-t > *, .bw-n, .bw h3, .bw .mv-by")].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 3).map((e) => e.textContent.trim()));
        check(`the drawing on Today is read whole at ${width}`, !cut.length, cut.join(", "));
      }
      await card.locator('a[href*="moved="]').first().click();
      await page.locator(".ob-moved").waitFor();
      const stands = page.locator(".ob-moved"), stage = (name) => stands.locator("details.mv-s", { has: page.locator(".mv-k", { hasText: name }) });
      check("the picture stands on its own address, with the file's name", /moved=/.test(page.url()) && (await stands.innerText()).includes(FILE), page.url());
      await shot("stands", { fullPage: true });
      await stage("Read").locator("summary").click();
      check("the first stage opens to what was left out and why", /no date/.test(await stage("Read").innerText()), await stage("Read").innerText());
      await stage("Laid on your map").locator("summary").click();
      const made = stage("Laid on your map").getByRole("link", { name: PLANTED.customer });
      check("the customer they never had is named on the map stage", (await made.count()) > 0, await stage("Laid on your map").innerText());
      await shot("opened", { fullPage: true });
      await page.reload({ waitUntil: "load" });
      await stands.waitFor();
      check("it is there after a reload", (await stands.innerText()).includes(FILE), "gone");
    },
  },
  {
    surface: "app", name: "file-cut", says: "the connection drops after an owner's file was saved: the page asks before it says anything, and stands on what arrived; a file that never left is said to be missing",
    async go({ page, url, check, shot }) {
      const text = await nextFile(url, "invoices"), said = page.locator("[data-said]"), send = (name) => page.locator("input[data-upload]").first().setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
      let arrives = true;
      await page.route("**/api/owner", async (route) => { if (!/"file":/.test(route.request().postData() ?? "")) return route.continue(); if (arrives) await route.fetch(); return route.abort(); });
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      await page.evaluate(() => { window.__said = []; new MutationObserver(() => { const t = document.querySelector("[data-said]")?.textContent; if (t && window.__said.at(-1) !== t) window.__said.push(t); }).observe(document.body, { subtree: true, childList: true, characterData: true }); });
      await send(FILE);
      await page.locator('[data-passing] a[href*="moved="]').first().waitFor();
      const heard = await page.evaluate(() => window.__said);
      check("it says it is checking, then what was read, and never that it failed", heard.some((t) => /Checking whether your file arrived/.test(t)) && /^I read \d+ lines/.test(heard.at(-1)) && !heard.some((t) => /didn't go through|Send it again/.test(t)), heard.join(" | "));
      check("the picture stands with the file's name", (await page.locator("[data-passing]").innerText()).includes(FILE), "no picture");
      await shot("arrived");
      arrives = false;
      await send("MADE-UP-never-left.csv");
      await said.getByText("can't find that file here").waitFor({ timeout: 60000 });
      check("one that never left is said to be missing, with no picture of it", (await page.locator("[data-passing]").count()) === 0, "a picture");
      await shot("missing");
    },
  },
  {
    surface: "app", name: "follow-back", says: "an owner follows one row of a list they keep back to the lines of their own file, and from there forward to what that file changed",
    world: { lists: true },
    async go({ page, url, check, shot }) {
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      await sendWatched(page, FILE, await nextFile(url, "invoices"));
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.locator('[data-td-folder="list:Customers this quarter"]').click();
      await page.locator("[data-td-of] [data-td-row]").first().click();
      const way = page.locator("a:visible", { hasText: "Follow it back to your files" }).first();
      await page.locator("[data-td-row]").first().waitFor();
      await way.waitFor();
      await way.click();
      await page.locator("[data-wiring]").waitFor();
      const words = await page.locator(APP).innerText();
      check("it is drawn from their files to the list it is on, with no finding of Hubris's own between", /Your files/.test(words) && /Your lists\s+On (?:one|\d+) of them/.test(words) && !/Needs you|What Hubris watches for/.test(words), words.slice(0, 400));
      const lines = await page.locator(".mv-lines tbody tr").allInnerTexts();
      check("and stands on numbered lines of a file they sent", lines.length > 0 && lines.some((l) => /\.csv/.test(l) && /\d/.test(l)), lines.slice(0, 2).join(" | "));
      await shot("back", { fullPage: true });
      // a customer who came in on this week's file: back to its line there, and on to all that file changed
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await toFolder(page, "since");
      await page.locator("a:visible", { hasText: PLANTED.customer }).first().click();
      await page.locator('a[href*="trail=1"]').first().click();
      await page.locator(".mv-lines tbody tr").first().waitFor();
      check("the new customer stands on a line of this week's file", (await page.locator(".mv-lines tbody").innerText()).includes(FILE), await page.locator(".mv-lines").innerText());
      await page.locator('a[href*="moved="]').first().click();
      await page.locator(".ob-moved").waitFor();
      check("and that file is one press on, with what it changed", (await page.locator(".ob-moved").innerText()).includes(FILE), page.url());
      await shot("forward");
    },
  },
  {
    surface: "app", name: "first-file-watched", says: "a new client sends their first file and sees it read and joined, and then the map of their own business",
    world: { fresh: true },
    async go({ page, url, check, shot }) {
      await page.goto(url, { waitUntil: "load" });
      await page.locator("input[data-upload]").first().waitFor({ state: "attached" });
      const stages = await sendWatched(page, "MADE-UP-first.csv", await (await fetch(`${url}/files/invoices.csv`)).text(), "[data-gap-form]");
      check("it was seen read and joined, and then the map itself is on the screen", stages.length > 1 && (await page.locator("[data-passing]").count()) === 0 && /invoice lines read/.test(await page.locator(APP).innerText()), stages.join(" "));
      await shot("first", { fullPage: true });
      await page.reload({ waitUntil: "load" });
      await page.getByRole("link", { name: "What came in" }).click();
      await page.locator(".ob-moved .mv-s").first().waitFor();
      check("and it opens again before setup is over", (await page.locator(".ob-moved").innerText()).includes("MADE-UP-first.csv"), page.url());
      await shot("again", { fullPage: true });
    },
  },
  {
    surface: "app", name: "ai-builds", world: { lists: true }, says: "the owner's own AI, over the real connector, builds a list while they watch: it arrives as a draft, they turn it on, change it, put it back and say no, and their AI is told each time",
    allow: [/^40[19] \/api\/owner$/],
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, lists = async () => ((await store.inputs(id)).own ?? []).map((o) => o.name), NAME = "Owed over a month";
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.waitForSelector(APP);
      check("an owner with no AI connected is shown no strip about one", (await page.locator("[data-ai-here]").count()) === 0, "shown");
      const link = await page.evaluate(async () => (await (await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mcp: { do: "key" } }) })).json()).mcp.link);
      const ai = assistant(link), told = async () => (await ai.use("describe")).says, had = await lists();
      await ai.start();
      await page.reload({ waitUntil: "load" });
      await page.waitForSelector(APP);
      const keep = (name, asked, days) => ai.use("keep_list", { name, asked, query: late(days) });
      const panel = page.locator("[data-mcp-dialog]"), arrive = async (name) => { if (await panel.evaluate((d) => d.open)) await panel.locator("[data-mcp-close]").click(); await page.locator("[data-llm][data-waits]").waitFor(); await page.locator("[data-llm]").click(); const at = page.locator("[data-ai-here] li", { hasText: name }).locator("a"); await at.waitFor(); return at; };
      const draft = page.locator("[data-build]"), built = async (name, state) => { await page.waitForFunction(([n, s]) => { const b = document.querySelector("[data-build]"); return b?.dataset.build === n && b.dataset.buildState === s; }, [name, state]); };

      check("it tries the list on their files first", (await ai.use("try_list", { name: NAME, asked: "who owes us for over a month", query: late(30) })).ok, "refused");
      check("and proposes it", /Waiting for the owner's yes/.test((await keep(NAME, "who owes us for over a month", 30)).says), "not proposed");
      const look = await arrive(NAME);
      check("nothing is on because their AI asked", (await lists()).join() === had.join(), (await lists()).join());
      await shot("arrives");
      await look.click();
      await built(NAME, "draft");
      const words = await page.locator(APP).innerText(), rows = await page.locator("[data-bs-table] tbody tr:visible").count(), drawn = async () => page.locator('[data-bs-tab="map"]').click();
      check("the draft says who asked and in whose words, what it reads, what it shows today and what Argo checked", [/who owes us for over a month/, /Your AI says you asked/, /Waiting for your yes/, /Your invoices/, /Argo\s+checks every change/, /Worked out on your own files: \d+ on it today/].every((r) => r.test(words)) && rows > 0, `${rows} rows. ${words.slice(0, 1500)}`);
      check("beside the yes it says that turning it on sends nothing", (await page.locator(".hb-safe").innerText()) === "Turning it on sends nothing.", "not said");
      await drawn();
      check("and how it is built is drawn from their files", /Your files/i.test(await page.locator("#bs-p-map").innerText()), await page.locator("#bs-p-map").innerText());
      await page.locator('[data-bs-tab="app"]').click();
      await shot("draft", { fullPage: true });
      await page.locator('[data-proposal-yes="1"]').click();
      await built(NAME, "on");
      check("the owner's yes turns it on", (await lists()).join() === [...had, NAME].join(), (await lists()).join());
      check("their AI is told", /“Owed over a month” \(keep_list.*turned it on/.test(await told()), (await told()).slice(0, 600));

      await keep(NAME, "make it two weeks", 14);
      await (await arrive(NAME)).click();
      await built(NAME, "draft");
      check("a new version is set beside the one they have", /The one you have[\s\S]*over 30[\s\S]*This one[\s\S]*over 14/.test(await page.locator("[data-argo-checks]").innerText()), await page.locator("[data-argo-checks]").innerText());
      const checked = await page.locator("[data-argo-checks]").innerText(), first = +(/files: (\d+) on it/.exec(words)?.[1]), now = +(/files: (\d+) on it/.exec(checked)?.[1]), more = +(/have: (\d+) more/.exec(checked)?.[1]);
      check("how many more it holds is what the two lists really differ by", first > 0 && now === first + more, `${first} before, ${now} now, ${more} more`);
      await shot("beside", { fullPage: true });
      await page.locator('[data-proposal-yes="1"]').click();
      await built(NAME, "on");
      await page.locator("[data-llm].is-busy").waitFor();
      await page.waitForTimeout(200);
      const foot = await page.locator("[data-bs-form] button[type=submit]").boundingBox(), past = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      check("while their AI is at work, the box to say a change is still in sight and the page doesn't scroll", Boolean(foot) && foot.y + foot.height <= page.viewportSize().height && past <= 0, `${JSON.stringify(foot)}, ${past}px over`);
      await drawn();
      const under = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
      check("How it's built, with a long table in it, doesn't make the page scroll on into nothing", under <= 0, `${under}px over`);
      const argo = page.locator("[data-argo]");
      check("Argo's card says who did what and keeps the one before", /Your AI, with your yes/.test(await argo.innerText()) && /The version before/.test(await argo.innerText()), await argo.innerText());
      await shot("versions", { fullPage: true });
      await argo.locator("[data-own-back]").click();
      await page.locator("[data-yours-said]", { hasText: "Put back" }).waitFor();
      await drawn();
      await argo.getByText("Put back to the version before").first().waitFor();
      check("one press puts the earlier one back", (await store.inputs(id)).own.find((o) => o.name === NAME).query.where[1].value === 30, JSON.stringify((await store.inputs(id)).own.at(-1)).slice(0, 300));
      await shot("put-back", { fullPage: true });

      await keep("Owed ten days", "who is ten days late", 10);
      await (await arrive("Owed ten days")).click();
      await built("Owed ten days", "draft");
      await page.locator('[data-proposal-yes="0"]').click();
      await page.waitForFunction(() => location.hash === "#built");
      check("a no leaves it off, and their AI is told", !(await lists()).includes("Owed ten days") && /“Owed ten days” \(keep_list.*said no/.test(await told()), (await lists()).join());

      await keep("Late payers", "who is late", 20);
      await (await arrive("Late payers")).click();
      await built("Late payers", "draft");
      // changed on the screen it arrived on, before the yes
      const line = page.locator("[data-bs-knobs] input[type=range]").first(), days = await line.evaluate((e) => { const stops = e.dataset.stops?.split(",").map(Number); if (!stops) return 35; const at = stops.findIndex((v) => v > 20); return { at, v: stops[at] }; });
      await line.fill(String(days.at ?? days));
      const over = days.v ?? days;
      await page.waitForFunction((d) => !document.querySelector("[data-bs][aria-busy=true]") && document.querySelector("[data-bs-line]").textContent.includes("with your change") && document.querySelector("[data-bs-knobs] output").textContent.includes(d), String(over));
      await shot("changed");
      await page.getByRole("button", { name: "Turn it on", exact: true }).click();
      await built("Late payers", "on");
      check("one changed first is on as they made it, and their AI is told so", (await store.inputs(id)).own.find((o) => o.name === "Late payers")?.query.where[1].value === over && /“Late payers” \(keep_list.*changed it first/.test(await told()), await told());

      check("a list it made up from nothing is refused with what to fix", !(await ai.use("keep_list", { name: "Nonsense", asked: "x", query: { table: "secrets" } })).ok, "taken");
      await page.evaluate(() => fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mcp: { do: "off" } }) }));
      check("its key turned off, it is cut off at once", await ai.use("describe").then(() => false, () => true), "still in");
    },
  },
];
