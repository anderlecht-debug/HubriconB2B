/**
 * The introduction (docs/build/INTRO.md): how someone new gets used to the app with nobody there to teach them. No tour,
 * no video and no tips pointing at buttons: four short jobs on their own business, each one worth doing anyway, one at a
 * time. A job is finished by its having been done, never by a screen having been seen, and whether or not it was started
 * from here.
 *
 *   why    open a name on one of their lists      every name opens, and shows what it stands on
 *   gap    say the next thing they do by hand     how anything new gets built
 *   look   look a customer up                     one search over the whole business
 *   note   write down what no file says           Hubris keeps what they tell it, where it belongs
 *
 *   introOf({ setup, id, can, lists, ready, customer })  -> { on, finished, done, total, now, jobs } or null
 *     id        whose introduction it is: each person has their own, so someone added next year gets it too
 *     can       the jobs this person's role may do (canOf)
 *     lists     the lists they see, kept or ready, each { name, total, rows: [{ who }], href, mine }
 *               (mine: false for one only ready, which is not yet theirs); the first with a name on it is used
 *     customer  { name, href } to look up and to write on; null where the role is not told who is biggest
 *     on        false once they put it away: only the menu's "How to use it" shows it then
 *   introAnswer(setup, id, asked, at)  -> { setup } to save, or { say }
 *     asked     { did: <job> } a job done, { do: "hide" } put away, { do: "again" } from the start
 *
 * Kept in the business's setup as setup.intro[id] = { did: { why: <when>, ... }, hidden: <when> }. Pure: no clock, no
 * storage, no network.
 */
export const JOBS = ["why", "gap", "look", "note"];
/** People whose place is remembered. Past it the one put away longest ago is forgotten, and only their place in this. */
export const MAX_PEOPLE = 60;

/** The jobs a seat may do (lib/access.js): saying a gap and writing a note are for whoever runs the business. */
export const canOf = (seat) => (!seat || seat.full ? JOBS : ["why", "look"]);

const own = (o, k) => (o && typeof o === "object" && Object.hasOwn(o, k) ? o[k] : null);

export function introOf({ setup = {}, id = null, can = JOBS, lists = [], customer = null } = {}) {
  if (!id) return null;
  const mine = own(setup.intro, id) ?? {}, did = mine.did ?? {};
  const list = lists.find((l) => l?.total > 0 && l.rows?.[0]?.who) ?? null, first = list?.rows[0].who;
  const all = {
    why: list && {
      title: `See why ${first} is on ${list.mine === false ? "a list ready for you" : "your list"}`, was: "You opened a name on a list",
      says: `${list.name} has ${list.total.toLocaleString("en-US")} on it today. Open one and look at what it stands on.`,
      go: "Open the list", next: "open a list", href: list.href, on: "Press any name in the list.",
      learned: "Every name opens like that, on every list. Its own page shows the orders behind it.",
    },
    gap: {
      title: "Say the next thing you do by hand", was: "You said something you do by hand",
      says: "The spreadsheet only you understand. The list you go through every Monday. Say it in your own words and Hubris builds what your files can answer.",
      go: "Say it", next: "ask for something new", href: "#built", on: "Write it in the box the way you would say it out loud, then press Tell Hubris.",
      learned: "That is how you get anything new here. Say one any day, in Built.",
    },
    look: {
      title: customer ? `Look up ${customer.name}` : "Look up a customer", was: "You looked something up",
      says: "Before you call a customer, type their name. An item, a supplier or an order number works the same way.",
      go: "Open the search", next: "look someone up", href: "#business", on: customer ? `Type ${customer.name}, or anyone else, and press Search.` : "Type a customer's name and press Search.",
      learned: "One box searches the whole business. It is at the top of every page of your map.",
    },
    note: customer && {
      title: `Write down something only you know about ${customer.name}`, was: "You wrote down something only you knew",
      says: "Who to ask for. What they said about the last price rise. No file has it, so it leaves when you do.",
      go: "Write a note", next: "write a note", href: customer.href, on: "Type it under Add note and press Keep.",
      learned: "It stays on their page, and the search brings it back in your words.",
    },
  };
  const jobs = JOBS.filter((k) => can.includes(k) && all[k]).map((key) => ({ key, ...all[key], done: Boolean(own(did, key)) }));
  if (!jobs.length) return null;
  const done = jobs.filter((j) => j.done).length;
  return { on: !mine.hidden, finished: done === jobs.length, done, total: jobs.length, now: jobs.find((j) => !j.done)?.key ?? null, jobs };
}

/** The same introduction with one more job done, for the page to show before the server has answered. */
export function withDone(intro, key) {
  const jobs = intro.jobs.map((j) => (j.key === key ? { ...j, done: true } : j)), done = jobs.filter((j) => j.done).length;
  return { ...intro, jobs, done, finished: done === jobs.length, now: jobs.find((j) => !j.done)?.key ?? null };
}

export function introAnswer(setup = {}, id, asked, at) {
  if (!id) return { say: "Not here." };
  const intro = setup.intro && typeof setup.intro === "object" ? setup.intro : {}, mine = own(intro, id) ?? {};
  let next;
  if (JOBS.includes(asked?.did)) next = own(mine.did, asked.did) ? mine : { ...mine, did: { ...(mine.did ?? {}), [asked.did]: at } };
  else if (asked?.do === "hide") next = { ...mine, hidden: at };
  else if (asked?.do === "again") next = { did: {} };
  else return { say: "Not here." };
  const others = Object.entries(intro).filter(([k]) => k !== id);
  // room for this one: whoever put theirs away longest ago goes first, then whoever is oldest here
  if (others.length >= MAX_PEOPLE) others.sort((a, b) => String(b[1]?.hidden ?? "9").localeCompare(String(a[1]?.hidden ?? "9")));
  return { setup: { ...setup, intro: { ...Object.fromEntries(others.slice(0, MAX_PEOPLE - 1)), [id]: next } } };
}
