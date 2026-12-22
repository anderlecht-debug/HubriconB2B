// Today and the bar in the browser: which customers the table shows (lib/customers_table.js), and the search box every
// screen's bar holds (lib/owner_page.js FIND). The search itself is sent by assets/owner-app.js, with [data-business-search].
//
//   mountToday()   listens, once
//   dressToday(q)  after each drawing: the customers as they were chosen, and what was searched back in the box
const $ = (s) => document.querySelector(s);
let shows = "top";

function show() {
  const box = $("[data-customers]");
  if (!box) return;
  // a state nobody is in any more shows everyone again, never an empty table
  if (!["top", "all"].includes(shows) && !box.querySelector(`[data-of="${shows}"]`)) shows = "top";
  box.dataset.show = shows;
  for (const b of box.querySelectorAll(".cu-picks button")) b.setAttribute("aria-pressed", String(b.dataset.customersShow === (shows === "all" ? "top" : shows)));
}
function find(open) {
  const bar = $(".ow-top"), box = $("[data-search-box] input");
  if (!bar || !box) return;
  bar.classList.toggle("is-finding", open);
  if (open) { box.focus(); box.select(); } else box.blur();
}

export function dressToday(q = "") {
  const box = $("[data-search-box] input");
  if (box) box.value = q;
  show();
}

export function mountToday() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest?.("[data-customers-show]");
    if (b) { shows = b.dataset.customersShow; return show(); }
    if (e.target.closest?.("[data-search-open]")) return find(true);
    // on a phone the open box closes on a tap anywhere else
    if ($(".ow-top.is-finding") && !e.target.closest?.("[data-search-box]")) find(false);
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && e.target.closest?.("[data-search-box]")) return find(false);
    if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.("input, textarea, select, [contenteditable], dialog") || !$("[data-search-box]")) return;
    e.preventDefault();
    find(true);
  });
}
