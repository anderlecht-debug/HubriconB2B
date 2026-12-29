/**
 * Today as an owner tried it on 2026-12-23 (docs/build/HANDS.md): a slow line, an answer lost on the way back, a price typed
 * wrong, two answers taken back, a list whose name follows its rule, and everything to press in sight at the two sizes most desks have.
 * Journeys of the signed-in app, in the shape journeys.mjs says.
 */
import { chargesCompany } from "../../lib/charges_company.mjs";
import { hadSoftware } from "./world.mjs";

const APP = ".ow-app[data-room]";
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const API = "**/api/owner*";
const said = (page) => page.locator("[data-td-said]").first().innerText();
/** The words under the press once nothing is on its way any more. */
async function settled(page) {
  await page.waitForFunction(() => { const t = document.querySelector("[data-td-said]")?.textContent ?? ""; return t && !/Keeping|Kept next|Checking/.test(t); }, null, { timeout: 30000 });
  return said(page);
}
const right = (page, name) => page.locator("[data-tp-right] button", { hasText: name }).first();
/** What can be done by hand on a gap is closed under its Build it: opened with a press, as a person would. */
export async function byHand(page) { const shut = page.locator("[data-tp-right] [data-td-hand]:not([open]) > summary"); if (await shut.count()) await shut.click(); }
async function openRow(page, id, { hand = true } = {}) { await page.locator(`[data-td-of="${id}"] [data-td-row]`).click(); await page.locator(`[data-td-pane="${id}"]`).waitFor(); if (hand) await byHand(page); }
const idsOf = (page, kind) => page.locator(`[data-td-of^="${kind}."]`).evaluateAll((all) => all.map((t) => t.dataset.tdOf));

/** Words drawn under a button, and words past the edge: what is hidden, clipped away or in a closed part is left out. */
const UNDER = () => {
  const out = [], seen = (e) => { for (let p = e; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (c.display === "none" || c.visibility === "hidden" || c.opacity === "0") return false; } return true; };
  const shut = (e) => e.closest(".sr-only, option, style, script, details:not([open]) > :not(summary)"), stuck = (e) => { for (let p = e; p; p = p.parentElement) if (["sticky", "fixed"].includes(getComputedStyle(p).position)) return true; return false; };
  const clip = (e, b) => { let r = { l: b.left, t: b.top, r: b.right, b: b.bottom }; for (let p = e; p; p = p.parentElement) { const c = getComputedStyle(p); if (/auto|scroll|hidden|clip/.test(c.overflowX + c.overflowY)) { const q = p.getBoundingClientRect(); r = { l: Math.max(r.l, q.left), t: Math.max(r.t, q.top), r: Math.min(r.r, q.right), b: Math.min(r.b, q.bottom) }; } } return r; };
  const buttons = [...document.querySelectorAll("button, a.ws-btn, select, input:not([type=hidden])")].filter((b) => b.offsetParent && seen(b) && !shut(b)).map((b) => [b, clip(b, b.getBoundingClientRect())]).filter(([, r]) => r.r - r.l > 4 && r.b - r.t > 4);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const at = n.parentElement;
    if (!n.data.trim() || !at.offsetParent || !seen(at) || shut(at)) continue;
    const range = document.createRange(); range.selectNodeContents(n);
    for (const q of range.getClientRects()) {
      const r = clip(at, q);
      if (r.r - r.l < 3 || r.b - r.t < 3) continue;
      if (r.r > innerWidth + 1) out.push(`past the edge: ${n.data.trim().slice(0, 40)}`);
      for (const [b, c] of buttons) if (!b.contains(n) && Math.min(r.r, c.r) - Math.max(r.l, c.l) > 2 && Math.min(r.b, c.b) - Math.max(r.t, c.t) > 3 && stuck(b) === stuck(at)) out.push(`${n.data.trim().slice(0, 40)} under ${(b.innerText || b.name || b.className).slice(0, 30)}`);
    }
  }
  return [...new Set(out)];
};
/** Is each thing to press on the open row on the screen, with nothing over it? */
const IN_SIGHT = () => {
  const p = document.querySelector("[data-tp-right]"), out = (e) => { const b = e.getBoundingClientRect(), t = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !(b.top >= 0 && b.bottom <= innerHeight && (e === t || e.contains(t))); };
  return [...p.querySelectorAll("[data-td-main], [data-td-mail], [data-td-foot] :is(button, summary)")].filter((b) => b.checkVisibility() && out(b)).map((b) => b.innerText.trim() || b.className);
};

