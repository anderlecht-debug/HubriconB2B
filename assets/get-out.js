// Taking a screen of the owner app out (lib/get_out.js): "Download as a spreadsheet" on a list, a kind's page or a grid,
// and the weekly report's form (lib/weekly_report.js). The server makes the file from what this person may see; here it
// is saved under the name it came with. One with more lines than a single download holds comes in parts, one after another.
const LOST = "That didn't go through. Check your connection and try again.";

/** fetchFile(query) -> a Response, or null when it never arrived; post(body) -> { status, data }; drawn(html): the report's page again. */
export function mountGetOut({ root, fetchFile, post, signin, drawn }) {
  const save = (blob, name) => {
    const url = URL.createObjectURL(blob), link = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  async function download(button) {
    const line = button.parentElement.querySelector("[data-download-said]"), say = (words) => { if (line) line.textContent = words; };
    button.disabled = true;
    say("Making the file.");
    // a big business's file comes in parts: pressed again after one was lost, it goes on from there
    let part = Number(button.dataset.next) || 1, parts = Number(button.dataset.of) || part;
    const missed = (words = LOST) => { say(part > 1 ? `Saved ${part - 1} of ${parts} files. ${words} Press it again for the rest.` : words); if (part > 1) Object.assign(button.dataset, { next: part, of: parts }); };
    try {
      for (; part <= parts; part++) {
        const res = await fetchFile(button.dataset.download.replace(/(^|&)file=1(?=&|$)/, `$1file=${part}`));
        if (!res) return missed();
        if (res.status === 401) return signin();
        if (!res.ok) return missed((await res.json().catch(() => ({}))).say ?? LOST);
        parts = Number(res.headers.get("x-parts")) || 1;
        const name = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? "Hubricon.xlsx");
        save(await res.blob(), name);
        say(parts > 1 ? `Saved ${part} of ${parts} files.` : `Saved as ${name}`);
      }
      delete button.dataset.next; delete button.dataset.of;
      // it stands at the foot of the window until they go on: the next press anywhere puts it away
      const last = line?.textContent; document.addEventListener("pointerdown", () => { if (line && line.textContent === last) line.textContent = ""; }, { once: true });
    } catch { missed(); } finally { button.disabled = false; }
  }

  async function report(form, body) {
    const say = (words) => { const at = root.querySelector("[data-report-said]"); if (at) at.textContent = words; }, buttons = form.querySelectorAll("button");
    for (const b of buttons) b.disabled = true;
    const { status, data } = await post({ report: body });
    for (const b of buttons) b.disabled = false;
    if (status === 401) return signin();
    if (status === 200) drawn(data.html);
    say(data.said ?? data.say ?? LOST);
  }

  root.addEventListener("click", (e) => {
    const button = e.target.closest?.("[data-download]"), stop = e.target.closest?.("[data-report-stop]");
    // pressed in the instant another screen was asked for, the page may not have heard it yet (hashchange in assets/owner-app.js makes this screen's
    // buttons rest): a moment later it has, and the list just left is not saved
    if (button) { button.disabled = true; setTimeout(() => { if (button.isConnected && !button.closest("[inert]")) download(button); else button.disabled = false; }, 60); }
    if (stop) report(stop.closest("form"), { do: "stop" });
  });
  root.addEventListener("submit", (e) => {
    const form = e.target.closest?.("form[data-report]");
    if (!form) return;
    e.preventDefault();
    const f = new FormData(form);
    report(form, { do: "save", lists: f.getAll("list"), day: Number(f.get("day")) });
  });
}
