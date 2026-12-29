/**
 * What is said to someone the owner added in words of their own (lib/staff_today.js): what a list waits for, and the folders of
 * their Today that are cards. The rest of it is the owner's Today, cut to what they may see (lib/today_screen.js).
 */
import { todayCard } from "./work_page.js";
import { rulesToday } from "./rule_card.js";
import { buyingCard } from "./buying_card.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/** What a list waits for, said to someone who sends no files: the owner's sentence tells the owner what to do (lib/onboarding_page.js needSaid). */
export const staffNeed = (needs) => (/\.$/.test(needs) ? "This one is too much to work out on the business's files, so it shows nothing." : `Nothing to show yet. It needs ${needs.replace(/\byour\b/g, "the")} first.`);


/** Their folders under "This week", each only where there is something in it: { cards, names } as lib/owner_page.js todayFolders gives the owner's. */
export function staffFolders(view) {
  const orders = view.buying?.state === "orders" ? view.buying.suppliers.length + view.buying.more : null;
  return { cards: { "card:pages": view.pages?.today ?? "", "card:orders": buyingCard(view.buying), "card:work": todayCard(view.work) + rulesToday(view.rules), "card:later": view.later?.length ? `<ul class="ow-stock-l">${view.later.map((l) => `<li><a href="${esc(l.href)}">${esc(l.name)}</a></li>`).join("")}</ul>` : "" },
    names: { "card:pages": ["Your page", null], "card:orders": view.buying?.bare && orders ? ["Running low", view.buying.lines] : [orders ? "This week's orders" : "What to order", orders], "card:work": ["Yours to finish", view.work?.mine?.total || null], "card:later": ["More lists", view.later?.length || null] } };
}
