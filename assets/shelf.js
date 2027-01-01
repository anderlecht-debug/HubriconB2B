// Built once an owner has many tools on (lib/built_table.js draws it): what is typed in the box leaves only the rows that say
// it. A tool goes in the group the owner names from its own screen (lib/build_page.js).

const $ = (s, el = document) => el.querySelector(s);
const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

function find() {
  const shelf = $("[data-shelf]");
  if (!shelf) return;
  const words = plain($("[data-shelf-find]", shelf).value).split(" ").filter(Boolean);
  let left = 0;
  for (const group of shelf.querySelectorAll("[data-shelf-group]")) {
    let here = 0;
    for (const li of group.querySelectorAll("[data-shelf-says]")) { li.hidden = !words.every((w) => li.dataset.shelfSays.includes(w)); here += !li.hidden; }
    group.hidden = !here;
    left += here;
  }
  $("[data-shelf-none]", shelf).textContent = !words.length ? "" : left ? `${left} found.` : "Nothing here says that.";
}

/** post(body) -> { status, data }; signin(); drawn(view, said): the app drawn again with the save in it. */
export function mountShelf({ post, signin, drawn }) {
  document.addEventListener("input", (e) => { if (e.target.matches?.("[data-shelf-find]")) find(); });
  document.addEventListener("submit", async (e) => {
    const form = e.target.closest?.("[data-shelf-put]");
    if (!form) return;
    e.preventDefault();
    const name = form.dataset.shelfPut, button = $("button", form);
    button.disabled = true;
    const { status, data } = await post({ shape: { do: "group", name, group: form.elements.group.value } });
    if (status === 401) return signin();
    if (status !== 200) { button.disabled = false; const at = $("[data-yours-said]"); if (at) at.textContent = data?.say ?? "That didn't go through. Try again in a minute."; return; }
    await drawn(data.view, data.said);
  });
}
