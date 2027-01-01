/**
 * A property's id as its heading was written: "what_we_re_building" is "what we're building", not "what we re building".
 * An id keeps letters and numbers alone (lib/ontology.js), so the mark is put back only in the words it is always left out of.
 *
 *   spelled(id)     -> words, the unit it ends in left as it is
 * Pure.
 */
const SHORT = /\b(i|you|he|she|it|we|they|who|what|that|there|here|where|how|let) (re|s|ll|ve|m)\b/gi;
const NOT = /\b(don|won|can|isn|aren|doesn|didn|hasn|haven|hadn|wasn|weren|shouldn|couldn|wouldn) t\b/gi;
const WHOSE = /\b(customer|client|buyer|supplier|vendor|maker|owner|driver|builder|manufacturer|men|women|children) s (?=\p{L})/giu;
/** "Rec'd" and "Req'd" at the head of a column: the d is the end of the word, not a grade. */
const DONE = /\b(rec|recv|req|ret|ord|sched|del) d\b/gi;
export const spelled = (id) => String(id).replace(/_/g, " ").replace(SHORT, "$1'$2").replace(NOT, "$1't").replace(WHOSE, "$1's ").replace(DONE, "$1'd");
