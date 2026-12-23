/**
 * Build, as an owner walks it (docs/build/BUILD.md): a gap said in their own words, the working list beside it on their own numbers, moved,
 * turned on, changed by saying so and put back; then what a tester broke on 2026-12-22. Added to scripts/verify/journeys.mjs.
 *
 * Desktop only: Hagen, 2026-12-22, "scrap the phone version. This should be desktop only."
 */
const APP = ".ow-app[data-room]";
const open = async (page, url, hash) => { await page.goto(`${url}/#${hash}`, { waitUntil: "load" }); await page.waitForSelector(APP); };
const sayGap = async (page, url, words) => { await open(page, url, "built"); await page.locator("[data-gap-words]").fill(words); await page.locator("[data-gap-form] button[type=submit]").click(); };
/** "The nearest I have ready", before any of it opens (lib/nearest.js): their press on the one of this name. */
export const openNear = (page, name) => page.locator("[data-near-screen] [data-near]", { has: page.getByRole("heading", { name, exact: true }) }).locator("[data-gap-open]").click();
/** A sentence of ours about their words: no screen may hold one. */
export const ABOUT_WORDS = /\bto mean\b|leaves? (?:it )?out|left out|asked for this|more than you asked|you meant|don't say that|^Heard\b|what I made of it/im;
/** A control moved, and the server's answer to it on the screen. */
const moved = async (page, act) => { const back = page.waitForResponse((r) => /\/api\/owner\?/.test(r.url())); await act(); await back; await page.waitForFunction(() => !document.querySelector("[data-bs].is-working")); };
const rows = (page) => page.locator("[data-bs-table] tbody tr[data-row]:visible");
/** Every label of the left column that is narrower than its own longest word, so a letter or two stands on each line. */
const NARROW = () => {
  const c = document.createElement("canvas").getContext("2d");
  return [...document.querySelectorAll(".hb-pn")].filter((e) => e.offsetParent).filter((e) => { const s = getComputedStyle(e); c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; return e.getBoundingClientRect().width + 1 < Math.max(...e.textContent.split(/\s+/).map((w) => c.measureText(w).width)); }).map((e) => e.textContent);
};

