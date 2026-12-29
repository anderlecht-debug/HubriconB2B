/**
 * Hubris's state, said beside its mark in the owner app's top bar (docs/build/FDE.md, "What the signed-in screen
 * shows", 2026-12-18; the plan "Hubris: what the system looks like", The shape). One of:
 *
 *   reading   a file is being read                "Reading your invoices: 4,210 lines."
 *   waiting   a file needs sending again, the      "One of your lists has names today."
 *             owner's lists have names, a list is
 *             ready to keep, or something waits
 *             for a yes                            "Lists are ready in Build."
 *   quiet     nothing needs anyone                 "Nothing needs you right now."
 *
 * The words are the view's own: nothing is guessed, and only ink and the one blue draw it (lib/owner_page.js topBar),
 * so no state is told by colour alone.
 *
 *   hubrisState(view) -> { key, words }
 *   nothingOpen(view) -> the sentence where Today has no row to show
 */
export function hubrisState(view) {
  const say = (key, words) => ({ key, words });
  if (!view || view.state === "setup") return say("quiet", "Hubris is on.");
  if (view.state === "loading") return say("reading", view.line || "Reading your file.");
  if (view.state === "broken") return say("waiting", "A file needs sending again.");
  if (view.state === "stale") return say("waiting", "A newer file would help.");
  if (view.state === "empty") return say("quiet", "Waiting for your first file.");
  // the owner's own lists, as Today's sentence names them (lib/owner.js todayLine): Hubris makes no move of its own
  const due = (view.own?.due ?? []).filter((w) => w.total > 0).length;
  if (due) return say("waiting", due === 1 ? "One of your lists has names today." : `${due} of your lists have names today.`);
  const held = (view.own?.due ?? []).filter((w) => w.held).length;
  if (held) return say("waiting", held === 1 ? "One of your lists couldn't be worked out today." : `${held} of your lists couldn't be worked out today.`);
  const first = view.first?.total ?? 0;
  if (first) return say("waiting", first === 1 ? "One thing in your files needs a look." : `${first} things in your files need a look.`);
  // somebody on staff: what is open on their own Today
  const open = view.seat?.map ? (view.gaps?.length ?? 0) + (view.moreGaps ?? 0) : 0;
  if (open) return say("waiting", open === 1 ? "One thing needs a look." : `${open} things need a look.`);
  const ready = view.yours?.proposed?.length ?? 0;
  if (ready && !(view.yours?.lists ?? []).length) return say("waiting", ready === 1 ? "A list is ready in Build." : "Lists are ready in Build.");
  const needs = view.needs?.total ?? 0;
  if (needs) return say("waiting", needs === 1 ? "One thing waits for your yes." : `${needs} things wait for your yes.`);
  if (view.buying?.state === "orders") return say("waiting", view.buying.bare ? "Some items are running low." : "This week's orders are ready.");
  const on = onTheirs(view);
  if (on.length) return say("waiting", on.length === 1 ? `${on[0].name} has ${on[0].n}.` : `${on.length} of your lists have something on them.`);
  return say("quiet", QUIET);
}
const QUIET = "Nothing needs you right now.";
/** The same, on the Today of somebody on their people. */
export const STAFF_QUIET = "Nothing is waiting on you today.";
/** Their own lists and software with something on them now, whatever day each is due on Today: [{ name, n }]. */
const onTheirs = (view) => [...(view?.lists ?? []).map((l) => ({ name: l.name, n: l.left })), ...(view?.software?.on ?? []).map((a) => ({ name: a.name, n: a.needs }))].filter((x) => x.n > 0);
/** Under Open with no row in it: never "nothing needs you" beside a list of theirs with something on it. */
export function nothingOpen(view) {
  const on = onTheirs(view);
  const line = view?.line ?? QUIET;
  if (![QUIET, STAFF_QUIET].includes(line) || !on.length) return line;
  return `${line === QUIET ? "Nothing else in your files needs you right now." : "Nothing else is waiting on you today."} ${on.length === 1 ? `${on[0].name} has ${on[0].n} on it.` : `${on.length} of your lists have something on them.`}`;
}
