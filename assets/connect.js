// The page an owner's LLM opens to be let in (docs/build/SIGN_IN.md, "Their LLM signs in"). It asks /api/connect who is asking, over a request of
// its own, because the owner's cookie is never sent with a link followed from another site. Signed out, the app's own sign-in screen
// opens here, and the same question comes back after it.
import { askPage, noPage } from "/lib/connect_page.js";
import { mountSignIn } from "/assets/sign-in.js";

const FAIL = "That didn't go through. Try it again in a minute.";
/** Allow takes no press that was already on its way when the question came up, such as the second half of a double click. */
const SETTLE = 600;
const asked = location.search.slice(1);
const box = document.querySelector("#connect"), panel = document.querySelector("[data-ask]");
let signin = null, seal = "", since = 0, going = false;

const answer = async (res) => { try { return { status: res.status, data: await res.json() }; } catch { return { status: res.status, data: {} }; } };
const settled = () => { since = Date.now(); };
addEventListener("focus", settled);

/** The one sign-in screen there is, taken from the app's page, so there are not two to keep alike. */
async function signIn() {
  if (!signin) {
    const page = new DOMParser().parseFromString(await (await fetch("/app")).text(), "text/html");
    document.body.append(document.adoptNode(page.querySelector("#signin")));
    signin = mountSignIn({ onSignedIn: () => { signin.hide(); open(); } });
  }
  box.hidden = true;
  signin.show("Sign in to go on connecting your LLM.");
}
function show(html) { panel.innerHTML = html; box.hidden = false; }

async function open() {
  try {
    const { status, data } = await answer(await fetch(`/api/connect?${new URLSearchParams({ at: "ask", asked })}`, { cache: "no-store" }));
    if (status === 401) return await signIn();
    if (data.state !== "ask") return show(noPage(data.say ?? FAIL));
    seal = data.seal;
    show(askPage(data));
    settled();
  } catch { show(noPage(FAIL)); }
}

panel.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-do]");
  if (!b || going || (b.dataset.do === "allow" && Date.now() - since < SETTLE)) return;
  going = true;
  try {
    const { status, data } = await answer(await fetch("/api/connect?at=answer", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ do: b.dataset.do, asked, seal }) }));
    if (status === 200 && data.to) {
      show(`<h1 class="si-h">${b.dataset.do === "allow" ? "Connecting" : "Not connected"}</h1><p class="si-p">You can close this page and go back to your LLM.</p>`);
      return location.replace(data.to);
    }
    if (status === 401) await signIn();
    else show(noPage(data.say ?? FAIL));
  } catch { panel.querySelector("[data-said]").textContent = FAIL; }
  going = false;
});
open();