export const BUILD = [
  {
    surface: "app", name: "build-walk", says: "an owner says a gap, moves two controls and sees the rows change, turns it on, finds it on Today, says a change, turns that on, and puts the version before back",
    async go({ page, url, world, check, shot }) {
      const { store, id } = world.app, NAME = "Suppliers that went up", kept = async () => (await store.inputs(id)).own.find((o) => o.name === NAME);
      await sayGap(page, url, "Suppliers put prices up and I only see it when the bill comes. Tell me when one goes up.");
      await openNear(page, NAME);
      await page.locator(`[data-build="${NAME}"][data-build-state="ready"]`).waitFor();
      const all = await rows(page).count();
      check("what they said is on the left and the working list on the right", (await page.locator(".hb-top").innerText()).includes("I only see it when the bill comes") && all > 3, `${all} rows`);
      check("nothing is kept yet, and it says so", !(await kept()) && (await page.locator(".hb-tag").innerText()) === "Trying it on your numbers", await page.locator(".hb-tag").innerText());
      await shot("said");
      await moved(page, () => page.locator("#k-pct").fill("6"));
      const fewer = await rows(page).count(), cells = await rows(page).locator('td[data-l="Up"]').allInnerTexts();
      check("the line moved up takes rows off, and every one left is over it", fewer > 0 && fewer < all && cells.every((t) => parseFloat(t) > 6), `${all} rows, then ${fewer}: ${cells}`);
      check("the count beside it is the rows shown", (await page.locator("[data-bs-live]").innerText()) === `${fewer} now`, await page.locator("[data-bs-live]").innerText());
      await moved(page, () => page.locator(".hb-seg label", { hasText: "Biggest rise" }).click());
      const ups = (await rows(page).locator('td[data-l="Up"]').allInnerTexts()).map(parseFloat);
      check("the order moved puts the biggest rise first", ups.length === fewer && ups.every((v, i) => !i || ups[i - 1] >= v), ups.join(" "));
      await shot("moved");
      await page.getByRole("button", { name: "Turn it on", exact: true }).click();
      await page.locator(`[data-build="${NAME}"][data-build-state="on"]`).waitFor();
      check("it is on as they moved it", (await kept())?.inputs.pct === 6 && /is on\. It's on Today/.test(await page.locator("[data-yours-said]").innerText()), await page.locator("[data-yours-said]").innerText());
      await shot("on");
      await open(page, url, "home");
      await page.locator(`[data-td-folder="list:${NAME}"]`).click();
      check("Today has it, with its rows to work", (await page.locator("[data-td-of] [data-td-row]:visible").count()) > 0, await page.locator(APP).innerText());
      await shot("today");
      await open(page, url, `business?build=${NAME.replace(/ /g, "+")}`);
      await page.locator("[data-bs-words]").fill("only the ones that cost me over $300, every friday");
      await page.locator("[data-bs-form] button[type=submit]").click();
      await page.waitForFunction(() => /\$300/.test(document.querySelector("[data-bs-talk]")?.textContent ?? ""));
      const cost = (await rows(page).locator('td[data-l="Extra paid so far"]').allInnerTexts()).map((t) => Number(t.replace(/[$,]/g, "")));
      check("the change they said is what the rows show, and the one that is on hasn't moved", cost.length > 0 && cost.every((v) => v > 300) && (await kept()).every === 1, `${cost} | every ${(await kept()).every}`);
      await shot("changed");
      await page.getByRole("button", { name: "Turn on this version" }).click();
      await page.locator(".hb-before").waitFor();
      check("the change is kept with the version before behind it", (await kept()).every === 5 && (await kept()).versions.length === 1, JSON.stringify(await kept()).slice(0, 300));
      page.on("dialog", (d) => d.accept());
      await page.locator(".hb-before [data-own-back]").click();
      await page.getByText(`Put back: ${NAME}`).waitFor();
      check("one press puts the version before back", (await kept()).every === 1 && !(await kept()).only?.length, JSON.stringify(await kept()).slice(0, 300));
      await shot("back");
    },
  },
  {
    surface: "app", name: "build-labels", says: "no label in Build's left column is narrower than its own longest word, at 1440 and at 1280",
    async go({ page, url, world, check, shot }) {
      await world.app.keep({ name: "Running low", asked: "what is getting low before a new order would arrive", recipe: "running_low", inputs: {} });
      await world.app.keep({ name: "Quotes and what they became", asked: "which quotes turned into orders", recipe: "quotes", inputs: {} });
      // whole software being tried has the same column
      await sayGap(page, url, "Which machines are down right now?");
      await openNear(page, "Machine stops");
      await page.locator(".is-soft").waitFor();
      const at = [["running-low", "business?build=Running+low"], ["quotes", "business?build=Quotes+and+what+they+became"], ["board", new URL(page.url()).hash.slice(1)], ["past-due", "business?build=Past+due"]];
      for (const width of [1440, 1280]) {
        await page.setViewportSize({ width, height: 900 });
        for (const [name, hash] of at) {
          await open(page, url, hash);
          await page.reload({ waitUntil: "load" });
          await page.locator(".hb-pn").first().waitFor();
          const tight = await page.evaluate(NARROW);
          check(`${name} at ${width}: every label holds its longest word`, tight.length === 0, tight.join(" | "));
          await shot(`${name}-${width}`);
        }
      }
    },
  },
  {
    surface: "app", name: "build-two-tabs", says: "the same list open in two tabs is turned on in one; the other, pressed after, says it is on already and shows it on, and it is kept once",
    async go({ page, url, world, context, check, shot }) {
      const { store, id } = world.app, NAME = "Suppliers that went up", on = "[data-bs-on]";
      await sayGap(page, url, "Suppliers put prices up and I only see it when the bill comes. Tell me when one goes up.");
      await openNear(page, NAME);
      await page.locator(on).waitFor();
      const other = await context.newPage();
      await other.goto(page.url(), { waitUntil: "load" });
      await other.locator(on).waitFor();
      await page.locator(on).click();
      await page.locator('[data-build-state="on"]').waitFor();
      await other.locator(on).click();
      await other.locator('[data-build-state="on"]').waitFor();
      check("the second tab is told it is on already", /is on already\./.test(await other.locator("[data-yours-said]").innerText()), await other.locator("[data-yours-said]").innerText());
      check("it is kept once", (await store.inputs(id)).own.filter((o) => o.name === NAME).length === 1, "kept twice");
      await other.screenshot({ path: await shot.path("second-tab") });
      await other.close();
    },
  },
  {
    surface: "app", name: "build-quotes", says: "two sentences about quotes, typed into the real box, the first of the nearest pressed on each, then open as working software to try, never an empty list or an empty screen",
    async go({ page, url, check, shot }) {
      for (const [name, words] of [["follow", "I want to follow every quote from when they ask to when we win it or lose it"], ["never-heard", "I want to know which quotes I never heard back on"]]) {
        await sayGap(page, url, words);
        await page.locator("[data-near]").first().locator("[data-gap-open]").click();
        await page.locator(".is-soft, [data-build]").first().waitFor();
        const right = page.locator(".tp-m").first(), seen = await right.innerText();
        check(`${name}: what they said is on it`, (await page.locator(".hb-top").innerText()).includes(words), await page.locator(".hb-top").innerText());
        check(`${name}: it opens as software with quotes on it to try`, (await page.locator("[data-sw-on]").count()) === 1 && (await right.locator(".sw-card:visible, tbody tr:visible").count()) > 0 && !/nothing on it|no quotes yet/i.test(seen), seen.slice(0, 300));
        await shot(name);
      }
    },
  },
];
