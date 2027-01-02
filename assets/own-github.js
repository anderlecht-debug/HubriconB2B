// The row at the foot of Your software (assets/made.js) that keeps a copy of its code in the owner's own GitHub (lib/owner_github.js). Before: one button.
// After: where it is saved and when, Save now, Bring in changes, Disconnect. Drawn only where the server says it is there.

const GITHUB = "https://github.com/", LOST = "The connection dropped. Try it again.", LEFT = "hub-github-left", TEN = 10 * 60000;
/** That this browser went to GitHub to let Hubricon in, and when: only then does coming back go on by itself. */
const left = { set() { try { localStorage.setItem(LEFT, String(Date.now())); } catch { /* a private window */ } }, take() { try { const at = Number(localStorage.getItem(LEFT)); localStorage.removeItem(LEFT); return Date.now() - at < TEN; } catch { return false; } } };

/**
 * What GitHub sent them back with, taken off the address the moment the page opens, before anything else reads it (assets/owner-live.js cameBack is
 * QuickBooks's own). An installation_id in an address can be anybody's making: that they are back is all it says, and it is sent nowhere.
 */
let came = (() => {
  const q = new URLSearchParams(location.search), state = q.get("state") ?? "", back = state.startsWith("gh."), put = q.has("installation_id") || q.has("setup_action"); if (!back && !put) return null;
  history.replaceState(null, "", `${location.pathname}#business?piece=all`);
  return back ? { do: "back", state, ...(q.get("code") ? { code: q.get("code") } : { error: "no" }) } : q.get("setup_action") === "request" ? { wait: true } : left.take() ? { do: "connect" } : null;
})();

const fresh = () => ({ shown: null, said: "", no: false, links: [], picks: null, seal: null, came: [], busy: false });
let s = fresh(), el = null, nth = 0, draw = () => {};
/** Nobody who signs in after them sees any of it, and an answer still on its way to them is dropped. */
export function forgetGithub() { s = fresh(); nth += 1; }
addEventListener("hashchange", () => { if (!s.busy) s = { ...fresh(), shown: s.shown }; });

const day = (iso) => { const d = new Date(iso); return d.toLocaleDateString("en-US", { month: "short", day: "numeric", ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) }); };

/** shown: { to, url, at, wrong } as the list of their software has it. h, api, signin: the page's own. drafted(pids): these have a newer version to try now. */
export function githubRow({ shown, h, api, signin, drafted = () => {} }) {
  s.shown = shown; el = h("section", { class: "md-git", "aria-label": "Your GitHub" });
  const off = (href, words) => h("a", { href, target: "_blank", rel: "noopener noreferrer" }, words);
  const button = (label, press, main = false) => h("button", { type: "button", class: `ws-btn${main ? " ws-btn-1" : ""}`, disabled: s.busy, onClick: press }, label);
  async function ask(body, meanwhile) {
    const mine = (nth += 1); s = { ...fresh(), shown: s.shown, said: meanwhile, busy: true }; draw();
    const { status, data: d } = await api("POST", { github: body }).catch(() => ({ status: 0 })); if (mine !== nth) return;
    if (status === 401) { forgetGithub(); return signin(); }
    if (status === 200 && d.go) { if (String(d.go).startsWith(GITHUB)) { if (body.do === "back") left.set(); s.said = "Opening GitHub."; draw(); return location.assign(d.go); } return; }
    s = { ...fresh(), shown: d?.github ?? s.shown, said: (status === 200 ? d.said : d?.say ?? LOST) ?? "", no: status !== 200, links: d?.links ?? [], picks: d?.picks ?? null, seal: d?.seal ?? null, came: d?.came ?? [] }; drafted(s.came.filter((x) => x.draft).map((x) => x.piece)); draw();
  }
  draw = () => {
    const g = s.shown, pick = s.picks ? h("select", { "aria-label": "Repository" }, s.picks.map((p) => h("option", { value: p.id }, p.name))) : null;
    const words = pick ? [s.said] : !g.to ? ["Keep a copy of the code in your own GitHub."] : [g.at ? "Saved to " : "Connected to ", off(g.url, g.to), g.at ? `, ${day(g.at)}.` : "."];
    const acts = pick ? [pick, button("Use this one", () => ask({ do: "pick", seal: s.seal, repo: Number(pick.value) }, "Saving."), true), button("Not now", () => { s = { ...fresh(), shown: g }; draw(); })]
      : !g.to ? [button("Connect GitHub", () => ask({ do: "connect" }, "Opening GitHub."))]
      : [button("Save now", () => ask({ do: "save" }, "Saving.")), button("Bring in changes", () => ask({ do: "bring" }, "Reading what was changed there.")), button("Disconnect", () => ask({ do: "off" }, "One moment."))];
    const links = s.links.map((x) => { const a = x.to.startsWith(`${GITHUB}apps/`) ? h("a", { href: x.to, onClick: () => left.set() }, x.name) : off(x.to, x.name); return a; }), wrong = g.to && g.wrong && !s.busy ? g.wrong : "";
    el.replaceChildren(h("div", { class: "md-git-row" }, h("p", {}, words), h("div", { class: "md-acts" }, acts)),
      h("div", { role: "status", class: `md-git-said${s.no || wrong ? " is-no" : ""}` }, [pick ? "" : s.said, wrong].filter(Boolean).map((x) => h("p", {}, x)), links.length ? h("p", { class: "md-git-links" }, links) : null,
        s.came.length ? h("ul", {}, s.came.map((x) => h("li", {}, x.draft ? h("a", { href: `#business?${new URLSearchParams({ piece: x.piece, draft: 1 })}` }, x.name) : h("b", {}, x.name), h("span", {}, x.say)))) : null));
  };
  draw();
  if (came) { const c = came; came = null; if (c.wait) { s.said = "GitHub has asked whoever owns that account there. Once they say yes, press Connect GitHub again."; draw(); } else void ask(c, c.do === "back" ? "Connecting." : "Opening GitHub."); }
  return el;
}
