/**
 * Hubris's state, said beside its mark in the owner app's top bar (docs/build/FDE.md, "What the signed-in screen
 * shows", 2026-12-18; the plan "Hubris: what the system looks like", The shape). One of:
 *
 *   reading   a file is being read                "Reading your invoices: 4,210 lines."
 *   waiting   moves wait for a yes, or a file      "3 wait for your yes. Acme Foods first."
 *             needs sending again
 *   acting    moves go ahead inside the house      "One move goes ahead unless you stop it."
 *             rules unless the owner stops them
 *             or the owner's lists have names      "Lists are ready in Built."
 *   quiet     nothing needs anyone                 "Nothing needs you right now."
 *
 * The fifth state the plan draws, measured (a move's days are up and it is graded), waits for the moment a grade
 * lands to be kept, so it is not said here yet. The words are the view's own: account names come from the owner's
 * files, nothing is guessed, and only ink and the one blue draw it (lib/owner_page.js topBar), so no state is told by
 * colour alone.
 *
 *   hubrisState(view) -> { key, count, words }   count is the number on the ring while moves wait, else 0
 */
export function hubrisState(view) {
  const say = (key, words, count = 0) => ({ key, count, words });
  if (!view || view.state === "setup") return say("quiet", "Hubris is on.");
  if (view.state === "loading") return say("reading", view.line || "Reading your file.");
  if (view.state === "broken") return say("waiting", "A file needs sending again.");
  const all = view.calls?.coming ?? [];
  // in the order Today shows them: an account that stopped buying an item first, then the rest
  const yes = [...all.filter((m) => m.needsYes && m.lead), ...all.filter((m) => m.needsYes && !m.lead)];
  if (yes.length) {
    const first = yes[0].who ? ` ${yes[0].who} first.` : "";
    return say("waiting", `${yes.length} wait${yes.length === 1 ? "s" : ""} for your yes.${first}`, yes.length);
  }
  const going = all.filter((m) => !m.needsYes).length;
  if (going) return say("acting", going === 1 ? "One move goes ahead unless you stop it." : `${going} moves go ahead unless you stop them.`);
  if (view.state === "stale") return say("waiting", "A newer file would help.");
  if (view.state === "empty") return say("quiet", "Waiting for your first file.");
  // the owner's own lists, as Today's sentence names them (lib/owner.js todayLine): Hubris makes no move of its own
  const due = (view.own?.due ?? []).filter((w) => w.total > 0).length;
  if (due) return say("waiting", due === 1 ? "One of your lists has names today." : `${due} of your lists have names today.`);
  const ready = view.yours?.proposed?.length ?? 0;
  if (ready && !(view.yours?.lists ?? []).length) return say("waiting", ready === 1 ? "A list is ready in Built." : "Lists are ready in Built.");
  return say("quiet", "Nothing needs you right now.");
}