export const TODAY = [
  {
    surface: "app", name: "today-slow", world: { lists: true }, says: "on a slow line two rows answered one after the other are both kept, a button pressed twice counts once, and going back is as it was left; an answer lost on the way is asked about, never guessed",
    allow: [/ERR_FAILED/, /Failed to load resource/],
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, handled = async () => ((await store.inputs(id)).setup.handled ?? []);
      const post = (r) => r.request().method() === "POST" && r.request().postDataJSON?.()?.press;
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.waitForSelector("[data-td-of]");
      await page.locator("[data-td-all]").click();   // every one, so there are enough of a kind
      const quiet = await idsOf(page, "quiet");
      check("there are rows enough to try it on", quiet.length >= 4, String(quiet.length));
      // the first answer is held on the way until the note has been read, however slow this machine is; those after it for 1.5 s
      let arrive, held = new Promise((r) => { arrive = r; });
      await page.route(API, async (r) => { if (post(r)) await (held ?? wait(1500)); await r.continue(); });
      await openRow(page, quiet[0]);
      await right(page, "Slow right now").click();
      check("its own buttons say they are taken while it is kept", await right(page, "Buying elsewhere").isDisabled(), "still live");
      await openRow(page, quiet[1]);
      check("the next row's can be pressed meanwhile", await right(page, "Slow right now").isEnabled(), "off");
      await right(page, "Slow right now").click();
      check("and it says that one waits its turn", /Kept next/.test(await said(page)), await said(page));
      await shot("two-on-their-way");
      held = null; arrive();
      await page.waitForFunction(() => /comes back/.test(document.querySelector("[data-td-said]")?.textContent ?? ""));
      for (let i = 0; i < 40 && (await handled()).length < 2; i++) await wait(150);
      check("both are kept", (await handled()).length === 2, JSON.stringify((await handled()).map((h) => h.name)));
      await settled(page);
      // two quick presses, then Back to the page before and forward again
      await openRow(page, quiet[2]);
      await right(page, "Buying elsewhere").dblclick();
      await settled(page);
      check("two quick presses on a slow line are one answer", (await handled()).length === 3 && (await handled()).every((h) => !h.prev), JSON.stringify((await handled()).map((h) => [h.name, Boolean(h.prev)])));
      await page.unroute(API);
      await page.evaluate(() => { location.hash = "business"; });
      await page.waitForSelector("[data-room-body=business]");
      await page.goBack();
      await page.waitForSelector("[data-td-of]");
      check("Back is Today as it was left, with the three put away", Number((await page.locator('[data-td-folder="handled"]').innerText()).match(/\d+\s*$/)?.[0]) === 3 && !(await idsOf(page, "quiet")).some((x) => quiet.slice(0, 3).includes(x)), await page.locator("[data-tp-left]").innerText());
      // kept, and the answer never came back
      if (await page.locator("[data-td-all]").count()) await page.locator("[data-td-all]").click();
      await openRow(page, quiet[3]);
      await page.route(API, async (r) => { if (post(r)) { await r.fetch(); await r.abort(); } else await r.continue(); });
      await right(page, "Slow right now").click();
      check("it asks what stands, and says it was kept", /line dropped, but that was kept/.test(await settled(page)) && (await handled()).length === 4, await said(page));
      check("the row stands answered, with a way to take it back", await page.locator("[data-td-undo]").isVisible(), "no Undo");
      await shot("answer-lost");
      await page.unroute(API);
      // never got there at all
      const unpaid = (await idsOf(page, "unpaid"))[0];
      await openRow(page, unpaid);
      await page.route(API, async (r) => { if (post(r)) await r.abort(); else await r.continue(); });
      await right(page, "Paying this week").click();
      check("one that never got there says nothing was changed, and nothing was", /nothing was changed/.test(await settled(page)) && (await handled()).length === 4, await said(page));
      await page.unroute(API);
      await right(page, "Paying this week").click();
      await page.locator("[data-td-undo]").waitFor();
      check("pressed again it is kept once", (await handled()).length === 5, String((await handled()).length));
    },
  },
  {
    surface: "app", name: "today-kept", world: { lists: true }, says: "one that wasn't kept is named and stays until it is read, though a later one goes through; a step in their own software whose answer was lost can still be taken back",
    allow: [/ERR_FAILED/, /Failed to load resource/],
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, post = (r) => r.request().method() === "POST" && r.request().postDataJSON?.(), fails = page.locator("[data-td-failed]");
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.waitForSelector("[data-td-of]");
      await page.locator("[data-td-all]").click();
      const [one, two] = await idsOf(page, "quiet"), name = (await page.locator(`[data-td-of="${one}"] [data-td-row]`).innerText()).split(" ").slice(0, 2).join(" ");
      // the first never gets there, the second does
      let n = 0;
      await page.route(API, async (r) => { if (post(r)?.press && !n++) await r.abort(); else await r.continue(); });
      await openRow(page, one);
      await right(page, "Slow right now").click();
      await fails.waitFor();
      check("what wasn't kept is named", (await fails.innerText()).includes(name) && /nothing was changed/.test(await fails.innerText()), await fails.innerText());
      await openRow(page, two);
      await right(page, "Slow right now").click();
      await page.locator("[data-td-undo]").waitFor();
      check("a later one that is kept leaves it in sight", await fails.isVisible() && (await fails.innerText()).includes(name) && ((await store.inputs(id)).setup.handled ?? []).length === 1, await fails.allInnerTexts().then((x) => x.join()));
      await shot("not-kept");
      await page.locator('[data-td-folder="handled"]').click();
      check("in another folder too", await fails.isVisible(), "gone");
      await fails.getByRole("button", { name: "Go to it" }).click();
      check("Go to it opens that row", await page.locator(`[data-td-pane="${one}"]`).isVisible(), await page.locator("[data-tp-right]").innerText());
      await right(page, "Slow right now").click();
      await page.locator("[data-td-undo]").waitFor();
      check("pressed again and kept, it is no longer named", (await fails.count()) === 0, "still there");
      n = 0;
      const three = (await idsOf(page, "quiet"))[0];
      await openRow(page, three);
      await right(page, "Slow right now").click();
      await fails.getByRole("button", { name: "OK" }).click();
      check("OK puts it away", (await fails.count()) === 0, "still there");
      await page.unroute(API);
      // a step in software of their own, kept, and the answer lost on the way
      const send = (body) => page.evaluate(async (b) => (await fetch("/api/owner", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) })).json(), body);
      const today = await page.evaluate(async () => (await (await fetch("/api/owner")).json()).view.calendar), day = (k) => new Date(Date.parse(today) + k * 864e5).toISOString().slice(0, 10);
      await hadSoftware(world.app, "I want to see which job runs on which press and when", { start: "none", places: "Press 1, Press 2" }, today);
      const app = (await store.inputs(id)).setup.apps[0].id, state = async () => (await store.inputs(id)).setup.entered.shop_job[0].state;
      await send({ software: { do: "rows", id: app, lines: [{ shop_job: "1046", customer: "Kestrel Machine", press: "Press 2", run_day: day(-3), hours: "5", due: day(-1) }], today } });
      await page.reload({ waitUntil: "load" });
      await page.locator(`[data-td-folder="app:${app}"]`).click();
      await page.locator("[data-td-of] [data-td-row]").first().click();
      const was = await state();
      await page.route(API, async (r) => { if (post(r)?.software) { await r.fetch(); await r.abort(); } else await r.continue(); });
      await page.locator("[data-td-act]").first().click();
      check("it says the step was kept", /that was kept/.test(await settled(page)) && (await state()) !== was, await said(page));
      await page.unroute(API);
      await page.locator("[data-td-undo]").click();
      await page.locator("[data-td-act]").first().waitFor();
      check("Undo takes it back", (await state()) === was, await state());
      await shot("taken-back");
    },
  },
  {
    surface: "app", name: "today-price", world: { lists: true }, says: "a price that isn't one is refused in a plain sentence, one ten times off waits for a yes, and both answers to a bill that looks billed twice, or a price that looks wrong, can be taken back",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, setup = async () => (await store.inputs(id)).setup;
      await page.goto(`${url}/#home`, { waitUntil: "load" });
      await page.waitForSelector("[data-td-of]");
      const [cost] = await idsOf(page, "cost_up");
      await openRow(page, cost);
      const typed = page.locator("[data-td-typed]").first(), bad = page.locator("[data-td-bad]").first(), use = page.locator("[data-td-use]"), start = Number(await typed.inputValue());
      for (const t of ["0", "-5", "abc", "", "26,50"]) {
        await typed.fill(t);
        check(`"${t}" is refused in words, and can't be used`, (await bad.innerText()).trim().length > 8 && await use.isDisabled() && (await typed.inputValue()) === t, `${await bad.innerText()} | ${await use.isDisabled()}`);
      }
      await shot("refused");
      await typed.fill(String(Math.round(start * 100)));
      check("one a hundred times too high asks first", /^Yes/.test(await bad.locator("[data-td-sure]").innerText()) && await use.isDisabled(), await bad.innerText());
      await shot("far");
      await typed.fill((start + 0.5).toFixed(2));
      check("a price that is one can be used, and the picture is of it", await use.isEnabled() && (await bad.innerText()).trim() === "" && (await page.locator("[data-td-pic]").first().innerText()).length > 0, await bad.innerText());
      check("nothing was kept by typing", !((await setup()).edits ?? []).length, JSON.stringify((await setup()).edits));
      for (const [kind, name] of [["billed_twice", /^Two, both/], ["far_off", /is right$/]]) {
        const [at] = await idsOf(page, kind), before = JSON.stringify((await setup()).right ?? []);
        await openRow(page, at);
        await page.locator("[data-tp-right]").getByRole("button", { name }).click();
        await page.locator("[data-td-undo]").waitFor();
        check(`${kind}: kept as right`, JSON.stringify((await setup()).right ?? []) !== before, before);
        await page.locator('[data-td-folder="handled"]').click();
        await openRow(page, at);
        await page.locator("[data-td-undo]").click();
        await page.locator('[data-td-folder="open"]').click();
        await page.locator(`[data-td-of="${at}"]`).waitFor();
        check(`${kind}: under Handled, taken back, and open again`, JSON.stringify((await setup()).right ?? []) === before, JSON.stringify((await setup()).right));
      }
    },
  },
  {
    surface: "app", name: "today-fits", world: { lists: true }, says: "at 1280 by 800 and 1440 by 900 every row opens with what to press in sight, and no words run under a button on Today, on their lists, or in Build",
    async go({ page, url, world, check, shot }) {
      const own = (await world.app.store.inputs(world.app.id)).own.filter((o) => o.every !== 0).map((o) => o.name);
      for (const [width, height] of [[1280, 800], [1440, 900]]) {
        const at = `at ${width}`, clear = async (name) => { const under = await page.evaluate(UNDER); check(`${at}, ${name}: no words under a button`, !under.length, under.slice(0, 5).join(" | ")); };
        await page.setViewportSize({ width, height });
        await page.goto(`${url}/?w=${width}#home`, { waitUntil: "load" });
        await page.waitForSelector("[data-td-of]");
        await wait(400);
        for (const id of await page.locator("[data-td-of]").evaluateAll((all) => all.map((t) => t.dataset.tdOf))) {
          await openRow(page, id, { hand: false });
          const out = await page.evaluate(IN_SIGHT);
          check(`${at}, ${id.split(".")[0]}: what to press is in sight`, !out.length, out.join(", "));
          const cut = await page.evaluate(() => [...document.querySelectorAll("[data-tp-right] *")].filter((e) => /auto|scroll|hidden/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1 && !e.matches("textarea, .sr-only")).map((e) => e.className));
          check(`${at}, ${id.split(".")[0]}: nothing on it runs off its side`, !cut.length, cut.join(", "));
        }
        await clear("Today");
        await page.locator("[data-td-row]").first().click();
        await shot(`first-row-${width}`);
        for (const name of own) { await page.locator(`[data-td-folder="list:${name}"]`).click(); await page.locator("[data-td-pane]").waitFor(); await clear(name); }
        for (const name of own) { await page.goto(`${url}/?w=${width}#business?${new URLSearchParams({ build: name })}`, { waitUntil: "load" }); await page.locator("[data-build]").waitFor(); await wait(300); await clear(`${name} in Build`); }
      }
    },
  },
  {
    surface: "app", name: "today-names", says: "a list whose rule is moved takes the name of its new rule; one the owner named keeps theirs, says the two disagree and offers the change",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, own = async () => (await store.inputs(id)).own.map((o) => o.name);
      const move = async (name, days) => {
        await page.goto(`${url}/?m=${days}#business?${new URLSearchParams({ build: name })}`, { waitUntil: "load" });
        await page.locator('[data-build-state="on"]').waitFor();
        await page.locator("#k-late_by").fill(String(days));
        await page.waitForFunction((d) => document.querySelector("#k-late_by")?.value === d, String(days));
        await page.getByRole("button", { name: "Turn on this version" }).click();
        await page.locator(".hb-before:not([data-bs-clash])").waitFor();
      };
      const NAMED = "Over 60 days, call them";
      await world.app.keep({ name: "Over 30 days past due", asked: "Over 30 days past due", recipe: "late_invoices", inputs: { late_by: 30 }, every: "day" });
      await world.app.keep({ name: NAMED, asked: "who is over 60 days late", recipe: "late_invoices", inputs: { late_by: 60 }, every: "day" });
      await move("Over 30 days past due", 45);
      check("ours follows the rule", (await own()).includes("Over 45 days past due") && !(await own()).includes("Over 30 days past due"), (await own()).join(", "));
      await shot("ours");
      await move(NAMED, 90);
      const clash = page.locator("[data-bs-clash]");
      check("theirs stays, and is said to hold the old number", (await own()).includes(NAMED) && /60/.test(await clash.innerText()) && /90/.test(await clash.innerText()), `${(await own()).join(", ")} | ${await clash.innerText()}`);
      await shot("theirs");
      await page.locator("[data-bs-rename]").click();
      for (let i = 0; i < 40 && (await own()).includes(NAMED); i++) await wait(150);
      check("one press changes it", (await own()).includes("Over 90 days, call them"), (await own()).join(", "));
    },
  },
  {
    surface: "app", name: "names", says: "an owner sends invoices with names nobody could be sure of: nothing waits, what rests on one says so, and one list and one press settle them everywhere",
    world: { fresh: true, today: "2026-10-31" },
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, csv = chargesCompany({ shop: "terms", bills: false }).csv, motel = `${url}/#business?thing=customer&key=wired+late+motel`;
      const open = async (at) => { await page.goto("about:blank"); await page.goto(at, { waitUntil: "load" }); await page.waitForSelector(APP); };
      await page.goto(`${url}/`, { waitUntil: "load" });
      await page.locator("input[data-upload]").first().setInputFiles({ name: "MADE-UP-invoices.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
      await page.locator("button[data-open]").first().click();
      const line = page.locator('[data-waits="names"]');
      await line.waitFor();
      check("Today opened without an answer, and says how many names wait", /^\d names on your invoices/.test(await line.innerText()), await line.innerText());
      await shot("today");
      await open(motel);
      const note = page.locator("[data-doubt]").first();
      check("a customer's page says what its last order rests on", /“Bank wire” is read as something you sell/.test(await note.innerText()), await note.innerText());
      await shot("customer");
      await open(`${url}/#business?q=when+did+wired+late+motel+last+order`);
      check("and so does search", /“Bank wire” is read as/.test(await page.locator("[data-answer]").innerText()), await page.locator("[data-answer]").innerText());
      await open(`${url}/#home`);
      await line.getByRole("link").click();
      const form = page.locator("[data-names-form]");
      await form.waitFor();
      check("our reading is already chosen in every row", (await form.locator("select").evaluateAll((all) => all.every((x) => x.value))) && (await form.locator("button").count()) === 1, await form.innerText());
      await shot("list");
      await form.getByLabel("What is Bank wire?").selectOption("fee");
      await form.locator("button").click();
      await page.getByText("Nothing waits.").waitFor();
      check("one press kept them all", Object.keys((await store.inputs(id)).setup.line_names).length > 1, JSON.stringify((await store.inputs(id)).setup.line_names));
      await open(motel);
      const now = await page.locator("[data-room-body]").innerText();
      check("their page has the day they really last ordered, and nothing left to say about it", /Jul 12, 2026/.test(now) && (await page.locator("[data-doubt]").count()) === 0, now.slice(0, 600));
      await shot("answered");
      await open(`${url}/#home`);
      check("and Today asks nothing more", (await line.count()) === 0, "still asked");
    },
  },
];
