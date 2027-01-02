/**
 * /api/owner: the owner app's one door (docs/history/SPEC.md section 10, task 7a). Since 2026-12-19 the owner
 * signs in with Hubricon's own sign-in (passkeys, lib/sign_in_server.js) and the browser carries the session as a
 * cookie scripts cannot read; a Supabase session's token (the magic link before it) is still taken as a Bearer. /portal, the client
 * page it replaced, leads here (vercel.json; the old page is archive/portal-2026-12-04.html).
 *
 *   GET                                   the session cookie, or Authorization: Bearer <a Supabase session token>
 *     200 { view }   Home for the owner's own business (lib/owner.js ownerView)
 *   GET ?account=<name>                   the same, with view.account: that account's page (task 7d)
 *   GET ?plan=1                           Settings' YOUR PLAN (task 7f): 200 { plan } (null: no card on file)
 *   GET ?business=thing=..&key=..&q=..    Your business (lib/owner_business.js): 200 { html }, one screen of the map;
 *                                         with doc=.. a document filled from it (lib/document.js); with price=5&cost=3
 *                                         a change tried on that thing, nothing kept (lib/what_if.js); with file=1
 *                                         the screen as a spreadsheet, every row (lib/get_out.js): 200 the file's bytes,
 *                                         its name in content-disposition and how many parts it comes in in x-parts
 *                                         (file=2 is the second); 404 or 422 { say } none to give
 *   POST { report: { do, lists, day } }   the weekly report (lib/weekly_report.js): do "save" keeps which lists go in it
 *                                         and its weekday (1 Monday to 7 Sunday), "stop" ends it: 200 { html, said }, its
 *                                         page; 422 { say }. Logged as report_set and report_stopped
 *   POST { names: { set: { [name]: "sold" | "fee" | "off" | "deposit" }, on } }   what the names on their invoices are: 200 { html, said, view }
 *   POST { join: { key, yes } }           the owner's yes or no to a join the map offers: 200 { html, said }
 *                                         with today: true, Today's view too (its card, lib/owner_needs.js)
 *   POST { draft: { id, do } }            what became of a draft the owner's own AI kept: "sent" (by them) or "dropped";
 *                                         nothing is sent here: 200 { view, said }; 404 { say, view } not waiting any more
 *   POST { act: { name, kind, key, args } }  an action on one thing (lib/ontology.js ACTIONS), checked and kept in setup,
 *                                         logged as action_taken: 200 { html, said, at }, the thing's page again and its
 *                                         address; 400 { say }. On a kind of the business's own: "add", "change", "take_out", "put_back"
 *   POST { paperwork: { do: "make", doc, .. } }  pages for the rows ticked (lib/owner_paperwork.js), kept as made and logged as
 *                                         paperwork_made: 200 { said, go }, their page to print; { do: "back", n } a purchase
 *                                         order never sent, taken back: 200 { html, said }; 400 or 409 { say }
 *   POST { paper: { do: "send", pages } }  papers (docs/build/PAPER.md): pages [{ name, data (base64) }] of a PDF, photos or a
 *     200 { html, said, sent }             saved email, copied out by the AI inside the business's monthly limit, checked
 *                                         here, and kept in setup, logged as paper_read. 422, 413, 503 { say }
 *   POST { paper: { do, n, fix, name } }  "fix", "keep", "drop", "reopen" or "apart" one paper, or "forget" a name
 *                                         (lib/owner_papers.js): 200 { html, said }, the Papers screen again; 422 { say }
 *   POST { quote: { do, customer, date, lines } }  a quote being written (lib/quote.js): do "price" fills the prices left
 *                                         empty, 200 { html, said }, the form again; do "keep" keeps it in setup once each
 *                                         price has been seen, logged as action_taken: 200 { said, go }, its page to print
 *   POST { sheet: { do, kind, name, sheets, which, picks, change, maybe, seal, at } }  a kind of the business's own filled from a sheet
 *                                         (lib/own_sheet.js; sheets: [{ name, text }], which: the one to read): do "look" 200 { sheet }, what would be kept, nothing kept; "keep"
 *                                         200 { html, said }, or 409 { sheet, say } when the map moved since the look; "out"
 *                                         takes the last one back out. 422 { say }. Logged as sheet_kept and sheet_out
 *   POST { shape: { do, was, seal, form } }  a tool built or changed by hand (lib/shape.js): "look" draws it on their
 *                                        numbers and keeps nothing; "keep" or "copy" saves it, the version before kept
 *   POST { page: { do, id, seal, form } }  a page of several kept lists (lib/pages.js): "look" 200 { form, preview, say } keeps
 *                                         nothing; "keep" 200 { html, view, id, said }; "off" takes one out, "back" puts it back:
 *                                         200 { view, said }; 422 { say }. Logged as page_kept, page_off and page_back
 *   POST { rule: { do, id, seal, form, no, run } }  a rule the owner sets (lib/rule_book.js): "look" draws the form and what it
 *                                        would do on their files, nothing kept; "keep", "on", "off", "drop" or "undo" (one line,
 *                                        no, or one run) 200 { html, id, view, said }; 422 { say }. Logged as rule_kept,
 *                                        rule_switched, rule_dropped and rule_undone; what one does by itself, as rule_ran
 *   POST { define: { do, id, name, plural, means, rows, seal, drops, file, sheets, which, so_far } }  a kind of the business's own set up
 *                                         or changed (lib/own_kind.js): do "look" 200 { html, which, head }, read off a sheet, nothing kept; "keep"
 *                                         200 { html, said, thing, picks }, or 409 { ask, drops } where filled-in values would go out of sight;
 *                                         "off" takes one off the map and "back" puts it back. 422 { say }. Logged as kind_added,
 *                                         kind_changed, kind_off and kind_back
 *   POST { move: { kind, key, property, to, was, today } }   a card moved on a board or a calendar (lib/move.js), kept as
 *                                         the action it is and logged with what it was: 200 { said, undo }; 400 { say };
 *                                         409 { say } somebody moved it since the page was drawn, and nothing changed
 *   GET ?stamp=1                          200 { stamp }: which save of the files this is, so an open board or Today can tell that
 *                                         someone else moved something without the whole of it being drawn again. Every view says the one
 *                                         it was drawn from: view.stamp
 *   POST { changes: { kind, changes } }   many edits at once (lib/bulk_edit.js), all kept or none, logged as edits_kept:
 *                                         200 { said, undo }; 400 { say, wrong } what each one needs, nothing kept
 *   POST { work: { list, rows, set, at } }  who has each of those rows of a kept list, its state, due day and note
 *                                         (lib/work.js): rows [{ kind, key, at }], set { who, state, due, note }, at the
 *                                         screen to draw again: 200 { html, said }, or with today: true 200 { view, said };
 *                                         422 { say }; 409 { say } and the screen as it stands when someone else changed one
 *                                         first. Logged as work_set, never a note's words
 *   POST { proposal: { id, yes } }        the owner's yes or no to a change their own AI proposed (lib/owner_proposals.js):
 *                                         200 { html, said }, the map again; 404 { say } not waiting any more; 409 { say }
 *                                         the files have moved on and it can't be kept. today: true as for a join
 *   POST { memory: { do, .. } }           what Hubris remembers (lib/memory.js): do "note" { words }, "document"
 *                                         { name, text } or "forget" { id }: 200 { html, said }; 422 { say }. Logged by
 *                                         id, never by its words
 *   GET ?people=1                         Settings' YOUR PEOPLE (lib/people.js): 200 { people, log }: who may open this
 *                                         business and what each opened last (people: null before its migration)
 *   POST { people: { do: "add" | "change" | "remove", ... } }   the owner alone: 200 { people, said }
 *   GET ?push=1                           Settings' ALERTS (task 7g-2): 200 { key }, the VAPID public key
 *                                         a device subscribes with (null: push is not switched on)
 *   POST { push: { subscription, device } }   this device's alerts on: 200 { push: { on: true } }
 *   POST { push: { off: <endpoint> } }        this device's alerts off: 200 { push: { on: false } }
 *   POST { plan: { do: "card" } }         200 { url }: Stripe's page for a new card, back to /app#wiring
 *   POST { plan: { do: "pause" } }        200 { plan }: billing stops for a month, the tree stays
 *   POST { plan: { do: "cancel", why } }  200 { plan, said }: the one exit question's answer is kept for Hagen
 *   POST { own: { do: "drop", name } }    Built's "Take it out" (docs/build/OWN.md): the list of that name leaves the
 *     200 { view, said }                   owner's own and Today; its words are kept in the log. 404 { say } none by that name
 *   POST { own: { do: "keep", key } }     a view of a kind on their own map kept as a list (lib/board_views.js, key "view:..."), worked
 *     200 { view, said }                   out again here; kept in the log. 409 { say } a name kept, or Yours full. No list is offered by any other key
 *   POST { gap: { do: "say", words } }    what is missing, said in their own words (lib/owner_gaps.js): kept as said, in their setup, and its
 *     200 { view, give, open }             words go in the log. give: { id, title, words, can, on, done }, what the page hands to their own LLM
 *                                         (lib/built_page.js giveClaude). 422 { say } too short, too long, or the gaps full; 404 { say } before the first invoices
 *   POST { gap: { do: "build", id } }     "Build it" on a gap the map found (lib/gaps_now.js) or one they said: found again here by its id, kept
 *                                         in its own words, 200 { view?, give }; 404 { say } not on their files any more
 *   POST { gap: { do: "drop", id } }      one gap taken out: 200 { view, said }; 404 { say } none by that id
 *   POST { file: { name, text, picks } }  the same header; picks, the owner's answer to which column is which
 *     200 { view, read: { kind, lines, notes } }  notes: what was cleaned or left out. The file is kept and the agent runs on it at once; what its layout
 *                                         taught (lib/layouts.js) is kept in the book every client reads with
 *     422 { say, pick? }                   a file it cannot read, in Hubris's words; pick: { missing, headings, suggest,
 *                                         also, examples } when it only needs to be told which column is the customer,
 *                                         date, product or amount: what the values say (lib/columns.js), and for what
 *                                         they don't the AI's guess (lib/ai_columns.js), filled in for the owner to check
 *   POST { wait: { out: [id] } }          files that waited on an answer, left out: none was kept, so only the word of them goes. 200 { view, said }
 *   POST { drop: { do: "out" } }           the last pile back out, { do: "back", at } in again (lib/pile_door.js, lib/files_out.js). 403 { say } where
 *                                         somebody else sent it (lib/files_sent.js), as for take_out and a sheet; 200 has back: { drop: at } for Undo
 *   POST { take_out: { kind } }           the last file of a kind (invoices, bills, statement) taken back out of the history:
 *     200 { view, said }                   its lines go and what it changed says again what it said; 404 { say } none to take out
 *                                         with gone: true, the invoices the newest sales file left out are voided: they count for nothing
 *   POST { bank: { tools } }              setup's second panel (task 7b): the software the owner pays for
 *   POST { skip: "bank" }                 the panel left for later
 *   POST { open: true }                   "Open Today": setup is over once one sales file is in
 *     200 { view }                         422 { say } for a number out of range, or opening too early
 *   POST { mcp: { do: "key" } }           a key made by hand (no screen offers it): 200 { mcp: { link, url, code, said } }, shown
 *                                         once; one made by hand before stops
 *   POST { mcp: { do: "off" } }           every key turned off: 200 { mcp: { said } }
 *   POST { intro: { did | do } }          the introduction (lib/intro.js): 200 { ok }, this person's place in it kept
 *   GET ?live=1                           Settings' drop folder (lib/owner_live.js, docs/build/LIVE.md): { live: { list } },
 *                                         or { live: null } while live connections are switched off, and the app shows nothing
 *   POST { live: { do: "on", folder } }   200 { live, said, view }: the folder opened, its key sealed and kept, read from then on
 *     422 { say, field? }                 it can't be opened, and nothing is kept
 *   POST { live: { do: "quickbooks" } }    200 { go }: Intuit's page, where the owner says yes. Then, back on /app,
 *        { live: { do: "quickbooks_back", state, code, realmId } }   200 { live, said, view }: read from then on
 *   POST { live: { do: "look", database } }  200 { tables, ticket, note }: a database opened and looked through, nothing kept. Then
 *        { live: { do: "database", ticket, tables } }   200 { live, said, view }: the tables they said yes to, read from then on
 *   POST { live: { do: "off", id } }      200 { live, said }: its key deleted; what it brought stays. All of these the owner's alone
 *   POST { github: { do, .. } }            the code of their own software, kept in their own GitHub (lib/owner_github.js): "connect" 200 { go }, "back" and "pick" once
 *                                         they return, "save", "bring" and "off": 200 { github, said, .. }; 422 { say }. The owner's alone; 404 while it is off
 *   401 { say }  no session, or one that has expired      403 { say }  a session with no business
 *
 * Gone with the three rooms of 2026-12-12: the Ask box (the owner's own AI is the only place to ask, and no question is
 * logged here), the ordering page's switch, links and orders file, a pasted order, bookings, "Take this over" and the
 * cards' taps. Their requests answer 400 "Not here."
 *
 * A setup sitting (lib/sitting.js), 2026-12-04: for the first hours after a distributor's card is saved, the
 * card-saved page hands the owner straight into setup, so nobody leaves the Meet for their inbox.
 *   Authorization: Sitting <token>      setup and looking only: GET (Home, ?account=, ?plan=1, ?push=1) and
 *                                         POST file, take_out, bank, skip, map, open
 *     403 { say, signin: true }           anything else (a key, alerts, the plan, a download, a list taken out): it
 *                                         waits for the owner's own sign-in
 *   A body over about 1 MB comes squeezed, as content-type application/gzip (readBody): the same JSON, the same checks
 *     401 { say }                         a sitting that has ended, or whose business is no longer waiting
 *   503 { say }  not configured                            500 { say }  anything else
 *
 * The token names a user; the user's row in client_users (an owner) or business_people (someone the owner added) names
 * the business and what they may see. A request never names its own client, so nobody can ask for another's tree.
 *
 * People and access (docs/build/ACCESS.md): every request is held to its person's seat (lib/access.js mayAsk) before it
 * is answered, the map is drawn from what that seat may see, and each answer that shows the business leaves a line in
 * the access log: who, when, what, and what was held back.
 */
import { unsureOn } from "./counts_said.js";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";
import { handleArrival } from "./agent.js";
import { NoFiles, Stale, carefulStore, redoIfStale } from "./agent_store.js";
import { askFor, norm } from "./importer.js";
import { datedStore } from "./local_time.js";
import { readInvoices } from "./layouts.js";
import { billsFrom, importBills, namesSuppliers } from "./bill_import.js";
import { kindSaid, stillNeeds } from "./file_kind.js";
import { importReceivables, speaksTo } from "./receivables_import.js";
import { numberAsked, numberSay, numbersLeft, readCount, readOrders, withBalance, withColumns } from "./headings.js";
import { NO_FIGURE, answerOf, asSaid, cameBack, changed, clearNumber, columnsOf, headingsBy, judged, numberOfKind, readAlike, saidFor, surely, untried } from "./number_said.js";
import { twosSaid } from "./number_words.js";
import { idOf, waitMark, withWait, withoutWait } from "./waiting.js";
import { readStatement } from "./bank.js";
import { ownerView, readTools } from "./owner.js";
import { readPlan } from "./owner_wiring.js";
import { aiView, dropOwn } from "./owner_yours.js";
import { answerFor, standsAs } from "./built/requests.js";
import { missingOf } from "./onboarding.js";
import { isOnScreen, putBack } from "./argo.js";
import { movedTo, nameFollows } from "./list_name.js";
import { namesAnswer } from "./line_names.js";
import { sameList } from "./own.js";
import { mapShape, ontologyOf } from "./ontology.js";
import { softwareDoor } from "./software_door.js";
import { endOpenings, madeDoor } from "./built/door.js";
import { builtOnMap, heldIn } from "./built/on_map.js";
import { copiesOf } from "./built/held.js";
import { fileAfter } from "./built/file_after.js";
import { newerFiles } from "./built/newer_file.js";
import { mayShare } from "./built/alone.js";
import { mapFor as mapForPieces } from "./built/kept.js";
import { keepProposal } from "./own_propose.js";
import { gapNamed, requestOf } from "./gaps_now.js";
import { readGap, backGap, dropGap, gapBy, keepGap, outGap, sayGap, whose } from "./owner_gaps.js";
import { answered as withAnswer, asksList, draftLists, draftsOf, olderOf } from "./ai_draft.js";
import { buildAnswer } from "./build_answer.js";
import { hereNow } from "./ai_here.js";
import { DONE, daySaid, lastChange } from "./build_history.js";
import { buildAt, nearAt } from "./build_screen.js";
import { askColumns } from "./ai_columns.js";
import { Said, deliverQuietly, readSubscription } from "./owner_push.js";
import { vapidOf } from "./push.js";
import { cancelPlan } from "./checkout_routes.js";
import { PLAN, siteBase } from "./checkout.js";
import { PAID } from "./provision.js";
import { SITTING_SCHEME, mayInSitting, readSitting } from "./sitting.js";
import { seatSignedIn } from "./seat.js";
import { COOKIE, fromOurPage, sessionOf, supabaseSignInStore } from "./sign_in_server.js";
import { DATED_KINDS, lastFile } from "./last_file.js";
import { mcpAnswer } from "./owner_mcp.js";
import { askList } from "./ask.js";
import { NOT_YOURS, mayAsk, mayGive, seatOf } from "./access.js";
import { STAFF_MENU, staffView } from "./staff_today.js";
import { NOT_YOUR_FILE, addSent, mayTakeOut, outsOf, sentOf } from "./files_sent.js";
import { takeFileOut, takeSheetOut } from "./files_out.js";
import { OWNER_ID, release, workAnswer } from "./work.js";
import { localNow } from "./local_time.js";
import { pressAnswer } from "./today_press.js";
import { markOnce, onceOf, undoOf, wasKept } from "./once.js";
import { listPeople, logSeen, peopleAnswer, personOf, recentSeen, seenLately } from "./people.js";
import { movedBetween } from "./list_moves.js";
import { homeFor, WORTH } from "./home_kept.js";
import { liveAnswer, liveOn, liveShown, othersOn, uploadJoined } from "./owner_live.js";
import { githubAnswer, githubOn, githubShown, savedAfter } from "./owner_github.js";
import { quickbooksOn } from "./qbo.js";
import { addFile, backIn, fixesIn, takeOut, unsureAsk, voidGone } from "./file_history.js";
import { laidOut, movedBy, movedSaid } from "./files_kept.js";
import { introAnswer } from "./intro.js";
import { kindAnswer } from "./own_kind.js";
import { goneFor } from "./gone.js";
import { readersOf } from "./stands_on.js";
import { shapeAnswer } from "./shape.js";
import { groupAnswer } from "./shelf.js";
import { pageAnswer } from "./pages.js";
import { lookHtml, pagesView } from "./pages_page.js";
import { keepRules, ruleAnswer } from "./rule_book.js";
import { RULE_DRAW } from "./rule_page.js";
import { viewProposals } from "./board_views.js";
import { actAnswer, businessFile, businessHref, businessParams, businessScreen, joinAnswer, makeAnswer, mapFor, memoryAnswer, moveAnswer, ownSheetAnswer, proposalAnswer, quoteAnswer, sheetAnswer, stillWaiting } from "./owner_business.js";
import { addPapers, answerPaper, contextOf } from "./owner_papers.js";
import { readFor, setsOf } from "./paper_read.js";
import { NO_PAPERS, sentSaid } from "./paper_said.js";
import { reportAnswer } from "./weekly_report.js";
import { lastDay } from "./last_day.js";
import { asHeld } from "./one_supplier.js";
import { awaySaid, layoutOf, wholeAsk } from "./file_picture.js";
import { asked as openPairs, keptBills, knownDays, openBills, pairsHtml, pressed, settled, toldApart, withFound } from "./one_bill.js";
import { doubtPaid } from "./paid_day.js";
import { lastPassed, newestCounts, olderCount, startPassage } from "./passage.js";
import { aiPhrases, heardFrom, out } from "./ai_gate.js";
import { ourWords } from "./our_words.js";
import { namedIn, quoted } from "./worked_out.js";
import { linkAgain, namedOn } from "./pile_own.js";
import { onMap } from "./pile_keep.js";
import { KINDS_SAID, dropDoor, goesIn, isTheirWork } from "./pile_door.js";
import { keepPassage, mapBefore, movedAnswer, ontOf, readsOf, trailAnswer } from "./together.js";
import { streamed, wantsToWatch } from "./watched.js";
import { keepAnswer, noted, turnedOn, twice } from "./ai_yes.js";
import { arrivedOf, savedSay, sentId } from "./arrived.js";
import { keptOn, mixedSaid, nothingNew, replaced, setAsk, setAway, setOf } from "./whole_set.js";

export const OWNER_ENV = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];
/** Said the moment something is asked for: true of every ask, and nothing about the words themselves. */
const MAX_FILE_CHARS = 30_000_000;
/** The host refuses a request over 4.5 MB, so a large file comes squeezed, and what it unpacks to is counted as it unpacks. */
const MAX_SQUEEZED = 4_500_000, MAX_BODY = 45_000_000;
const PILE_TOO_BIG = "That is more than I take in one go. Send half of it, and then the rest.";
const TOO_BIG = "That file is larger than I take in one go. Send it as two files, each covering part of the dates.";
const NOT_OPENED = "I couldn't open that file. Try it again.";
const MAX_PAPER_CHARS = 4_300_000, MAX_PAGES = 20;
/** Why no paper was read, in the owner's words; what happened is in the log. */
const PAPER_SAY = {
  off: NO_PAPERS,
  limit: "I've read all the paper I can for you this month. It opens again on the 1st; an export from your software still reads today.",
  long: "That's longer than I take in one go. Send it in parts, about 20 pages at a time.",
  bad: "I can't make that file out. Print it to a new PDF, or send a photo of each page.",
  down: "I couldn't read that one just now. Try it again in a minute.",
};

/** The owner's own day as their browser says it, within a day of ours; ours where it says nothing. */
const dayAsked = (said, at) => (/^\d{4}-\d{2}-\d{2}$/.test(said ?? "") && Math.abs(Date.parse(`${said}T12:00:00Z`) - at.getTime()) < 2 * 86400000 ? said : at.toISOString().slice(0, 10));

/** The calendar day where the business is. */
const localDay = (setup, at) => localNow(at, setup?.time_zone ?? setup?.timezone ?? "America/Chicago").date;

const plainJson = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/**
 * What a POST says: { body }, or { say, status } when it can't be read. A browser squeezes a large one
 * (assets/owner-app.js api) and says so in its type. It is unpacked piece by piece and stopped at MAX_BODY, so a small
 * file made to unpack to gigabytes is never held; then it is the same body a plain one would be, held to the same checks.
 */
export async function readBody(request, { squeezed = MAX_SQUEEZED, unpacked = MAX_BODY } = {}) {
  const bad = { say: NOT_OPENED, status: 400 }, big = { say: TOO_BIG, status: 413 };
  if (!/^application\/gzip\b/i.test(request.headers.get("content-type") ?? "")) { try { return { body: await request.json() }; } catch { return bad; } }
  if (Number(request.headers.get("content-length")) > squeezed) return big;
  if (!request.body) return bad;
  let sent = 0, size = 0, text = "", over = false;
  const count = async function* (from) { for await (const part of from) { if ((sent += part.length) > squeezed) { over = true; throw new Error("too much sent"); } yield part; } };
  const out = createGunzip(), words = new TextDecoder("utf-8", { fatal: true });
  const fed = pipeline(count(request.body), out).catch((err) => err);
  try {
    for await (const part of out) {
      if ((size += part.length) > unpacked) { over = true; break; }   // leaving the loop stops the unpacking
      text += words.decode(part, { stream: true });
    }
    const err = await fed;
    if (over) return big;
    if (err) return bad;
    return { body: JSON.parse(text + words.decode()) };
  } catch { await fed; return over ? big : bad; }
}

/** Which business this session's owner may see: { clientId, owner } or null. */
export async function ownerOf(db, token) {
  if (!token) return null;
  const { data, error } = await db.auth.getUser(token);
  const user = data?.user;
  if (error || !user?.id) return null;
  return ownerOfUser(db, user);
}

/**
 * The owner signed in with Hubricon's own sign-in (lib/sign_in_server.js): the session cookie names a person, and their
 * seat names the business, exactly as a Bearer session's user does above.
 */
export async function ownerOfSession(db, signIn, request, at = new Date()) {
  const s = await sessionOf(signIn, request, at);
  if (!s) return null;
  const { data, error } = await db.auth.admin.getUserById(s.userId);
  if (error || !data?.user?.id) return null;
  return ownerOfUser(db, data.user);
}

async function ownerOfUser(db, user) {
  const links = (await db.from("client_users").select("client_id").eq("user_id", user.id)).data ?? [];
  // an owner's seat first; else the seat an owner gave them, read afresh on every request, so a change or a removal holds
  // from the next thing they open
  const person = links.length ? null : await personOf(db, user.id);
  if (!links.length && !person) return { clientId: null };
  const clientId = person?.client_id ?? links[0].client_id;
  const seat = seatOf(person ?? { role: "owner" });
  const client = (await db.from("clients").select("company_name, contact_name").eq("id", clientId).maybeSingle()).data ?? {};
  const name = person ? person.name : client.contact_name;
  return { clientId, userId: user.id, email: user.email ?? person?.email ?? null, seat, owner: { business: client.company_name ?? "", seat, id: person?.id ?? OWNER_ID, userId: user.id, name: String(name ?? "").trim().split(/\s+/)[0] || null} };
}

const SITTING = new RegExp(`^${SITTING_SCHEME}\\s+`, "i");
export const SITTING_OVER = "That sitting has ended. Sign in and your business is here.";
export const SIGN_IN_FIRST = "That one needs your sign-in. Sign in with your passkey, or get a code by email. Nothing here has changed.";

/**
 * Which business a setup sitting may see (lib/sitting.js): the one its card page made, while the token is good,
 * the business is a paying card client, and its owner has not signed in. The owner's first
 * sign-in ends the sitting on every device (lib/seat.js): from there the emailed link is the way in, and whoever
 * saved the card has none. It names no user: { clientId, owner, sitting: true }.
 * A read that fails throws: the route answers 500, and the browser keeps a token that may still be good.
 */
export async function sitterOf(db, env, token, now = new Date()) {
  const sat = readSitting(env.CHECKOUT_TOKEN_SECRET, token, { now });
  if (!sat) return null;
  const { data: client, error } = await db.from("clients").select("id, plan, status, company_name, contact_name").eq("id", sat.clientId).maybeSingle();
  if (error) throw new Error(`reading a sitting's client: ${error.message}`);
  if (!client || client.plan !== PLAN || client.status !== PAID) return null;
  if (await seatSignedIn(db, client.id)) return null;
  return { clientId: client.id, email: null, sitting: true, seat: seatOf({ role: "owner" }), owner: { business: client.company_name ?? "", name: String(client.contact_name ?? "").trim().split(/\s+/)[0] || null} };
}

/** What an owner does that turns a live connection on, and so may bring their first rows. */
const BRINGS = new Set(["on", "quickbooks_back", "database"]);
const BANK_WORD = /desc|payee|memo|detail|narrat|debit|credit|withdraw|deposit|balance|posted|posting|check|cheque|transaction|reference|bank/i;

/** How a file was read, for the picture of what it changed (lib/passage.js): never a value, only its headings and counts. */
const readOf = (x) => ({ headings: x.headings ?? [], saw: x.saw ?? x.rows.length, left: x.left ?? 0, spelled: x.spelled ?? [] });

/**
 * A file as one of the kinds Hubris reads, or the one thing Hubris needs to read it: the three the agent reads, the
 * stock count and the purchase orders the stock reading adds (lib/stock.js), and what the customers owe
 * (lib/receivables_import.js), which puts due and paid dates onto the invoices. A purchase order carries no amount
 * and a stock count no amount and no customer, so neither is ever taken for invoices or bills.
 */
export function readAnyFile(text, how = {}) {
  const got = asKind(text, how);
  // what stands under every column that may be the number is kept on its lines, so each can be judged over every file sent
  if (!numberOfKind(got.kind)) return got;
  const all = withBalance(text, withColumns(text, got.kind, got, clearNumber)), said = saidFor(how.numbers, got.kind);
  return { ...all, rows: asSaid(all.rows, got.kind, said) };
}
/** The order a file's dates are in, and where nothing settled it, one of them read each way. */
const dated = (x) => ({ ...(x.twoWays ? { twoWays: x.twoWays } : {}), ...(x.order ? { order: x.order } : {}) });
const billsAs = (x) => ({ kind: "bills", rows: x.rows, read: readOf(x), notes: x.notes, number: x.number, ...dated(x) });
function asKind(text, { book = null, picks = null, client = null, numbers = null, days = null }) {
  // bills that also say where they were shipped, or whose books they are in, are never sales
  if (!picks?.who && namesSuppliers(text)) {
    const got = importBills(text, { picks, said: saidFor(numbers, "bills"), days });
    if (got.rows.length) return billsAs(got);
    if (got.values) return { kind: null, ask: got.ask };
  }
  // invoices are read with the layout book every client's files teach, and with the owner's answer where they gave one
  const inv = readInvoices(text, book, { picks, client, said: saidFor(numbers, "invoices"), saidBills: saidFor(numbers, "bills"), days });
  if (inv.rows.length) return { kind: "invoices", rows: inv.rows, read: readOf(inv), notes: inv.notes, learned: inv.learned, book: inv.book, number: inv.number, ...dated(inv) };
  // a report of purchases reads like one of sales, and is never taken for it
  if (inv.bought) return { kind: "bills", rows: billsFrom(inv.bought), notes: inv.notes, headings: inv.headings, number: inv.number, ...dated(inv) };
  if (inv.stop) return { kind: null, ask: inv.ask };
  const bills = importBills(text, { picks, said: saidFor(numbers, "bills"), days });
  if (bills.rows.length) return billsAs(bills);
  if (bills.values) return { kind: null, ask: bills.ask };
  const pos = readOrders(text, picks, saidFor(numbers, "purchase_orders"));
  if (pos.rows.length) return { kind: "purchase_orders", rows: pos.rows, read: readOf(pos), number: pos.number };
  const sheet = readCount(text);
  if (sheet.rows.length) return { kind: "stock_count", rows: sheet.rows, read: readOf(sheet) };
  // a stock count missing one thing is asked for that, not for a customer and an amount
  if (sheet.counts) return { kind: null, ask: sheet.missing[0] === "the day it was counted" ? "This looks like a stock count, with no day on it. Add a Date column with the day you counted, and send it again." : sheet.ask };
  // a product or a count under a name the importer knows, or a customer and a product, or a count and a price that make
  // the amount, under names never seen before: sales to ask about, not the list of what is owed or the bank statement
  // that any day, amount and words would pass for
  const placed = (inv.pick?.placed ?? []).some((h) => /item|product|sku|qty|quantity|units?\b/i.test(h));
  const sales = inv.pick && (placed || inv.pick.also.qty || String(inv.pick.missing) !== "who" && ["who", "what"].every((k) => !inv.pick.missing.includes(k) || inv.pick.suggest[k]));
  // what the customers owe: due dates and payments by invoice number, beside a sales report that has neither
  const owed = placed ? { rows: [] } : importReceivables(text);
  if (owed.rows.length) return { kind: "receivables", rows: owed.rows, read: readOf(owed) };
  // a file whose columns are named, by nothing a bank calls its own, is asked about before it is taken for a statement
  const named = (inv.pick?.headings.length ?? 0) >= 5 && !inv.pick.headings.some((h) => BANK_WORD.test(h));
  if (!sales && !named) try {
    const st = readStatement(text);
    if (st.rows.length && !kindSaid(text)) return { kind: "statement", rows: st.rows };
  } catch { /* not a statement either */ }
  const said = inv.values ? null : kindSaid(text);
  if (said) return { kind: null, ask: said };
  return { kind: null, ask: inv.ask ?? "I can't read this file yet. I need a date and an amount on each line.", ...(inv.pick ? { pick: inv.pick } : {}) };
}

/** The order the dates of the files kept so far were in, by kind: "day" or "month", and nothing where they came both ways. */
const ordersOf = (setup) => Object.fromEntries(Object.entries(setup?.day_order ?? {}).map(([kind, x]) => [kind, x.is]));
/** What is kept of it: a file the other way round leaves no one order for the next to go by. was: what it was before this file, for taking it out. */
function orderKept(had, order, name) {
  const is = had && had.is !== order ? "both" : order;
  return had?.is === is ? had : { is, name: String(name ?? "").slice(0, 200), ...(had ? { was: { is: had.is, name: had.name } } : {}) };
}
/** The setup's orders with a file taken back out: what it alone had settled goes with it. */
function orderBack(orders, kind, gone, first) {
  const x = orders?.[kind];
  if (!x || (!first && x.name !== gone.name)) return {};
  const { [kind]: _out, ...others } = orders;
  return { day_order: !first && x.was ? { ...others, [kind]: x.was } : others };
}

/** Two kinds of file go by another name in what was kept (lib/agent_store.js). */
const FILE_OF = { stock_count: "sheet", purchase_orders: "pos" };
/** The lines of one kind as they were sent: a paper's lines (lib/paper_rows.js) are laid beside them at each read and never kept with them. */
const rowsOf = (inputs, kind) => ({ invoices: inputs?.rows, bills: inputs?.bills, statement: inputs?.statement, stock_count: inputs?.sheet, purchase_orders: inputs?.pos, receivables: inputs?.owed })[kind]?.filter((r) => !r.paper && !r.made);

/** What a file with column names never seen before is met with: what Hubris made of it, for the owner to check. */
function pickSay({ missing, suggest }) {
  const found = missing.filter((k) => suggest?.[k]).length;
  if (!found) return `${askFor(missing)} Tell me which column holds each.`;
  return `This file names its columns in a way I haven't seen. ${found === missing.length ? "Here is how I read them. Check each one, then read the file." : "I filled in the ones I could tell. Check those, choose the rest, then read the file."}`;
}

/** The client's files, or null with whatever setup they have given so far. */
async function filesOf(store, clientId) {
  try { const inputs = await store.inputs(clientId); return { inputs, setup: inputs.setup ?? {} }; } catch (err) {
    if (!(err instanceof NoFiles)) throw err;
    return { inputs: null, setup: err.setup ?? {} };
  }
}

/** Whether software their Claude writes is there for this person at all: nobody's while it is off, and the owner's alone until it may be shared (lib/built/live.js). */
const opensMade = (built, seat) => Boolean(built) && (seat.role === "owner" || mayShare(built.store));
const paramsOf = (address, made) => { const p = businessParams(address); if (!made) { delete p.piece; delete p.draft; } return p; };


/** The demo's answers carried to this business, or null: a read that fails never stops the app (the lists fall back to the top items). */
const heardOf = async (store, clientId) => { try { return (await store.discovery?.(clientId)) ?? null; } catch { return null; } };

/** The changes the owner's own AI proposed, waiting for their yes (lib/owner_proposals.js): theirs alone to see and answer. */
const waitingOf = async (store, clientId, inputs, seat = null) => (seat && seat.role !== "owner" ? [] : stillWaiting((await store.proposals?.(clientId)) ?? [], inputs));

/** What their own software keeps now, whoever is looking, or nothing where none is written here (lib/built/on_map.js heldIn). */
const heldOf = async (owner) => (owner?.keeps ? owner.keeps().catch((err) => { console.error(`owner: what their software keeps not read: ${err?.message ?? err}`); return []; }) : []);
/** What Home reads beside the files. basis: what is known of them before they are read (lib/home_kept.js), or null to read them first. */
async function besideFiles(store, clientId, owner, now, basis = null) {
  const { zone, told } = basis ?? await filesOf(store, clientId).then(({ setup }) => ({ zone: setup.time_zone ?? setup.timezone ?? "America/Chicago", told: Boolean(setup.discovery) }));
  const mine = !owner.seat || owner.seat.role === "owner";
  const [log, llm, proposals, carried, watched, drafts] = await Promise.all([store.recent(clientId, 50), store.llmState?.(clientId) ?? null,
    // the changes their own AI proposed, theirs alone to see and answer
    mine ? store.proposals?.(clientId) ?? [] : [],
    // what the owner told Hagen on the demo, carried to this business when its card was saved (lib/discovery_carry.js)
    told ? null : heardOf(store, clientId),
    // the last look at their lists (lib/own_watch.js): a read that fails only leaves the new names unmarked
    store.watched ? store.watched(clientId).catch(() => null) : null,
    // what their own AI kept for them (lib/mcp/drafts.js), theirs alone to see and answer, as its proposals are: a read
    // that fails shows none and stops nothing else
    mine && store.drafts ? store.drafts(clientId).catch((err) => { console.error(`owner: drafts not read: ${err?.message ?? err}`); return []; }) : []]);
  // what the software that is on keeps, so a list kept there is no gap (lib/by_hand.js). In no key where it keeps nothing
  const held = await heldOf(owner);
  return { log, llm, proposals, carried, watched, drafts, ...(held.length ? { held } : {}) };
}

/** What their LLM has written for the gaps on a screen (lib/built/requests.js), by the id each is kept under. */
const answersTo = (pieces, { gaps = [], said = [] } = {}, more = []) => {
  const ids = new Set(), asked = [...more, ...said, ...gaps.filter((g) => g.asked).map((g) => ({ id: g.asked, words: "" }))];
  return asked.flatMap((g) => { const p = ids.has(g.id) || !ids.add(g.id) ? null : answerFor(pieces, g); return p ? [{ ...p, gap: g.id }] : []; });
};

/** Which save of the files a screen is about to be drawn from, as ?stamp=1 says it: read first, so what is saved meanwhile is seen as newer. A read that fails only leaves the page unable to tell. */
const stampFor = async (store, clientId) => { try { return store.stampRead?.(clientId) ?? (await store.stamp?.(clientId)) ?? null; } catch (err) { console.error(`owner: which save this is not read: ${err?.message ?? err}`); return null; } };

/** The app's first screens for an owner or a manager: the kept ones where nothing has changed since (lib/home_kept.js), or worked out now. */
export async function viewFor(store, clientId, owner, now, account = null, opened = null) {
  const stamp = await stampFor(store, clientId), view = await viewOf(store, clientId, owner, now, account, opened);
  return stamp == null ? view : { ...view, stamp };
}
async function viewOf(store, clientId, owner, now, account, opened) {
  // our own private page asks with a store that reads the files each time: once is enough here
  if (!store.stampRead) { const plain = store, read = new Map(); store = { ...plain, inputs: (id, ...a) => read.get(id) ?? read.set(id, plain.inputs(id, ...a)).get(id) }; }
  const small = (basis) => besideFiles(store, clientId, owner, now, basis), make = (read) => viewMade(store, clientId, owner, now, account, read);
  // one account's page is asked for by name, and never kept
  // the pieces of software their own Claude wrote (lib/built/door.js), for the way to them: said beside the kept screen and never in it. None while that is off
  const mine = !owner.seat || owner.seat.role === "owner";
  const [view, made, own] = await Promise.all([account ? make(await small(null)).then((x) => x.view) : homeFor({ store, clientId, who: String(owner.userId ?? "owner"), owner, now, small, make, opened }),
    owner.made && mine ? owner.made().catch((err) => { console.error(`owner: their software not read: ${err?.message ?? err}`); return null; }) : null,
    mine ? store.llmState?.(clientId) ?? null : null]);
  // their own LLM's connection, for its button in the bar (lib/owner_page.js llmButton): the owner's alone, and asked beside the kept screen
  const seen = mine ? { ...view, ai: aiView(own, { now, ...(owner.setup?.time_zone ? { timeZone: owner.setup.time_zone } : {}) }) } : view;
  if (!mine) return theirRequests(seen, owner.opens ? await owner.opens().catch((err) => { console.error(`owner: what they may open not read: ${err?.message ?? err}`); return null; }) : null);
  if (!made) return seen;
  // what they asked for that their LLM has written since, whichever screen lists it (lib/built/requests.js)
  const { pieces } = made, answers = answersTo(pieces, view.path ?? view.missing, view.yours?.gaps?.list ?? []), written = standing(pieces, made.gone);
  return { ...seen, made: pieces.length, stands: standsAs(pieces), ...(written.length ? { pieces: written } : {}), ...(answers.length ? { answers } : {}) };
}
/** The pieces at work or waiting to be tried, each a row in Hubris whatever became of the words it was written for (lib/built_table.js). */
const standing = (pieces, gone = {}) => pieces.filter((p) => !p.taken_out_at && (p.on != null || p.draft != null)).map((p) => ({ id: p.id, name: p.name, does: p.does ?? "", on: p.on != null, ...(gone[p.id] ? { gone: gone[p.id] } : {}) }));
/**
 * What somebody on the team is shown of what was asked for: their own requests, never the owner's or each other's, which they can neither build, open
 * nor take out. One that is built is a way in where they may open it, and isn't shown where they can't, so it never reads as not built.
 * opens: { pieces, may: a Set of the ids they may open }, or null while no software is written here.
 */
function theirSaid(opens) {
  const { pieces = [], may = new Set() } = opens ?? {}, open = pieces.filter((p) => may.has(p.id)), found = new Map();
  return { open, answers: () => [...found.values()], keep: (list) => (list ?? []).filter((g) => { if (!g.mine) return false; const a = answerFor(open, g); if (a) found.set(g.id, { ...a, gap: g.id }); return a || !answerFor(pieces, g); }) };
}
function theirRequests(view, opens) {
  const t = theirSaid(opens), out = { ...view }, gaps = view.yours?.gaps;
  if (gaps) { const list = t.keep(gaps.list), { gaps: _, ...yours } = view.yours; out.yours = list.length ? { ...yours, gaps: { list, built: list.filter((g) => g.state === "built").length, total: list.length } } : yours; }
  for (const k of ["path", "missing"]) if (view[k]?.said) out[k] = { ...view[k], said: t.keep(view[k].said) };
  const answers = t.answers(), pieces = standing(t.open);
  return { ...out, ...(answers.length ? { answers } : {}), ...(pieces.length ? { pieces } : {}) };
}
/** The same for whoever is asking, someone in a role with a part of the business too. who: { clientId, userId, seat, owner } */
export async function homeOf(store, who, now, opened = null) {
  if (who.seat.role === "owner" || who.seat.full) return viewFor(store, who.clientId, who.owner, now, null, opened);
  const make = async () => { const { inputs, setup } = await filesOf(store, who.clientId); return { view: staffView(who, inputs, now), inputs, setup, zone: setup.time_zone ?? setup.timezone }; };
  return homeFor({ store, clientId: who.clientId, who: String(who.userId), owner: who.owner, now, small: async () => ({}), make, opened });
}
/** One person's Home made ready by the hourly pass (lib/home_kept.js readyHomes), as they would open it themselves. */
export const homeReady = ({ store, now = () => new Date() }) => async (clientId, who, { owner, seat }, opened) => {
  // someone the owner took off their list since has no Home to make ready
  if (seat && seat.role !== "owner" && store.people) { const people = await store.people(clientId); if (people && !people.some((p) => String(p.user_id) === String(who))) return null; }
  return homeOf(carefulStore(datedStore(store, now)), { clientId, userId: owner.userId ?? null, owner, seat: seat ?? seatOf({ role: "owner" }) }, now(), opened);
};

async function viewMade(store, clientId, owner, now, account, { log, llm, proposals, carried, watched, drafts, held = [] }) {
  const { inputs, setup } = await filesOf(store, clientId);
  const mine = !owner.seat || owner.seat.role === "owner", waiting = mine ? stillWaiting(proposals ?? [], inputs) : [];
  // the YOUR LLM root grows from the first question the owner's LLM asks with the key made in the app (a key alone is not a
  // connection), and goes when the key is turned off; the invented Henderson file carries its own
  const connections = [...(setup.connections ?? [])];
  if (llm?.since && !connections.some((c) => c.kind === "llm")) connections.push({ kind: "llm", since: llm.since.slice(0, 10) });
  const withLlm = { ...setup, connections };
  const view = ownerView({ inputs: inputs && { ...inputs, setup: inputs.setup && withLlm }, log, owner: { ...owner, setup: withLlm }, now, account, llm, discovery: setup.discovery ?? carried ?? null, watched, drafts, proposals: waiting, held });
  // the page given to them first on Today, and every page in Hubris (lib/pages.js)
  if (view.state !== "setup") view.pages = pagesView(inputs, { seat: owner.seat ?? seatOf({ role: "owner" }), me: { id: owner.id ?? OWNER_ID, name: owner.name ?? null }, href: businessHref });
  // what was taken out, by whom and when, and which of the last files this person may take out (lib/files_sent.js)
  const seat = owner.seat ?? seatOf({ role: "owner" }), me = owner.id ?? OWNER_ID, outs = outsOf(setup, { seat, me, day: localDay(setup, now), zone: setup.time_zone ?? setup.timezone });
  if (outs.length) view.files_out = outs;
  if (!mine) for (const x of [...Object.values(view.setup?.sent ?? {}), ...(view.since?.files ?? []), ...(view.wiring?.roots ?? []).map((r) => r.sent)]) if (x && !mayTakeOut(setup.last_files?.[x.kind]?.by, seat, me)) x.fixed = true;
  // the newest file followed on its way (lib/passage.js), for the way back to its picture
  const moved = lastPassed(log);
  // the last thing done to their software, on Argo's line in Hubris (lib/build_history.js)
  if (view.yours && (owner.seat?.full ?? true)) { const last = lastChange(log, (inputs?.own ?? []).map((l) => l?.name ?? ""), daySaid(setup.time_zone ?? setup.timezone)); if (last) view.yours.last = { ...last, said: namedIn(inputs?.own, last.name) }; }
  if (moved) { view.moved = moved; if (view.since) view.since.moved = moved.at; }
  // a manager's app is the owner's without the plan, the people and the AI's key (lib/owner_page.js reads view.seat)
  return { view: mine ? view : { ...view, seat: { role: owner.seat.role }, menu: STAFF_MENU }, inputs, setup, zone: setup.timezone };
}

/** What a request that was answered showed, for the access log; null for one that shows nothing of the business. */
function seenIn(request, body, seat, opened) {
  // what was changed, in the words the answer had for it: the same whatever door it came through
  if (opened.did) return { what: "did", kind: opened.did.kind ?? null, key: opened.did.says };
  if (request.method === "GET") {
    const q = new URL(request.url).searchParams;
    if (q.get("push") || q.get("live") || q.get("ai")) return null;
    if (q.get("plan")) return { what: "plan" };
    if (q.get("business") != null) {
      const p = businessParams(q.get("business"));
      // a file taken out of the app, or a list opened to print, is said as what it was
      const what = p.report ? "report" : p.tool ? "list" : p.thing;
      if (p.file) return { what: "download", kind: what, key: p.tool ?? null };
      if (p.report) return seat.full ? { what: "report" } : null;
      if (p.print) return opened.list ? { what: "print", kind: "list", key: p.tool } : null;
      // the form a quote is written on shows a customer, and prints nothing yet
      if (p.doc === "write_quote") return { what: "thing", kind: "customer", key: p.key };
      if (p.doc || p.batch) return { what: "print", kind: p.doc ?? p.batch, key: p.key ?? p.tool };
      // a seat the owner's own words are hidden from is shown none of them, so there is nothing to log
      if (p.told) return seat.full ? { what: "told" } : null;
      if (p.papers) return seat.full ? { what: "papers" } : null;
      if (p.moved) return { what: "map" };
      if (p.tool) return opened.list ? { what: "list", key: p.tool } : null;
      if (p.build) return opened.list ? { what: "list", key: p.build.startsWith("gap:") ? null : p.build } : null;
      if (p.page) return opened.page ? { what: "page", key: opened.page } : null;
      if (p.pages) return seat.full ? { what: "page" } : null;
      if (p.shape) return !seat.full ? null : p.shape !== true ? { what: "list", key: p.shape } : p.on ? { what: "kind", kind: p.on } : { what: "map" };
      if (p.rule) return seat.full ? { what: "rules" } : null;
      return p.q ? { what: "search", key: p.q } : p.thing ? { what: p.key ? "thing" : "kind", kind: p.thing, key: p.key } : { what: "map" };
    }
    // in the order they are answered: asked for together with a screen, it is the screen that is opened
    if (q.get("stamp") || q.get("people")) return null;
    return q.get("account") ? { what: "thing", kind: "customer", key: q.get("account") } : { what: "today" };
  }
  const act = body?.act ?? body?.move;
  if (act && typeof act === "object") return { what: "act", kind: String(act.kind ?? ""), key: act.key ?? null };
  // pricing a line shows what this customer pays, whether or not the quote is kept
  if (body?.quote && typeof body.quote === "object") return { what: "act", kind: "customer", key: typeof body.quote.customer === "string" ? body.quote.customer : null };
  if (body?.press && typeof body.press === "object") return { what: "act", kind: "gap", key: typeof body.press.gap === "string" ? body.press.gap : null };
  if (body?.work && typeof body.work === "object") return { what: "work", key: String(body.work.list ?? "") };
  if (body?.changes && typeof body.changes === "object") return { what: "changes", kind: String(body.changes.kind ?? "") };
  // a spreadsheet off the screen of software their own Claude wrote (lib/built/file.js)
  if (body?.made && typeof body.made === "object") return opened.file ? { what: "download", kind: "software", key: opened.file } : null;
  // a tool built by hand: what was kept is said once, never each look at it while it was made
  if (body?.shape && typeof body.shape === "object") return ["keep", "copy", "group"].includes(body.shape.do) ? { what: "own" } : null;
  if (body?.build && typeof body.build === "object") return body.build.do === "say" ? null : { what: "own" };
  if (body?.page && typeof body.page === "object") return ["keep", "off", "back"].includes(body.page.do) ? { what: "pages" } : null;
  if (body?.rule && typeof body.rule === "object") return body.rule.do === "look" ? null : { what: "rule" };
  if (body?.paperwork && typeof body.paperwork === "object") return { what: "print", kind: String(body.paperwork.doc ?? "purchase_order").slice(0, 40), key: null };
  const what = ["file", "drop", "wait", "number", "pair", "sale", "take_out", "own", "gap", "join", "names", "memory", "paper", "proposal", "draft", "live", "report"].find((k) => body?.[k]);
  return what ? { what } : null;
}

/**
 * One of setup's answers (section 10.1), merged into what the owner gave before and kept as the
 * client's setup. Returns null when the body holds no setup answer, or { say } when it cannot be kept.
 */
async function setupAnswer(store, clientId, owner, body, at) {
  if (!body || !("bank" in body || "skip" in body || "open" in body)) return null;
  const { inputs, setup } = await filesOf(store, clientId);
  const next = { ...setup, business: setup.business ?? owner.business ?? "", steps: { ...(setup.steps ?? {}) } };
  const stamp = at.toISOString();
  if (body.bank) {
    const tools = readTools(body.bank.tools ?? "");
    next.tools = tools;
    next.steps.bank_at = stamp;
  } else if (body.skip === "bank") {
    next.steps[`${body.skip}_skipped_at`] = stamp;
  } else if (body.open) {
    if (!inputs?.rows?.length) return { say: "Send your invoice export first, then Today opens." };
    next.steps.opened_at = stamp;
  } else {
    return { say: "Not here." };
  }
  await store.putInput(clientId, "setup", { rows: next, at: stamp });
  return { ok: true };
}

/**
 * Papers: sent ones copied out (lib/paper_read.js) and checked, or the owner's answer to one that did not add up. The
 * setup is read again after the copying, which takes a while, so nothing kept meanwhile is written over.
 */
async function paperAnswer({ db, store, who, asked, makeAnthropic, readOnce, now }) {
  const { clientId, owner } = who, today = now().toISOString().slice(0, 10);
  const files = await filesOf(store, clientId), ctxOf = (f) => contextOf(f.inputs, f.setup, { business: owner.business ?? "", today });
  let r, before = files;
  if (asked.do === "send") {
    const pages = Array.isArray(asked.pages) ? asked.pages.slice(0, MAX_PAGES + 1) : [];
    if (!pages.length || pages.some((p) => typeof p?.data !== "string" || !p.data)) return { status: 422, body: { say: "That file is empty." } };
    if (pages.length > MAX_PAGES) return { status: 413, body: { say: `Send ${MAX_PAGES} photos at a time, the pages of one paper together.` } };
    if (pages.reduce((s, p) => s + p.data.length, 0) > MAX_PAPER_CHARS) return { status: 413, body: { say: "That's larger than I take in one go, which is 3 MB. Send fewer pages at a time." } };
    if (!makeAnthropic) return { status: 503, body: { say: PAPER_SAY.off } };
    const got = setsOf(pages);
    if (got.say) return { status: 422, body: { say: got.say } };
    const read = await readOnce({ db, clientId, sets: got.sets, ctx: ctxOf(files), makeAnthropic, now: now() });
    if (read.state !== "read") {
      await store.log({ client_id: clientId, at: now().toISOString(), trigger: "owner", what: "paper_unread", detail: { state: read.state, ...(read.why ? { why: String(read.why).slice(0, 300) } : {}) } });
      return { status: read.state === "off" || read.state === "down" ? 503 : 422, body: { say: PAPER_SAY[read.state] ?? PAPER_SAY.down } };
    }
    store.readAgain?.(clientId);
    before = await filesOf(store, clientId);
    r = addPapers(before.setup, read.papers, ctxOf(before), now().toISOString());
    for (const why of new Set(read.missed)) { const n = read.missed.filter((x) => x === why).length; r.sent.notes.push(`${n === 1 ? "One paper" : `${n} papers`} in it I couldn't read. ${PAPER_SAY[why]}`); }
    if (got.left.length) r.sent.notes.push(`Left alone: ${got.left.slice(0, 5).join(", ")}.`);
    r.said = sentSaid(r.sent);
    r.log.detail.usd = Math.round(read.usd * 10000) / 10000;
  } else r = answerPaper(files.setup, asked, ctxOf(files), now().toISOString());
  if (r.say) return { status: 422, body: { say: r.say } };
  const at = now().toISOString();
  // a business still in setup stays there until "Open Today", as with its first file
  const rows = before.inputs || r.setup.steps ? r.setup : { ...r.setup, business: r.setup.business ?? owner.business ?? "", steps: {} };
  await store.putInput(clientId, "setup", { rows, at });
  await store.log({ client_id: clientId, at, trigger: "owner", what: r.log.what, detail: r.log.detail });
  const after = await filesOf(store, clientId);
  // what is in use changed: the agent reads the business again, as it does when a file arrives
  if (r.changed && after.inputs) await handleArrival({ store, clientId, kind: "file", now: now() });
  return { status: 200, body: { html: businessScreen(after.inputs, { papers: true }, { setup: after.setup, reads: Boolean(makeAnthropic), said: r.said, seat: who.seat }), said: r.said, ...(r.sent ? { sent: r.sent } : {}) } };
}

const PLAN_SAY = "Your plan can't be changed here right now. Nothing changed. Write to us and we'll do it today.";

/** YOUR PLAN's three links (section 5): a new card, a month's pause, and cancel. */
async function planAnswer({ db, makeStripe, env, clientId, body, at }) {
  if (!makeStripe) return { status: 503, body: { say: PLAN_SAY } };
  const stripe = makeStripe();
  const p = await readPlan({ db, stripe, clientId, now: at });
  if (!p) return { status: 404, body: { say: "There is no card on file for this business." } };
  const what = body.plan?.do;
  if (what === "card") {
    const back = `${siteBase(env)}/app#wiring`;
    for (const params of [{ customer: p.client.stripe_customer_id, return_url: back, flow_data: { type: "payment_method_update" } }, { customer: p.client.stripe_customer_id, return_url: back }]) {
      try {
        const s = await stripe.billingPortal.sessions.create(params);
        if (s?.url) return { status: 200, body: { url: s.url } };
      } catch (err) { console.error(`owner: card page refused: ${err?.message ?? err}`); }
    }
    return { status: 502, body: { say: PLAN_SAY } };
  }
  if (what === "pause") {
    if (!p.view.can.pause) return { status: 409, body: { say: "There is nothing being charged to pause." } };
    try {
      const resumes = Math.floor(at.getTime() / 1000) + 30 * 86400;
      await stripe.subscriptions.update(p.client.stripe_subscription_id, { pause_collection: { behavior: "void", resumes_at: resumes } });
      await db.from("funnel_events").insert({ kind: "self_serve_paused", client_id: clientId, note: p.client.stripe_subscription_id, payload: { via: "owner_app", resumes_at: new Date(resumes * 1000).toISOString() } });
    } catch (err) {
      console.error(`owner: pause refused: ${err?.message ?? err}`);
      return { status: 502, body: { say: PLAN_SAY } };
    }
    return { status: 200, body: { plan: (await readPlan({ db, stripe, clientId, now: at }))?.view ?? null } };
  }
  if (what === "cancel") {
    if (!p.view.can.cancel) return { status: 409, body: { say: p.view.state === "ended" ? "No plan is running. Nothing is charged." : "This plan is already ending." } };
    const why = typeof body.plan.why === "string" ? body.plan.why.trim().slice(0, 2000) : "";
    // the one question on the way out (section 5): kept for Hagen whatever the answer, even none
    try { await db.from("funnel_events").insert({ kind: "exit_answer", client_id: clientId, note: why || null, payload: { via: "owner_app", why } }); } catch { /* a log line never stops a cancel */ }
    const done = await cancelPlan({ db, stripe, client: p.client, via: "owner_app" });
    if (done.error || done.notValid) return { status: 502, body: { say: PLAN_SAY } };
    const said = `Cancelled. Nothing more is charged${done.endsAt ? `; the month already paid runs to ${done.endsAt.slice(0, 10)}` : ""}. What Hubris built is yours to download, today and after.`;
    return { status: 200, body: { plan: (await readPlan({ db, stripe, clientId, now: at }))?.view ?? null, said } };
  }
  return { status: 400, body: { say: "Not here." } };
}

export async function handleOwner(request, { env, db, makeStore, makeStripe = null, makeAnthropic = null, makeReader = null, hagen = null, signIn = null, makeLive = null, reach = {}, built = null, now = () => new Date() }) {
  if (OWNER_ENV.some((k) => !env[k])) return plainJson({ say: "This is not switched on here yet." }, 503);
  try {
    const auth = (request.headers.get("authorization") ?? "").trim();
    // a setup sitting: the hours after the card is saved, straight from the card-saved page, for setup and looking only
    const sat = SITTING.test(auth);
    // the owner's own sign-in arrives as the session cookie (lib/sign_in_server.js); anything it changes must come
    // from our own page
    const byCookie = !auth && (request.headers.get("cookie") ?? "").includes(`${COOKIE}=`);
    if (byCookie && request.method !== "GET" && !fromOurPage(request)) return plainJson({ say: "Not from here." }, 403);
    const who = sat ? await sitterOf(db, env, auth.replace(SITTING, "").trim(), now())
      : byCookie ? await ownerOfSession(db, signIn ? signIn(db) : supabaseSignInStore(db), request, now())
      : auth ? await ownerOf(db, auth.replace(/^Bearer\s+/i, "").trim()) : null;
    if (!who) return plainJson({ say: sat ? SITTING_OVER : "Sign in to open your business." }, 401);
    if (!who.clientId) return plainJson({ say: "This sign-in is not linked to a business yet. Sign in with the email your business was set up with, or write to us." }, 403);
    let body = null;
    if (request.method === "POST") {
      const got = await readBody(request);
      if (got.say) return plainJson({ say: got.say }, got.status);
      body = got.body;
    }
    if (!mayAsk(who.seat, request.method, request.url, body)) return plainJson({ say: NOT_YOURS }, 403);
    const kept = datedStore(makeStore(), now);
    kept.people ??= (id) => listPeople(db, id);
    // a paper's reading takes a minute or two and is paid for once, however often the save is worked out again
    let copied = null;
    const readOnce = (ask) => (copied ??= readFor(ask));
    // what someone the owner added changes is kept under their name in the business's log
    const named = who.seat.role === "owner" ? kept : { ...kept, log: (e) => kept.log(e.trigger === "owner" ? { ...e, detail: { ...e.detail, by: who.email, role: who.seat.role } } : e) };
    // two people saving at the same moment: the second is worked out again on what the first left, so neither is lost
    // whether a list asked for was shown to them, for the log: one that is hidden is not
    const opened = { list: who.seat.full };
    const work = async (tell) => {
      const res = await redoIfStale(named, (asking) => { const { store, heard } = heardFrom(asking); return answer(request, { env, db, store: markOnce(store, onceOf(body)), heard, makeStripe, makeAnthropic, makeReader, makeLive, reach, hagen, built, now, who, body, readOnce, opened, tell }); });
      const seen = res.status === 200 ? seenIn(request, body, who.seat, opened) : null;
      if (seen && !(seen.what === "page" && seen.key && await seenLately(db, who, seen, now()))) await logSeen(db, who, seen, now());
      return res;
    };
    // a file sent by someone watching: each stage is told as it is done (lib/watched.js)
    return body?.file && wantsToWatch(request) ? streamed((tell) => work(tell).catch(failed)) : await work();
  } catch (err) { return failed(err); }
}
function failed(err) {
  if (err instanceof Stale) return plainJson({ say: "Someone else was saving at the same moment, so yours wasn't kept. Try again." }, 409);
  console.error("owner:", err);
  return plainJson({ say: "Something went wrong on my side. Try again in a minute." }, 500);
}

/**
 * One change to the setup that follows a save already made (a file joined or taken out), so when another save gets there
 * first only this change is worked out again on what it left, never the file's.
 */
async function saveSetup(store, clientId, at, change) {
  for (let n = 1; ; n++) {
    const { setup } = await filesOf(store, clientId);
    try { return await store.putInput(clientId, "setup", { rows: change(setup), at }); } catch (err) {
      if (!(err instanceof Stale)) throw err;
      if (n >= 8) throw new Error(`the setup kept changing under a save for ${clientId}`);
    }
  }
}

/** What was done to their lists and what Argo last said of them, for the card on a list's own screen (lib/build_history.js). */
const HISTORY_DAYS = 400;
const doneTo = (store, clientId, at) => (store.logged ? Promise.all([store.logged(clientId, { whats: DONE, from: new Date(at.getTime() - HISTORY_DAYS * 86400000).toISOString() }), store.recent(clientId, 120)])
  .then(([done, last]) => [...done, ...last.filter((l) => l.what === "argo")]).catch((err) => { console.error(`owner: the lists' history not read: ${err?.message ?? err}`); return []; }) : []);

/** One request from someone already known and allowed to ask it. */
async function answer(request, how) {
  const { quiet = false } = how; let { env, db, store, heard, makeStripe, makeAnthropic, makeReader, makeLive, reach, hagen, built, now, who, body, readOnce, opened, tell: told } = how;
  // every answer goes out through here: the words their own AI wrote, in all that was read for it, come out marked (lib/ai_gate.js)
  let upTo = -1, words = [];
  const aiWords = () => { if (upTo !== heard.length) { upTo = heard.length; words = aiPhrases(heard, { ours: ourWords }); } return words; };
  // a new client's first screen offers what can be connected here (lib/owner_live.js), to the owner's own sign-in alone
  const waysIn = (b) => (b?.view?.path?.stage === "file" && live && who.seat.role === "owner" && !who.sitting ? { ...b, view: { ...b.view, ways: { quickbooks: quickbooksOn(env), others: othersOn(env) } } } : b);
  const json = (b, status) => plainJson(out(waysIn(b), aiWords()), status), tell = told && ((x) => told(aiWords().length ? { ...x, ai_words: aiWords() } : x));
  // live connections: null, and every one of their requests answers as if they were not here, until they are switched on
  const live = makeLive && liveOn(env) ? makeLive() : null;
  /** A file has just come or gone: what a folder or a table brought is laid together with it. */
  const joined = async (at) => { if (live) await uploadJoined({ live, store, clientId: who.clientId, now: () => at }).catch((err) => console.error(`owner: not joined yet: ${err?.message ?? err}`)); };
  const reads = Boolean(makeAnthropic);   // papers can be read here
  // no part of who they are, so it is in no key and no copy made of them (lib/home_kept.js)
  if (built && !who.sitting) Object.defineProperty(who.owner, "made", { value: async () => { const [made, gone] = await Promise.all([claudeOf(), goneNow()]); return made && { ...made, gone }; }, configurable: true });
  if (built) { let kept; Object.defineProperty(who.owner, "keeps", { value: () => (kept ??= heldIn(built.store, who.clientId)), configurable: true }); }
  /** What their own Claude wrote, and whether it is connected: the owner's alone, and null while it may write nothing here. */
  const claudeOf = async () => { if (!built || who.seat.role !== "owner") return null; const [pieces, llm] = await Promise.all([built.store.pieces(who.clientId), store.llmState?.(who.clientId) ?? null]); return { pieces, on: aiView(llm).used, llm }; };
  /** What their software reads that is off the map, by the piece (lib/gone.js). */
  const goneNow = async (setup) => (built && who.seat.role === "owner" ? goneFor({ store: built.store, clientId: who.clientId, setup: setup ?? (await store.input(who.clientId, "setup"))?.rows ?? {}, load: () => mapForPieces(built.cache, { store, clientId: who.clientId, now: now(), read: () => filesOf(store, who.clientId) }) }) : {});
  /** Software somebody on the team may open, where it is shared with them at all: the door's own answer (lib/built/door.js). */
  const opensOf = async () => {
    if (!built || who.seat.role === "owner") return null;
    const pieces = await built.store.pieces(who.clientId), r = mayShare(built.store) && pieces.some((p) => p.on) ? await atDoor({ do: "list" }) : null;
    return { pieces, may: new Set((r?.status === 200 ? r.body.pieces : []).map((p) => p.id)) };
  };
  if (built && !who.sitting && who.seat.role !== "owner") Object.defineProperty(who.owner, "opens", { value: opensOf, configurable: true });
  /** The door of the software their own Claude wrote, for this person. */
  /** Who this is, as what they send is kept under (lib/files_sent.js). */
  const sender = { id: who.owner.id ?? OWNER_ID, name: who.owner.name ?? null, role: who.seat.role };
  const atDoor = (asked) => madeDoor({ built, clientId: who.clientId, seat: who.seat, me: { id: who.owner.id ?? OWNER_ID, name: who.owner.name }, business: who.owner.business ?? "", at: now(), body: asked, setup: async () => (await store.input(who.clientId, "setup"))?.rows ?? null, people: async () => (await listPeople(db, who.clientId)) ?? [], ...(store.personSignedIn ? { signedIn: (p) => store.personSignedIn(p.user_id) } : {}), load: () => mapForPieces(built.cache, { store, clientId: who.clientId, now: now(), read: () => filesOf(store, who.clientId) }) });
  /** The software that is on and what it keeps, as this person may see it, or null where none is written here. */
  const onTheMap = async (inputs) => { const on = await newerIn(inputs, await softFor(inputs)), away = await keptAway(inputs, on), shut = await keptShut(on); return away.length || shut ? { ...on, away, shut } : on; };
  /** Whether software of the owner's keeps any list this person isn't shown, copied from the map or not: that there is one, and nothing of which (lib/ontology_search.js unseenIn). */
  const keptShut = async (on) => { if (!built || who.seat.role === "owner") return false; const open = new Set((on?.kinds ?? []).map((k) => k.kind)); return (await heldOf(who.owner)).some((h) => !open.has(h.kind)); };
  /** The lists their software keeps that a newer file came in of, which it doesn't have (lib/built/newer_file.js): with how much of it for the owner, whose press brings it in, and the bare word of it for anybody else. */
  const newerIn = async (inputs, on) => {
    const late = (on?.copies ?? []).filter((c) => fileAfter(inputs?.setup, c.kind, c.since)); if (!late.length) return on;
    const newer = who.seat.role !== "owner" ? Object.fromEntries(late.map((c) => [c.kind, {}])) : await newerFiles({ built, clientId: who.clientId, map: ontologyOf(inputs), setup: inputs.setup, copies: late, me: { id: who.owner.id ?? OWNER_ID, name: who.owner.name }, at: now() });
    return { ...on, copies: on.copies.map((c) => (newer[c.kind] ? { ...c, newer: newer[c.kind] } : c)) };
  };
  /** The lists on somebody's map that software they may not open keeps now: which lists and nothing of the software, so nobody works from the older one unaware. */
  const keptAway = async (inputs, on) => {
    if (!built || who.seat.role === "owner") return [];
    const held = await heldOf(who.owner), known = new Set((on?.copies ?? []).map((c) => c.kind));
    return held.length ? copiesOf(mapFor(ontologyOf(inputs), who.seat), held, { files: inputs?.setup?.pile ?? {} }).filter((c) => !known.has(c.kind)).map((c) => ({ kind: c.kind, ...(fileAfter(inputs?.setup, c.kind, held.find((h) => h.kind === c.live && h.piece === c.piece)?.since) ? { newer: {} } : {}) })) : [];
  };
  const softFor = async (inputs) => (opensMade(built, who.seat) ? withGone(await builtOnMap(built.store, who.clientId, { ont: mapFor(ontologyOf(inputs), who.seat), seat: who.seat, me: { id: who.owner.id ?? OWNER_ID }, piles: inputs?.setup?.pile ?? {} }), await goneNow(inputs?.setup)) : null);
  const withGone = (on, gone) => on && { ...on, pieces: on.pieces.map((p) => (gone[p.id] ? { ...p, gone: gone[p.id] } : p)) };
  /** The software of the owner's that is on or being tried, with what each reads: only the owner takes that away (lib/stands_on.js). */
  const standsOn = async () => (built ? readersOf(built.store, who.clientId) : []);
  /** What the map itself says beside the files (lib/ontology_page.js): what is built on it and what that keeps, as this person may see it, and what is missing. Nothing for any other screen. */
  const mapSays = async ({ inputs, setup }, params, discovery = null) => {
    if (!onMap(inputs)) return {};
    // a list of their own, or one thing on it, says where it is kept now (keptNow in lib/owner_business.js)
    const own = params.thing && Object.hasOwn(inputs.setup?.kinds ?? setup?.kinds ?? {}, params.thing) && !params.view && !params.sheet && !params.define;
    // so does what a search finds, and what is joined to one thing, in the software that is on, and a rule or a saved list, which say when what they read is the older one
    if (own || params.build?.startsWith("gap:") || (params.q && !params.thing) || (params.thing && params.key && !params.sheet && !params.doc) || (params.rule && who.seat.full) || (params.tool && !params.print)) return { on: await onTheMap(inputs) };
    if (Object.values(params).some(Boolean)) return {};
    const on = await onTheMap(inputs);
    // a large business has its gaps on the copy of Home it keeps (lib/home_kept.js), so its map doesn't work them out again
    const large = who.seat.full && inputs.rows.length + (inputs.bills?.length ?? 0) >= WORTH ? await viewFor(store, who.clientId, who.owner, now()) : null;
    const at = large ? null : missingOf({ inputs, setup, discovery, seat: who.seat, today: localNow(now(), setup.time_zone ?? setup.timezone ?? "America/Chicago").date, held: large ? [] : await heldOf(who.owner), me: who.owner.id ?? null });
    if (large) return { on, missing: large.missing ?? large.path ?? null, answers: large.answers ?? [] };
    if (!at || !built) return { on, missing: at, answers: [] };
    if (who.seat.role === "owner") return { on, missing: at, answers: answersTo(await built.store.pieces(who.clientId), at) };
    const t = theirSaid(await opensOf()), said = t.keep(at.said);
    return { on, missing: { ...at, said }, answers: t.answers() };
  };
  /**
   * One screen of the map on these files, with everything it says beside them: what software is on, what it keeps, what is missing. Every answer that carries a screen, to a look or to a
   * press, is drawn here, so a press never leaves the page on a screen that lacks what the next look has. shown: the screen, as businessParams has it.
   */
  const drawnOn = async (shown, { inputs, setup }, { discovery, history, day = localDay(setup, now()), ...more } = {}) => {
    const heard = discovery !== undefined ? discovery : inputs?.setup?.discovery || !who.seat.full ? null : await heardOf(store, who.clientId);
    return businessScreen(inputs, shown, { builder: Boolean(built), opens: Boolean(built) && mayShare(built.store), readers: shown.thing ? await standsOn() : [], ...(await mapSays({ inputs, setup }, shown, heard)), claude: shown.build?.startsWith("gap:") ? (await claudeOf()) ?? (await opensOf()) : null, setup, reads, business: who.owner.business, seat: who.seat, waiting: await waitingOf(store, who.clientId, inputs, who.seat), me: { id: who.owner.id ?? OWNER_ID, name: who.owner.name }, people: shown.tool || shown.build || shown.pages || shown.rule ? await toGiveTo() : null, onList: () => { opened.list = true; }, onPage: (name) => { opened.page = name; }, discovery: heard, history: history ?? (shown.build && who.seat.full ? await doneTo(store, who.clientId, now()) : []), day, ...more });
  };
  /** One screen of the map by its address, as it was asked for. */
  const screenOf = (address, files, more) => drawnOn(paramsOf(address, opensMade(built, who.seat)), files, more);
  /** Who work can be given to: read only for someone who may give it. */
  const toGiveTo = async () => (mayGive(who.seat) && !who.sitting ? await listPeople(db, who.clientId) : null);
  /** After an entry in the app, the rules the owner set (lib/rule_book.js) act on what is new; one that fails never undoes the entry. */
  const ruled = async (at) => {
    try {
      const { said } = await keepRules({ store, clientId: who.clientId, inputs: (await filesOf(store, who.clientId)).inputs, at, trigger: "answer" });
      return said && who.seat.full ? ` ${said}` : "";
    } catch (err) { console.error(`owner: rules not run: ${err?.message ?? err}`); return ""; }
  };
  /** The app's first screens for whoever is asking. */
  const firstScreens = () => homeOf(store, who, now());
  /** An answer that comes back with the screens as they stand has no need to ask for them to be opened again. */
  const seen = (say) => say.replace("waiting for you any more. Open Poneglyph again to see what is.", "waiting any more.");
  if (request.method === "GET") {
    if (who.sitting && !mayInSitting("GET", request.url)) return json({ say: SIGN_IN_FIRST, signin: true }, 403);
    if (new URL(request.url).searchParams.get("push")) return json({ key: vapidOf(env)?.publicKey ?? null });
    if (new URL(request.url).searchParams.get("live")) return json({ live: live ? liveShown(await live.connections(who.clientId), env) : null });
    if (new URL(request.url).searchParams.get("plan")) {
      if (!makeStripe) return json({ plan: null, say: "Your plan and card can't be shown here right now. To change, pause or cancel it, write to us and we'll do it today." });
      const p = await readPlan({ db, stripe: makeStripe(), clientId: who.clientId, now: now() });
      return json({ plan: p?.view ?? null });
    }
    // Your business (lib/owner_business.js): one screen of the map, drawn on the owner's own files
    const asked = new URL(request.url).searchParams.get("business");
    if (asked != null) {
      const params = paramsOf(asked, opensMade(built, who.seat));
      // which save a board is drawn from, read before the files are: one kept in between is seen at the next look
      const drawn = params.view || params.tool ? { stamp: (await store.stamp?.(who.clientId)) ?? null } : {};
      const { inputs, setup } = await filesOf(store, who.clientId);
      // what came in and what it changed, on the drawing of the whole business (lib/together.js)
      if (params.moved && inputs) return json({ html: await movedAnswer({ store, clientId: who.clientId, inputs, seat: who.seat, asked: params.moved, now: now(), me: sender.id, pieces: (await onTheMap(inputs))?.pieces ?? [], live: live && who.seat.role === "owner" ? liveShown(await live.connections(who.clientId).catch(() => []), env).list : [] }) });
      // one thing followed back to the lines it stands on, and on to Today
      if (params.trail && inputs) return json({ html: await trailAnswer({ store, clientId: who.clientId, inputs, seat: who.seat, thing: params.thing, key: params.key, now: now(), soft: await onTheMap(inputs) }) });
      if (params.file) {
        const f = businessFile(inputs, params, { business: who.owner.business, seat: who.seat, words: aiWords() });
        if (!f || f.say) return json({ say: f?.say ?? "There is nothing here to download." }, f ? 422 : 404);
        return new Response(f.bytes, { headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`, "x-parts": String(f.parts), "cache-control": "no-store", "x-content-type-options": "nosniff" } });
      }
      return json({ ...drawn, html: await screenOf(asked, { inputs, setup }, { day: dayAsked(new URL(request.url).searchParams.get("today"), now()) }) });
    }
    // their own AI at work (lib/ai_here.js), asked every few seconds while they look: the connector's log and what waits, and no file read
    if (new URL(request.url).searchParams.get("ai")) {
      const [llm, proposals, drafts] = await Promise.all([store.llmState?.(who.clientId) ?? null, store.proposals?.(who.clientId) ?? [], store.drafts?.(who.clientId).catch(() => []) ?? []]);
      return json({ at: now().toISOString(), ai: hereNow({ llm, proposals: llm?.on ? proposals : [], drafts: llm?.on ? drafts : [] }) });
    }
    // a file whose answer never reached the page (lib/arrived.js): whether it is here, and the page as it now stands
    const sent = new URL(request.url).searchParams.get("sent");
    if (sent) { const a = who.seat.full ? await arrivedOf({ store, clientId: who.clientId, sent, now: now() }) : { arrived: null }; return json({ ...a, ...(a.arrived ? { view: await viewFor(store, who.clientId, who.owner, now()) } : {}) }); }
    if (new URL(request.url).searchParams.get("stamp")) return json({ stamp: (await store.stamp?.(who.clientId)) ?? null });
    if (new URL(request.url).searchParams.get("people")) {
      const people = await listPeople(db, who.clientId);
      const setup = people ? (await store.input(who.clientId, "setup"))?.rows ?? {} : {}, kinds = Object.fromEntries([...Object.entries(setup.kinds_off ?? {}).map(([k, o]) => [k, o.spec]), ...Object.entries(setup.kinds ?? {})].map(([k, d]) => [k, { name: d.name, plural: d.plural }]));
      const mine = await filesOf(store, who.clientId), map = mine.inputs ? ontologyOf(mine.inputs) : null, unsure = map ? Object.keys(map.kinds).filter((k) => unsureOn(map, k).length).map((k) => ({ kind: k, name: map.kinds[k].plural })) : [];
      return json({ people, ...(unsure.length ? { unsure } : {}), log: people ? await recentSeen(db, who.clientId, who.userId) : [], ...(Object.keys(kinds).length ? { kinds } : {}) });
    }
    // software of theirs may have reminders: the page asks for those once it is drawn, so Today never waits on them
    const reminds = opensMade(built, who.seat) && !who.sitting ? { made: true } : {};
    if (who.seat.role !== "owner" && !who.seat.full) return json({ view: await firstScreens(), ...reminds });
    const account = new URL(request.url).searchParams.get("account");
    return json({ view: await viewFor(store, who.clientId, who.owner, now(), account ? account.slice(0, 200) : null), ...reminds });
  }
  if (request.method !== "POST") return json({ say: "Not here." }, 405);

  if (who.sitting && !mayInSitting("POST", request.url, body)) return json({ say: SIGN_IN_FIRST, signin: true }, 403);
  if (body?.plan && typeof body.plan === "object") {
    const r = await planAnswer({ db, makeStripe, env, clientId: who.clientId, body, at: now() });
    // a pause or a cancel reaches Hagen at once (lib/founder_push.js); the hourly pass catches what doesn't
    if (r.status === 200 && (body.plan.do === "pause" || body.plan.do === "cancel")) await hagen?.(now());
    return json(r.body, r.status);
  }
  if (body?.push && typeof body.push === "object") {
    const at = now().toISOString();
    if (typeof body.push.off === "string") {
      await store.dropPushSub(body.push.off.slice(0, 1000), who.clientId);
      await store.log({ client_id: who.clientId, at, trigger: "owner", what: "alerts_off", detail: {} });
      return json({ push: { on: false } });
    }
    if (!vapidOf(env)) return json({ say: "Alerts aren't switched on yet. We'll tell you when they are." }, 503);
    let sub;
    try { sub = readSubscription(body.push.subscription); } catch (err) { if (err instanceof Said) return json({ say: err.message }, 422); throw err; }
    await store.putPushSub({ ...sub, client_id: who.clientId, email: who.email, device: typeof body.push.device === "string" ? body.push.device.slice(0, 120) : null, created_at: at });
    await store.log({ client_id: who.clientId, at, trigger: "owner", what: "alerts_on", detail: { device: typeof body.push.device === "string" ? body.push.device.slice(0, 120) : null } });
    return json({ push: { on: true } });
  }
  if (body?.people && typeof body.people === "object") {
    const at = now();
    const r = await peopleAnswer({ db, clientId: who.clientId, body: body.people, by: who.email, now: at, ending: async (id) => { if (built) await endOpenings(built.store, who.clientId, id); } });
    if (r.log) await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", ...r.log });
    // what someone who has left had to finish is with nobody again (lib/work.js)
    if (r.status === 200 && body.people.do === "remove") {
      const { setup } = await filesOf(store, who.clientId), free = (s) => release(s.work, body.people.id, { at: at.toISOString(), name: who.owner.name });
      if (free(setup)) await saveSetup(store, who.clientId, at.toISOString(), (s) => ({ ...s, work: free(s) ?? s.work }));
    }
    return json(r.body, r.status);
  }
  // Connect your AI (task 13b): a key for the owner's own AI, or every key off
  if (body?.mcp && typeof body.mcp === "object") {
    const r = await mcpAnswer({ db, store, clientId: who.clientId, body: body.mcp, env, now: now() });
    return json(r.body, r.status);
  }
  // Settings' drop folder: turned on, or off. The owner's alone, as every request lib/access.js mayAsk does not list
  if (live && body?.live && typeof body.live === "object") {
    // the first thing a business still in setup brings marks setup begun, as its first file does
    if (BRINGS.has(body.live.do)) {
      const before = await filesOf(store, who.clientId);
      if (!before.inputs && !before.setup.steps) await store.putInput(who.clientId, "setup", { rows: { ...before.setup, business: before.setup.business ?? who.owner.business ?? "", steps: {} }, at: now().toISOString() });
    }
    const r = await liveAnswer({ live, store, clientId: who.clientId, userId: who.userId, body: body.live, env, read: readAnyFile, now, reach });
    return json(r.status === 200 && BRINGS.has(body.live.do) ? { ...r.body, view: await viewFor(store, who.clientId, who.owner, now()) } : r.body, r.status);
  }
  if (body?.own && typeof body.own === "object" && body.own.do === "keep" && typeof body.own.words === "string") {
    // the answer to a question kept as a list (lib/ask.js): the request carries the question alone, and the list is
    // worked out again here from the owner's own files
    const at = now(), { inputs } = await filesOf(store, who.clientId);
    if (!inputs?.rows?.length) return json({ say: "Your lists are ready once your invoice export is in." }, 404);
    const words = body.own.words.slice(0, 200), made = askList(words, { inputs, ont: ontologyOf(inputs), day: dayAsked("", at) });
    if (made.say) return json({ say: made.say }, 409);
    const key = "ask", r = keepProposal(inputs.own ?? [], key, [{ key, name: made.own.name, own: made.own, when: made.own.every === "day" ? "every morning" : made.own.every === 5 ? "every Friday" : "every Monday" }], at.toISOString());
    if (r.say) return json({ say: r.say }, 409);
    const { proposed: _p, ...kept } = r.kept;
    await store.putInput(who.clientId, "own", { name: "Your own", rows: [...r.list.slice(0, -1), kept], at: at.toISOString() });
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "own_kept", detail: { own: kept } });
    return json({ view: await viewFor(store, who.clientId, who.owner, at), said: r.said });
  }
  // the other way to keep one: a view of a kind on their own map (lib/board_views.js), from that kind's own page. No list is offered anywhere, so no other key is one
  if (body?.own && typeof body.own === "object" && body.own.do === "keep") {
    if (typeof body.own.key !== "string") return json({ say: "Not here." }, 400);
    const at = now(), { inputs } = await filesOf(store, who.clientId);
    if (!inputs?.rows?.length) return json({ say: "Your lists are ready once your invoice export is in." }, 404);
    const r = keepProposal(inputs.own ?? [], body.own.key.slice(0, 120), body.own.key.startsWith("view:") ? viewProposals(inputs) : [], at.toISOString());
    if (r.say) return json({ say: r.say }, 409);
    await store.putInput(who.clientId, "own", { name: "Your own", rows: r.list, at: at.toISOString() });
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "own_kept", detail: { own: r.kept } });
    return json({ view: await viewFor(store, who.clientId, who.owner, at), said: r.said });
  }
  // Built's "Put back the earlier version" (Argo, docs/build/ARGO.md): a list changed since it was kept goes back to
  // the version before its last change, and the one it replaces is logged, so nothing is lost. The owner's own sign-in only
  if (body?.own && typeof body.own === "object" && body.own.do === "put_back") {
    if (typeof body.own.name !== "string") return json({ say: "Not here." }, 400);
    const at = now();
    const { inputs } = await filesOf(store, who.clientId);
    const r = putBack(inputs?.own ?? [], body.own.name.slice(0, 120), at.toISOString(), mapShape(inputs?.setup));
    if (r.say) return json({ say: r.say }, 404);
    // only from the version they were looking at: a second press at the same moment would go one further back, unseen
    if (!isOnScreen(inputs.own, body.own.name, body.own.ver)) return json({ say: body.own.ver ? "This list was changed after your screen was drawn, so nothing was put back. This is how it is now. Press again if you still want the one before it." : "This page is older than the app. Open it again, then press Put it back.", view: await viewFor(store, who.clientId, who.owner, at) }, 409);
    // the name goes back with the rule it says (lib/list_name.js)
    const n = nameFollows({ list: r.list, kept: r.back, was: r.gone, setup: inputs.setup, inputs });
    await store.putInput(who.clientId, "own", { name: "Your own", rows: n.list, at: at.toISOString() });
    if (n.renamed) await saveSetup(store, who.clientId, at.toISOString(), (s) => movedTo(s, r.back.name, n.renamed));
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "own_put_back", detail: { own: n.kept.name, gone: r.gone } });
    return json({ view: await viewFor(store, who.clientId, who.owner, at), ...(n.renamed ? { open: buildAt(n.renamed) } : {}), said: `Put back: ${quoted(n.kept)}, as it was before its last change.` });
  }
  // Yours' "Take it out" (docs/build/OWN.md): one list leaves the owner's own, by its name, and with it Today. Only the
  // owner's own sign-in does this; the list's words stay in the log, so what it was is never lost
  if (body?.own && typeof body.own === "object") {
    if (body.own.do !== "drop" || typeof body.own.name !== "string") return json({ say: "Not here." }, 400);
    const at = now();
    const { inputs } = await filesOf(store, who.clientId);
    const r = dropOwn(inputs?.own ?? [], body.own.name.slice(0, 120));
    if (r.say) return json({ say: r.say }, 404);
    await store.putInput(who.clientId, "own", { name: "Your own", rows: r.list, at: at.toISOString() });
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "own_dropped", detail: { own: r.gone } });
    return json({ view: await viewFor(store, who.clientId, who.owner, at), said: `Taken out: ${quoted(r.gone)}. It no longer shows on Today.` });
  }
  // What is missing (lib/owner_gaps.js): said in their own words, or Build it pressed on one the map found (lib/gaps_now.js), found again
  // here so none of its words come from the request. It is kept as said and handed to their own LLM (lib/built_page.js giveClaude):
  // nothing is made from it here, and nothing is sent or charged. Only their own sign-in does this (a sitting is refused above)
  if (body?.gap && typeof body.gap === "object") {
    const at = now(), stamp = at.toISOString();
    const { inputs, setup } = await filesOf(store, who.clientId);
    if (!onMap(inputs)) return json({ say: "Your gaps open once something of yours is in." }, 404);
    // the owner's own carry no name; somebody on the team's carries theirs, and is theirs (lib/owner_gaps.js whose)
    const owner = who.seat.role === "owner", me = { owner, id: who.owner.id ?? null }, by = owner ? null : { id: who.owner.id, name: who.owner.name }, theirs = (g) => !whose(g, me).mine && !owner;
    const NOT_YOURS = (g) => json({ say: `${whose(g, me).by} asked for that, so only ${g.by ? "they or the owner" : "they"} can take it out.` }, 403);
    /** The hand-over for one: its words, whether their LLM is connected, and what it wrote for it already. */
    const give = async (gap, title = "") => {
      const mine = who.seat.role === "owner", llm = mine ? (await store.llmState?.(who.clientId)) ?? null : null;
      return { id: gap.id, ...(gap.of ? { of: gap.of } : {}), title, words: gap.words, can: mine, on: aiView(llm).used, done: mine && built ? answerFor(await built.store.pieces(who.clientId), gap) : null };
    };
    if (body.gap.do === "build" && typeof body.gap.id === "string") {
      const id = body.gap.id.slice(0, 200), had = gapBy(id, { gaps: setup.gaps, discovery: setup.discovery ?? (await heardOf(store, who.clientId)) }) ?? (setup.gaps ?? []).find((g) => g?.of === id);
      const g = had ? null : gapNamed(id, { inputs, ont: ontologyOf(inputs), today: localNow(now(), setup.time_zone ?? setup.timezone ?? "America/Chicago").date, held: await heldOf(who.owner) });
      if (had && theirs(had)) return json({ say: `${whose(had, me).by} has asked for that already.` }, 409);
      if (had) return json({ give: await give(had, had.of ? had.title ?? "" : "") });
      if (!g) return json({ say: "That one isn't on your files any more." }, 404);
      const r = sayGap(setup.gaps, requestOf(g), stamp, by);
      if (r.had && theirs(r.had)) return json({ say: `${whose(r.had, me).by} has asked for that already.` }, 409);
      if (r.say && !r.had) return json({ say: r.say }, 422);
      const gap = { ...(r.gap ?? r.had), of: id, title: g.title };
      await store.putInput(who.clientId, "setup", { rows: { ...setup, gaps: keepGap(r.list ?? setup.gaps, gap) }, at: stamp });
      if (r.gap) await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: "gap_said", detail: { gap: { id: gap.id, words: gap.words }, built: null } });
      return json({ view: await viewFor(store, who.clientId, who.owner, at), give: await give(gap, g.title) });
    }
    if (body.gap.do === "say") {
      // said another way: the words it was said in first go, once the new ones are kept
      const before = typeof body.gap.instead === "string" ? (setup.gaps ?? []).filter((g) => g?.id !== body.gap.instead || !whose(g, me).may) : setup.gaps;
      // a change of software that is theirs, said on its own screen: its name goes in front, so the words say all of it wherever they are read
      const of = owner && built && typeof body.gap.change === "string" ? (await built.store.pieces(who.clientId)).find((p) => p.id === body.gap.change && (p.on || p.draft)) : null;
      if (body.gap.change != null && !of) return json({ say: "That software isn't here any more." }, 404);
      const words = typeof body.gap.words === "string" ? body.gap.words : "", bare = of ? readGap(words) : {};
      if (bare.say) return json({ say: bare.say }, 422);
      const r = sayGap(before, of ? `Change ${of.name}: ${words}` : words, stamp, by);
      if (r.gap && of) { r.gap.change = of.id; r.list = keepGap(r.list, r.gap); }
      if (r.had && theirs(r.had)) return json({ say: `${whose(r.had, me).by} has asked for that already.` }, 409);
      // said before: the hand-over for it opens again
      if (r.say) return json(r.had ? { give: await give(r.had), open: nearAt(r.had.id) } : { say: r.say }, r.had ? 200 : 422);
      await store.putInput(who.clientId, "setup", { rows: { ...setup, gaps: r.list }, at: stamp });
      await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: "gap_said", detail: { gap: { id: r.gap.id, words: r.gap.words }, built: null } });
      return json({ view: await viewFor(store, who.clientId, who.owner, at), give: await give(r.gap), open: nearAt(r.gap.id) });
    }
    if (!["drop", "back"].includes(body.gap.do) || typeof body.gap.id !== "string") return json({ say: "Not here." }, 400);
    const id = body.gap.id.slice(0, 40), back = body.gap.do === "back", had = back ? outGap(setup, id) : (setup.gaps ?? []).find((g) => g?.id === id) ?? null;
    if (had && !whose(had, me).may) return NOT_YOURS(had);
    const r = back ? backGap(setup, id) : dropGap(setup, id, stamp);
    if (r.say) return json({ say: r.say }, 404);
    await store.putInput(who.clientId, "setup", { rows: r.setup, at: stamp });
    await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: back ? "gap_said" : "gap_dropped", detail: { gap: { id: had.id, words: had.words }, ...(back ? { built: null, back: true } : {}) } });
    // software written for it is the owner's and stays: said, since it was the words alone that went
    const on = !back && owner && built ? answerFor(await built.store.pieces(who.clientId), had) : null;
    return json({ view: await viewFor(store, who.clientId, who.owner, at), ...(back ? { said: "It is back in Hubris." } : { said: `Taken out of Hubris.${on?.out ? "" : on?.on ? ` ${on.name} stays on.` : on ? ` ${on.name} stays, for you to try.` : ""}`, back: { gap: { do: "back", id } } }) });
  }
  if (body?.join && typeof body.join === "object") {
    // the owner's yes or no to one join, or one group, the map offers: found again in their own files, kept in setup,
    // logged. Two answers at one moment are both kept: the second is worked out again (redoIfStale)
    const at = now(), files = await filesOf(store, who.clientId), key = typeof body.join.key === "string" ? body.join.key : "";
    // answered on Today's card, Today comes back with it, whether or not it still waited
    const today = async () => (body.join.today === true ? { view: await viewFor(store, who.clientId, who.owner, at) } : {});
    const r = joinAnswer(files.inputs, { key, yes: body.join.yes === true }, at.toISOString().slice(0, 10), who.seat);
    // one that couldn't be taken: both screens as they stand now, so neither keeps a card with nothing behind its buttons
    if (r.say) return json({ say: body.join.today === true ? seen(r.say) : r.say, ...(body.join.today === true && !key.startsWith("group|") ? { html: await drawnOn({}, files) } : {}), ...(await today()) }, 404);
    await store.putInput(who.clientId, "setup", { rows: r.setup, at: at.toISOString() });
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: r.log.what, detail: r.log.detail });
    return json({ html: await drawnOn(r.shown ?? {}, await filesOf(store, who.clientId)), said: r.said, ...(await today()) });
  }
  if (body?.names && typeof body.names === "object") {
    // what the names on their invoices are, said by the owner or a manager (lib/line_names.js): kept by name in setup, so
    // it decides everywhere from now on, and logged. Two answers at one moment are both kept
    const at = now(), stamp = at.toISOString(), before = await filesOf(store, who.clientId), r = namesAnswer(before.inputs, before.inputs?.rows?.length ? ontologyOf(before.inputs) : null, body.names.set, stamp);
    if (r.say) return json({ say: r.say }, 422);
    await saveSetup(store, who.clientId, stamp, r.setup);
    await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
    const after = await filesOf(store, who.clientId);
    return json({ html: await screenOf(typeof body.names.on === "string" ? body.names.on.slice(0, 1000) : "names=1", after, { said: r.said }), said: r.said, view: await viewFor(store, who.clientId, who.owner, at) });
  }
  if (body?.intro && typeof body.intro === "object") {
    // the introduction (lib/intro.js): a job this person has done, theirs put away, or started again. It is their own
    // place in it and nothing of the business, so it is not logged
    // Kept only on the setup it was worked out from, so a job ticked off never takes back work someone else just saved
    const at = now().toISOString();
    for (let tries = 0; tries < 4; tries++) {
      const { setup, inputs } = await filesOf(store, who.clientId), r = introAnswer(setup, who.userId, body.intro, at);
      if (r.say) return json({ say: r.say }, 400);
      if (await store.swapInput(who.clientId, "setup", { rows: r.setup, at, was: inputs?.setupAt })) return json({ ok: true });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  if (body?.draft && typeof body.draft === "object") {
    // the owner says what became of a draft their own AI kept: sent, by them and from their own email, or dropped. The
    // request names it by its id, and only one of this business's own that still waits is moved. Nothing is sent here
    const to = body.draft.do;
    if (typeof body.draft.id !== "string" || (to !== "sent" && to !== "dropped")) return json({ say: "Not here." }, 400);
    const at = now(), stamp = at.toISOString();
    const d = (await store.drafts(who.clientId)).find((x) => x.id === body.draft.id);
    if (!d || !(await store.moveDraft(d.id, who.clientId, { to, at: stamp }))) return json({ say: "That one isn't waiting any more.", view: await viewFor(store, who.clientId, who.owner, at) }, 404);
    // the draft has moved, and its own row says when: a log line that fails must not tell the owner it did not
    await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: `draft_${to}`, detail: { draft: d.id, kind: d.kind, to: d.draft?.to ?? null } })
      .catch((err) => console.error(`owner: draft_${to} not logged: ${err?.message ?? err}`));
    return json({ view: await viewFor(store, who.clientId, who.owner, at), said: to === "sent" ? `Marked as sent: ${d.draft.to}.` : `Dropped: ${d.draft.to}. It goes nowhere.` });
  }
  if (body?.proposal && typeof body.proposal === "object") {
    // the owner's yes or no to a change their own AI proposed. The request names it by its id and nothing else: what
    // would change is read from what was kept, for this business only, and checked again on the files as they stand
    if (typeof body.proposal.id !== "string" || typeof body.proposal.yes !== "boolean") return json({ say: "Not here." }, 400);
    const at = now(), stamp = at.toISOString();
    const today = async () => (body.proposal.today === true ? { view: await viewFor(store, who.clientId, who.owner, at) } : {});
    // one that couldn't be taken: both screens as they stand now, so neither keeps a card with nothing behind its buttons
    const screens = async (files) => (body.proposal.today === true ? { html: await drawnOn({}, files), ...(await today()) } : {});
    for (let tries = 0; tries < 4; tries++) {
      const files = await filesOf(store, who.clientId), { inputs } = files;
      const raw = (await store.proposals?.(who.clientId)) ?? [], p = (await waitingOf(store, who.clientId, inputs, who.seat)).find((x) => x.id === body.proposal.id);
      const left = p ? null : raw.find((x) => x.id === body.proposal.id), on = left && who.seat.role === "owner" ? turnedOn(inputs?.own, left.id) : null;
      if (on && !body.proposal.yes) return json({ say: `${quoted(on)} is on already. If you don't want it, take it out on its own page.`, ...(await screens(files)) }, 409);
      if (on) {
        // it went on, and what comes after was cut short: that is finished now
        await keepAnswer({ store, clientId: who.clientId, saveSetup, p: left, was: inputs.own, at: stamp, answer: { id: left.id, what: left.change.action, name: on.name, said: "yes", at: stamp } });
        for (const o of [left, ...olderOf(left, raw)]) await store.moveProposal(o.id, who.clientId, { to: "kept", at: stamp }).catch((err) => console.error(`owner: an answered proposal's row was not marked: ${err?.message ?? err}`));
        return json({ ...(await screens(files)), said: `Turned on: ${quoted(on)}.`, open: buildAt(on.name) });
      }
      if (!p) return json({ say: body.proposal.today === true ? "That one isn't waiting any more." : "That one isn't waiting for you any more. Open Poneglyph again to see what is.", ...(await screens(files)) }, 404);
      const r = proposalAnswer(inputs, p, body.proposal.yes, { day: stamp.slice(0, 10), at: stamp, over: String(body.proposal.over ?? ""), seen: typeof body.proposal.over === "string" ? body.proposal.over : null });
      if (r.say) return json({ say: r.say, ...(await screens(files)) }, 409);
      // a yes is on the map before its row says kept. The save goes through only on what it was worked out from: when
      // another tap got there first, it is worked out again on what that one left, so neither is lost
      // a list goes on (or off) first, on the lists it was worked out from, and then the answer is written beside whatever the setup holds
      if (r.own && !(await store.swapInput(who.clientId, "own", { name: "Your own", rows: r.own, at: stamp, was: inputs.ownAt }))) continue;
      if (r.own) {
        const { lost } = await keepAnswer({ store, clientId: who.clientId, saveSetup, p, was: inputs.own, answer: r.answer, at: stamp });
        if (lost) return json({ say: "You said no to this at the same moment, so nothing was changed.", ...(await screens(await filesOf(store, who.clientId))) }, 409);
      }
      else if (r.setup && !(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      try {
        await store.moveProposal(p.id, who.clientId, { to: r.status, at: stamp });
        for (const o of olderOf(p, raw)) await store.moveProposal(o.id, who.clientId, { to: r.status, at: stamp });
      } catch (err) {
        console.error(`owner: an answered proposal's row was not marked: ${err?.message ?? err}`);   // the setup holds its id
      }
      // the answer is kept: whatever goes wrong from here on, the owner is told that it is
      await noted(store, { client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
      const more = await ruled(stamp);
      const drawn = await twice(async () => ({ html: await drawnOn({}, await filesOf(store, who.clientId)), ...(await today()) }))
        .catch((err) => { console.error(`owner: the page after an answer was not drawn: ${err?.message ?? err}`); return null; });
      return json({ ...(drawn ?? {}), said: `${r.said}${more}${drawn ? "" : " Open this page again to see it."}`, ...(asksList(p) ? { open: r.status === "kept" && p.change.action === "keep_list" ? buildAt(r.log.detail.own.name) : "#built" } : {}) });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  if (body?.quote && typeof body.quote === "object") {
    // a quote being written on a customer (lib/quote.js): its prices filled and given back, or kept in their setup, logged.
    // Two kept at once are both kept, each with its own number: the second is worked out again (redoIfStale)
    const at = now(), stamp = at.toISOString();
    const { inputs } = await filesOf(store, who.clientId);
    const r = quoteAnswer(inputs, body.quote, { day: stamp.slice(0, 10), seat: who.seat });
    if (!r.setup) return r.html ? json({ html: r.html, said: r.said }) : json({ say: r.say }, 400);
    await store.putInput(who.clientId, "setup", { rows: r.setup, at: stamp });
    await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
    const more = await ruled(stamp);
    return json({ said: `${r.said}${more}`, go: r.go });
  }
  if (body?.act && typeof body.act === "object") {
    // an action on one thing, from its page: checked against the owner's own map, kept in setup, logged with who and when
    const at = now(), stamp = at.toISOString(), readers = await standsOn();
    // kept only on the setup it was worked out from: when another save got there first, it is checked again on that one
    for (let tries = 0; tries < 4; tries++) {
      const { inputs } = await filesOf(store, who.clientId);
      const r = actAnswer(inputs, body.act, { day: dayAsked(body.act.today, at), at: stamp, seat: who.seat, me: sender, readers });
      if (r.say) return json({ say: r.say, ...(r.field ? { field: r.field } : {}) }, r.status ?? 400);
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      if (r.did) opened.did = { kind: r.shown.thing, says: r.did };
      await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
      const more = await ruled(stamp);
      const after = await filesOf(store, who.clientId);
      // where it now is, for the page's address: a thing just added, given a new name or taken out is somewhere else
      return json({ html: await drawnOn({ ...r.shown, ...(r.added ? { added: true } : {}) }, after, { day: dayAsked(body.act.today, at) }), said: `${r.said}${more}`, at: businessHref(r.shown) });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  // a press whose answer was lost on the way back asks what stands, and one made again with the same id counts once (lib/once.js)
  const asked = typeof body?.stands === "string" ? onceOf({ once: body.stands }) : onceOf(body);
  if (asked) {
    const setup = (await filesOf(store, who.clientId)).inputs?.setup, kept = wasKept(setup, asked), undo = kept ? undoOf(setup, asked) : null;
    if (typeof body.stands === "string" || kept) return json({ kept, ...(kept ? { said: "That was kept the first time." } : {}), ...(undo ? { undo } : {}), view: await homeOf(store, who, now()) });
  }
  if (body?.press && typeof body.press === "object") {
    // a press on a row of Today (lib/today_press.js): the action on the map and the row put away, in one save
    const at = now(), stamp = at.toISOString();
    for (let tries = 0; tries < 4; tries++) {
      const { inputs } = await filesOf(store, who.clientId);
      const r = pressAnswer(inputs, body.press, { day: localDay(inputs?.setup, at), seat: who.seat, me: sender });
      if (r.say) return json({ say: r.say, ...(r.field ? { field: r.field } : {}), view: await homeOf(store, who, at) }, 400);
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      if (r.did) opened.did = { kind: "gap", says: r.did };
      for (const l of r.logs) await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: l.what, detail: l.detail });
      const more = await ruled(stamp);
      return json({ said: `${r.said}${more}`, view: await homeOf(store, who, at) });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  if (body?.move && typeof body.move === "object") {
    const at = now(), stamp = at.toISOString(), day = dayAsked(typeof body.move.today === "string" ? body.move.today : "", at);
    // kept only on the setup it was worked out from: when another save got there first, it is checked again on that one
    for (let tries = 0; tries < 4; tries++) {
      const { inputs } = await filesOf(store, who.clientId);
      const r = moveAnswer(inputs, body.move, { day, at: stamp, seat: who.seat, me: sender });
      if (r.say) return json({ say: r.say }, r.stale ? 409 : 400);
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
      const more = await ruled(stamp);
      return json({ said: `${r.said}${more}`, undo: r.undo });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  // papers (docs/build/PAPER.md): a bill, an order or a slip as a page. Every one carries costs or prices, so only the
  // owner and a manager who sees both send or answer one (lib/access.js mayAsk)
  if (body?.paper && typeof body.paper === "object") {
    const r = await paperAnswer({ db, store, who, asked: body.paper, makeAnthropic, readOnce, now });
    return json(r.body, r.status);
  }
  if (body?.sheet && typeof body.sheet === "object") {
    // a sheet for one of the business's own kinds (lib/own_sheet.js): shown first, kept on a second ask, and the save goes
    // through only on the setup it was worked out from
    if ((Array.isArray(body.sheet.sheets) ? body.sheet.sheets : []).reduce((t, x) => t + String(x?.text ?? "").length, 0) > MAX_FILE_CHARS) return json({ say: TOO_BIG }, 413);
    const at = now(), stamp = at.toISOString();
    for (let tries = 0; tries < 4; tries++) {
      const { inputs } = await filesOf(store, who.clientId);
      const r = ownSheetAnswer(inputs, body.sheet, { day: stamp.slice(0, 10), at: stamp, seat: who.seat, me: sender });
      // taken out, it is kept to be put back (lib/files_out.js)
      if (r.out) r.setup = takeSheetOut(inputs.setup, r.setup, r.out, { by: sender, at: stamp });
      if (r.sheet) return json({ sheet: r.sheet, ...(r.say ? { say: r.say } : {}) }, r.say ? 409 : 200);
      if (r.say) return json({ say: r.say }, r.status ?? 422);
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      if (r.out) opened.did = { kind: r.out, says: `took ${r.log.detail.name} back out` };
      await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
      const more = await ruled(stamp);
      const after = await filesOf(store, who.clientId);
      return json({ html: await drawnOn(r.shown, after), said: `${r.said}${more}`, ...(r.out ? { back: { drop: stamp } } : {}) });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  // a piece of software of their own: tried, turned on, worked in, changed, taken out, put back (lib/software_door.js)
  if (body?.software && typeof body.software === "object") {
    if (String(body.software.text ?? "").length > MAX_FILE_CHARS) return json({ say: TOO_BIG }, 413);
    const at = now(), r = await softwareDoor({ store, clientId: who.clientId, read: () => filesOf(store, who.clientId), body: body.software, seat: who.seat, me: { id: who.owner.id ?? OWNER_ID, name: who.owner.name }, at, day: dayAsked(body.software.today, at), people: body.software.do === "change" ? await toGiveTo() ?? [] : [] });
    return json(r.body, r.status);
  }
  // the code of that software in the owner's own GitHub (lib/owner_github.js): theirs alone, and not there until it is switched on
  const owns = who.seat.role === "owner" && !who.sitting, hub = () => ({ env, built, store, clientId: who.clientId, userId: who.userId, me: { id: who.owner.id ?? OWNER_ID }, now, reach, keep: (change) => saveSetup(store, who.clientId, now().toISOString(), change), load: () => mapForPieces(built.cache, { store, clientId: who.clientId, now: now(), read: () => filesOf(store, who.clientId) }) });
  if (body?.github && typeof body.github === "object") {
    if (!built || !githubOn(env)) return json({ say: "This isn't switched on here yet." }, 404);
    if (!owns) return json({ say: NOT_YOURS }, 403);
    const r = await githubAnswer({ ...hub(), body: body.github });
    return plainJson(r.body, r.status);
  }
  // software their own Claude wrote (lib/built/door.js): run, tried, turned on, taken out, put back. built: null until it is switched on
  if (body?.made && typeof body.made === "object") {
    if (!built) return json({ say: "This isn't switched on here yet." }, 404);
    const r = await atDoor(body.made);
    if (body.made.do === "file" && r.status === 200) opened.file = r.body.name;
    // the app that wrote it, by its name where every sign-in says the same one, for what the page round it says (assets/made-llm.js)
    // another version is on: its code goes to the owner's own GitHub, where they connected one. It waits a few seconds at most, and undoes nothing
    if (["on", "back"].includes(body.made.do) && body.made.look !== true && r.status === 200) await savedAfter(hub());
    if (body.made.do === "list" && r.status === 200 && owns && githubOn(env)) r.body.github = githubShown((await store.input(who.clientId, "setup"))?.rows, env);
    if (["open", "list"].includes(body.made.do) && r.status === 200 && r.body.pieces?.length !== 0) { const llm = await store.llmApp?.(who.clientId).catch(() => null); if (llm) r.body.llm = llm; }
    // what a piece keeps and shows is its own data, sent as it stands: a quote mark put into it would be saved back into it
    return plainJson(r.body, r.status);
  }
  if (body?.define && typeof body.define === "object") {
    if ((Array.isArray(body.define.sheets) ? body.define.sheets : []).reduce((t, x) => t + String(x?.text ?? "").length, 0) > MAX_FILE_CHARS) return json({ say: TOO_BIG }, 413);
    const at = now(), stamp = at.toISOString(), readers = await standsOn();
    for (let tries = 0; tries < 4; tries++) {
      const { inputs } = await filesOf(store, who.clientId);
      const r = kindAnswer(inputs, body.define, { day: stamp.slice(0, 10), at: stamp, seat: who.seat, me: sender, readers });
      if (r.draft) return json({ html: await drawnOn({ define: true, draft: r.draft }, { inputs, setup: inputs?.setup }), which: r.which, head: r.head });
      if (r.ask) return json({ ask: r.ask, drops: r.drops }, 409);
      if (r.say) return json({ say: r.say }, r.status ?? 422);
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      opened.did = { kind: r.shown.thing ?? body.define.id, says: r.did };
      await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
      const more = await ruled(stamp);
      const after = await filesOf(store, who.clientId);
      return json({ html: await drawnOn(r.shown, after), said: `${r.said}${more}`, thing: r.shown.thing ?? null, picks: r.picks ?? {} });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  // a tool built or changed by hand (lib/shape.js): looked at on every change, kept only when the owner says so, and only
  // on the lists it was worked out from
  if (body?.shape && typeof body.shape === "object") {
    if (JSON.stringify(body.shape).length > 32768) return json({ say: "That is more than one tool can hold. Make it two tools." }, 413);
    const at = now().toISOString(), group = body.shape.do === "group", keeps = group || body.shape.do === "keep" || body.shape.do === "copy";
    for (let tries = 0; tries < 4; tries++) {
      const { inputs } = await filesOf(store, who.clientId);
      // one started from what their own AI built and they have not answered: read here again, never taken from the request
      const waits = /ai:/.test(String(body.shape.from ?? "")) ? await waitingOf(store, who.clientId, inputs, who.seat) : [];
      const r = group ? groupAnswer(inputs, body.shape, { seat: who.seat }) : shapeAnswer(inputs, body.shape, { at, seat: who.seat, proposals: () => draftLists(waits, inputs) });
      if (!keeps) return json(r, r.form || !r.say ? 200 : 422);
      if (r.say) return json({ say: r.say }, 422);
      if (!(await store.swapInput(who.clientId, "own", { name: "Your own", rows: r.list, at, was: inputs.ownAt }))) continue;
      if (r.log.detail?.was && r.log.detail.was !== r.name) await saveSetup(store, who.clientId, at, (s) => movedTo(s, r.log.detail.was, r.name));
      await store.log({ client_id: who.clientId, at, trigger: "owner", what: r.log.what, detail: r.log.detail });
      // one their own AI built, turned on as the owner made it: that is the answer to it, and their AI is told so
      const from = waits.find((p) => `ai:${p.id}` === r.log.detail?.own?.proposed);
      if (from) {
        await saveSetup(store, who.clientId, at, (s) => withAnswer(s, { id: from.id, what: from.change.action, name: from.change.target.key, as: r.name, said: "changed", at }));
        for (const p of [from, ...olderOf(from, waits)]) await store.moveProposal(p.id, who.clientId, { to: "kept", at }).catch((err) => console.error(`owner: an answered proposal's row was not marked: ${err?.message ?? err}`));
      }
      if (group) return json({ view: await viewFor(store, who.clientId, who.owner, now()), name: r.name, said: r.said });
      const after = await filesOf(store, who.clientId);
      return json({ html: await screenOf(`tool=${encodeURIComponent(r.name)}`, after, { day: localNow(now(), after.setup?.time_zone ?? after.setup?.timezone ?? "America/Chicago").date }), view: await viewFor(store, who.clientId, who.owner, now()), name: r.name, said: r.said });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  // Build's own buttons (lib/build_answer.js): turned on as it was tried, turned off, or a change said. The request carries the name and what was moved, never the list
  if (body?.build && typeof body.build === "object") {
    if (JSON.stringify(body.build).length > 4096) return json({ say: "That is more than one change can hold. Say it in two." }, 413);
    const at = now(), stamp = at.toISOString(), people = await toGiveTo(), me = { id: who.owner.id ?? OWNER_ID, name: who.owner.name }, set = (key, rows, was) => store.swapInput(who.clientId, key, { ...(key === "own" ? { name: "Your own" } : {}), rows, at: stamp, was });
    for (let tries = 0; tries < 4; tries++) {
      const { inputs } = await filesOf(store, who.clientId);
      if (!inputs?.rows?.length && !inputs?.bills?.length) return json({ say: "Your software is ready once your invoice export is in." }, 404);
      const ai = String(body.build.at ?? "").startsWith("ai:") && who.seat.role === "owner" ? await waitingOf(store, who.clientId, inputs, who.seat) : [];
      const r = buildAnswer(inputs, body.build, { at: stamp, today: localNow(at, inputs.setup?.time_zone ?? inputs.setup?.timezone ?? "America/Chicago").date, me, seat: who.seat, people, drafts: () => draftsOf(ai, inputs) });
      if (r.say) return json({ say: r.say }, r.status ?? 422);
      if (r.as || r.press) return json({ as: r.as, press: r.press, heard: r.heard, missed: r.missed });
      if (r.own && !(await set("own", r.own, inputs.ownAt))) continue;
      if (r.setup) {
        // the list is kept first, so a setup saved by somebody else meanwhile is read again and only this put in it
        const fresh = r.own ? (await filesOf(store, who.clientId)).inputs : inputs, mine = Object.fromEntries(Object.entries(r.setup).filter(([k, v]) => v !== inputs.setup?.[k]));
        if (!(await set("setup", { ...fresh.setup, ...mine }, fresh.setupAt))) { if (!r.own) continue; await saveSetup(store, who.clientId, stamp, (s) => ({ ...s, ...mine })); }
      }
      const from = r.draft ? ai.find((p) => p.id === r.draft) : null;
      if (from) {
        const { lost } = await keepAnswer({ store, clientId: who.clientId, saveSetup, p: from, was: inputs.own, at: stamp, answer: { id: from.id, what: from.change.action, name: from.change.target.key, as: r.name, said: r.moved ? "changed" : "yes", at: stamp } });
        if (lost) return json({ say: "You said no to this at the same moment, so nothing was changed.", view: await viewFor(store, who.clientId, who.owner, now()) }, 409);
        for (const p of [from, ...olderOf(from, ai)]) await store.moveProposal(p.id, who.clientId, { to: "kept", at: stamp }).catch((err) => console.error(`owner: an answered proposal's row was not marked: ${err?.message ?? err}`));
      }
      for (const l of r.logs ?? []) await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", ...l });
      return json({ view: await viewFor(store, who.clientId, who.owner, now()), said: r.said, heard: r.heard, open: r.open });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  // a page of several kept lists (lib/pages.js): looked at on every change, and saved only on the setup it was worked out from
  if (body?.page && typeof body.page === "object") {
    if (JSON.stringify(body.page).length > 32768) return json({ say: "That is more than one page can hold. Make it two pages." }, 413);
    const at = now().toISOString(), keeps = ["keep", "off", "back"].includes(body.page.do), people = await toGiveTo(), me = { id: who.owner.id ?? OWNER_ID, name: who.owner.name };
    for (let tries = 0; tries < 4; tries++) {
      const { inputs } = await filesOf(store, who.clientId);
      const r = pageAnswer(inputs, body.page, { at, seat: who.seat, me, people });
      if (!keeps) return json(lookHtml(r, { href: businessHref }), r.form ? 200 : 422);
      if (r.say) return json({ say: r.say }, 422);
      // drawn first, as it would stand: a page that can't be drawn is never kept, so no address of theirs opens on a fault
      let html = null;
      if (body.page.do !== "off") try { html = await screenOf(businessHref({ page: r.id }), { inputs: { ...inputs, setup: r.setup }, setup: r.setup }); } catch (err) {
        console.error("page: not drawn, not kept", err?.message);
        return json({ say: "That page could not be drawn, so it was not kept. Nothing has changed. Take off the part you added last and try again." }, 422);
      }
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at, was: inputs.setupAt }))) continue;
      if (r.log.detail?.was && r.log.detail.was !== r.name) await saveSetup(store, who.clientId, at, (s) => movedTo(s, r.log.detail.was, r.name));
      await store.log({ client_id: who.clientId, at, trigger: "owner", what: r.log.what, detail: r.log.detail });
      return json({ ...(body.page.do === "keep" ? { html } : {}), view: await firstScreens(), id: r.id, said: r.said });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  // a rule the owner sets (lib/rule_book.js): looked at on every change, kept or switched only when they say so, and only on
  // the files it was worked out from
  if (body?.rule && typeof body.rule === "object") {
    if (JSON.stringify(body.rule).length > 32768) return json({ say: "That is more than one rule can hold. Make it two." }, 413);
    const at = now(), stamp = at.toISOString(), me = { id: who.owner.id ?? OWNER_ID, name: who.owner.name }, people = await toGiveTo();
    for (let tries = 0; tries < 4; tries++) {
      const files = await filesOf(store, who.clientId), { inputs } = files, day = localNow(at, files.setup?.time_zone ?? files.setup?.timezone ?? "America/Chicago").date;
      const r = ruleAnswer(inputs, body.rule, { at: stamp, today: day, me, seat: who.seat, people, soft: body.rule.do === "look" ? await onTheMap(inputs) : null, draw: RULE_DRAW });
      if (body.rule.do === "look") return json({ form: r.form, preview: r.preview, say: r.say }, r.form ? 200 : 422);
      if (r.say) return json({ say: r.say }, 422);
      // the list a gift sits on is kept first: a second try finds it there
      if (r.own) {
        if (!(await store.swapInput(who.clientId, "own", { name: "Your own", rows: r.own, at: stamp, was: inputs.ownAt }))) continue;
        await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.ownLog.what, detail: r.ownLog.detail });
      }
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      for (const l of r.logs) await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", ...l });
      const html = r.id ? await screenOf(`rule=${encodeURIComponent(r.id)}`, await filesOf(store, who.clientId), { day }) : null;
      return json({ html, id: r.id, view: await viewFor(store, who.clientId, who.owner, now()), said: r.said });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  if (body?.work && typeof body.work === "object") {
    // who has a row of a list, and where it stands (lib/work.js): the rows are found again on the list as this person sees
    // it, and the save goes through only on the setup it was worked out from
    const at = now(), stamp = at.toISOString(), people = await toGiveTo(), me = { id: who.owner.id ?? OWNER_ID, name: who.owner.name };
    const day = (setup) => localNow(at, setup?.time_zone ?? setup?.timezone ?? "America/Chicago").date;
    const shown = async (files) => (body.work.today === true ? { view: await firstScreens() } : { html: await screenOf(typeof body.work.at === "string" ? body.work.at : "", files, { day: day(files.setup) }) });
    for (let tries = 0; tries < 4; tries++) {
      const files = await filesOf(store, who.clientId), { inputs } = files;
      const r = workAnswer(inputs, body.work, { at: stamp, today: day(files.setup), me, seat: who.seat, people });
      if (r.say) return json({ say: r.say, ...(r.stale ? await shown(files) : {}) }, r.stale ? 409 : 422);
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
      return json({ ...(await shown(await filesOf(store, who.clientId))), said: r.said });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  if (body?.changes && typeof body.changes === "object") {
    const at = now(), stamp = at.toISOString();
    // kept only on the setup it was worked out from: when another save got there first, it is checked again on that one
    for (let tries = 0; tries < 4; tries++) {
      const { inputs } = await filesOf(store, who.clientId);
      const r = sheetAnswer(inputs, body.changes, { day: stamp.slice(0, 10), seat: who.seat });
      if (r.say) return json({ say: r.say, ...(r.wrong ? { wrong: r.wrong } : {}), ...(r.same ? { same: true } : {}) }, 400);
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
      const more = await ruled(stamp);
      return json({ said: `${r.said}${more}`, undo: r.undo });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  // the weekly report: which lists and which morning, kept only on the setup it was worked out from. Nothing is sent
  if (body?.report && typeof body.report === "object") {
    const at = now(), stamp = at.toISOString();
    for (let tries = 0; tries < 4; tries++) {
      const { inputs } = await filesOf(store, who.clientId);
      const r = reportAnswer(inputs, body.report, { at: stamp });
      if (r.say) return json({ say: r.say }, 422);
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
      const after = await filesOf(store, who.clientId);
      return json({ html: await drawnOn({ report: true }, after, { day: dayAsked(body.report.today, at) }), said: r.said });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  if (body?.paperwork && typeof body.paperwork === "object") {
    // pages made for a whole list (lib/owner_paperwork.js), kept as made: worked out again on the files as they stand at
    // each try, so two people making the same order at one moment get one order and one refusal
    const at = now(), stamp = at.toISOString();
    for (let tries = 0; tries < 4; tries++) {
      const files = await filesOf(store, who.clientId), { inputs } = files;
      const r = makeAnswer(inputs, body.paperwork, { day: dayAsked(body.paperwork.today, at), seat: who.seat });
      if (r.say) return json({ say: r.say, ...(r.at ? { at: r.at } : {}), ...(r.stale ? { stale: true, ...(typeof body.paperwork.at === "string" ? { html: await screenOf(body.paperwork.at, files, { day: dayAsked(body.paperwork.today, at) }) } : {}) } : {}) }, r.stale ? 409 : 400);
      if (!(await store.swapInput(who.clientId, "setup", { rows: r.setup, at: stamp, was: inputs.setupAt }))) continue;
      await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what: r.log.what, detail: r.log.detail });
      if (r.go) return json({ said: r.said, go: r.go });
      const after = await filesOf(store, who.clientId);
      return json({ html: await drawnOn(r.shown, after, { day: dayAsked(body.paperwork.today, at) }), said: r.said });
    }
    return json({ say: "That didn't go through. Try again in a minute." }, 409);
  }
  // what the owner tells Hubris to remember (lib/memory.js): a note or a document kept, or one taken out
  if (body?.memory && typeof body.memory === "object") {
    const at = now();
    const { inputs } = await filesOf(store, who.clientId);
    const r = memoryAnswer(inputs, body.memory, { at: at.toISOString() });
    if (r.say) return json({ say: r.say }, 422);
    await store.putInput(who.clientId, "setup", { rows: r.setup, at: at.toISOString() });
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: r.log.what, detail: r.log.detail });
    const after = await filesOf(store, who.clientId);
    return json({ html: await drawnOn({ told: true }, after), said: r.said });
  }
  const answered = await setupAnswer(store, who.clientId, who.owner, body, now());
  if (answered?.say) return json({ say: answered.say }, 422);
  if (answered) return json({ view: await viewFor(store, who.clientId, who.owner, now()) });
  if (body?.number && typeof body.number === "object") {
    // is that column the number? Their answer, given or changed where the file's columns are shown, or beside a live connection
    const at = now(), kind = String(body.number.kind), heading = String(body.number.heading ?? "").trim().slice(0, 100), is = body.number.is === true;
    if (!numberOfKind(kind) || !heading) return json({ say: "Not here." }, 400);
    await saveSetup(store, who.clientId, at.toISOString(), (s) => ({ ...s, numbers: answerOf(s.numbers, kind, [heading], is) }));
    const { inputs, setup } = await filesOf(store, who.clientId), said = saidFor(setup.numbers, kind), rows = rowsOf(inputs, kind) ?? [], laid = laidOut(rows, kind, said, null, {}, setup.bill_pairs), next = laid.rows, went = movedBy(rows, next, kind);
    // how many are read by it now, or no longer, and how many lines whose places were taken stand by themselves again
    const key = numberOfKind(kind), by = (rs) => rs.filter((r) => r[key] && norm(r.marked?.under) === norm(heading)).length, n = Math.abs(by(next) - by(rows));
    // the lines keep the day they were sent: nothing new came in. Those a connection brought are put together again from their parts
    if (rows.length && next !== rows && !rows.some((r) => r.src)) await store.putInput(who.clientId, kind, { name: inputs.files?.[FILE_OF[kind] ?? kind], rows: next, at: inputs.received?.[FILE_OF[kind] ?? kind] ?? at.toISOString() });
    await joined(at);
    const asking = live ? (await live.connections(who.clientId)).filter((c) => c.state?.numbers?.length) : [], mine = (q) => q.kind === kind && Object.hasOwn(answerOf(null, kind, [q.heading], is)[kind], Object.keys(answerOf(null, kind, [heading], is)[kind])[0]);
    for (const c of asking) await live.keep(c.id, { state: { ...c.state, numbers: c.state.numbers.filter((q) => !mine(q)) }, said: c.state.numbers.filter(mine).reduce((s, q) => s.replace(q.say, ""), c.said ?? "").replace(/\s+/g, " ").trim() || null });
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "number_said", detail: { kind, heading, is } });
    await handleArrival({ store, clientId: who.clientId, kind: "file", now: at });
    return json({ view: await viewFor(store, who.clientId, who.owner, now()), said: [changed(kind, heading, is, n, is ? went.put.length : went.back.length), movedSaid({ ...went, open: laid.open }), kind === "invoices" ? mixedSaid({ rows: next }) : ""].filter(Boolean).join(" "), ...(live ? { live: liveShown(await live.connections(who.clientId), env) } : {}) });
  }
  if (body?.wait && typeof body.wait === "object") {
    // a file that waited on their answer is the wrong one, or no longer wanted: it was never kept, so only the word of it goes
    const at = now().toISOString(), ids = (Array.isArray(body.wait.out) ? body.wait.out : []).filter((x) => typeof x === "string");
    await saveSetup(store, who.clientId, at, (s) => withoutWait(s, ids));
    await store.log({ client_id: who.clientId, at, trigger: "owner", what: "file_left_out", detail: { files: ids.length } });
    return json({ view: await viewFor(store, who.clientId, who.owner, now()), said: ids.length === 1 ? "Left out. Nothing of it was kept." : "Left out. Nothing of them was kept." });
  }
  if (body?.pair && typeof body.pair === "object") {
    // two invoices under one number that a connection read, days apart: one put right, or two (lib/live.js)
    const at = now(), kind = String(body.pair.kind), key = String(body.pair.key ?? "").slice(0, 200), is = body.pair.is === true, open = live ? (await live.connections(who.clientId)).filter((c) => c.state?.pairs?.some((p) => p.kind === kind && p.key === key)) : [];
    if (!open.length) return json({ say: "That is answered already." }, 404);
    await saveSetup(store, who.clientId, at.toISOString(), (s) => ({ ...s, pairs: { ...s.pairs, [kind]: { ...s.pairs?.[kind], [key]: is } } }));
    await joined(at);
    for (const c of open) { const pairs = c.state.pairs.filter((p) => p.kind !== kind || p.key !== key); await live.keep(c.id, { state: { ...c.state, pairs }, said: (c.said ?? "").replace(twosSaid(c.state.pairs.length), pairs.length ? twosSaid(pairs.length) : "").trim() || null }); }
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "pair_said", detail: { kind, is } });
    await handleArrival({ store, clientId: who.clientId, kind: "file", now: at });
    return json({ view: await viewFor(store, who.clientId, who.owner, now()), said: is ? "One, as the newer file has it." : "Two, and both count.", live: liveShown(await live.connections(who.clientId), env) });
  }
  if (body?.one_bill && typeof body.one_bill === "object") {
    // one supplier bill, or two: a pair no number tells apart (lib/one_bill.js), answered where it is shown
    const at = now(), { inputs, setup } = await filesOf(store, who.clientId), on = dayAsked(body.one_bill.today, at);
    // where a connection fills this kind too, it is their own file's lines that are answered for, and all are laid together again
    const all = rowsOf(inputs, "bills") ?? [], mine = (all.some((r) => r.src) ? (await live?.body(who.clientId, "upload/bills"))?.rows : null) ?? all.filter((r) => !r.src);
    const r = pressed(mine, setup.bill_pairs, { id: String(body.one_bill.id ?? ""), is: String(body.one_bill.is ?? ""), on });
    if (r.say) return json({ say: r.say }, 409);
    if (r.rows !== mine) await store.putInput(who.clientId, "bills", { name: inputs.files?.bills, rows: r.rows, at: inputs.received?.bills ?? at.toISOString() });
    await saveSetup(store, who.clientId, at.toISOString(), (s) => ({ ...s, bill_pairs: r.pairs }));
    await joined(at);
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "one_bill_said", detail: { is: String(body.one_bill.is).slice(0, 5) } });
    if (r.rows !== mine) await handleArrival({ store, clientId: who.clientId, kind: "file", now: at });
    const after = await filesOf(store, who.clientId);
    return json({ view: await viewFor(store, who.clientId, who.owner, now()), said: r.said, html: pairsHtml(after.inputs, { day: on }) });
  }
  if (body?.take_out && typeof body.take_out === "object") {
    // a wrong file, taken back out of the history it joined (lib/file_history.js)
    const at = now(), kind = String(body.take_out.kind), { inputs, setup } = await filesOf(store, who.clientId);
    const last = lastFile(inputs, setup, kind);
    if (!last) return json({ say: "There is no file here to take back out." }, 404);
    if (!mayTakeOut(last.by, who.seat, sender.id)) return json({ say: NOT_YOUR_FILE }, 403);
    if (body.take_out.gone === true) {
      // the invoices the newest file left out, said to be voided: they stay on file at nothing (lib/file_history.js voidGone)
      if (kind !== "invoices" || !last.gone?.length) return json({ say: "Those are answered already." }, 404);
      await store.putInput(who.clientId, kind, { name: inputs.files?.[kind], rows: voidGone(rowsOf(inputs, kind), last.gone), at: last.at });
      await saveSetup(store, who.clientId, at.toISOString(), (now) => { const { gone: _gone, ...x } = now.last_files?.[kind] ?? {}; return { ...now, last_files: { ...now.last_files, [kind]: x } }; });
      await joined(at);
      await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "invoices_voided", detail: { invoices: last.gone.map((g) => g.no) } });
      opened.did = { kind, says: `said ${last.gone.length === 1 ? "an invoice" : `${last.gone.length} invoices`} missing from ${last.name} ${last.gone.length === 1 ? "is" : "are"} voided` };
      return json({ view: await viewFor(store, who.clientId, who.owner, now()), said: `${last.gone.length === 1 ? "That invoice counts" : `Those ${last.gone.length} invoices count`} for nothing now. Taking ${last.name} out brings ${last.gone.length === 1 ? "it" : "them"} back.` });
    }
    const rows = last.first ? [] : takeOut(rowsOf(inputs, kind)), gone = last;
    const out = await takeFileOut({ store, clientId: who.clientId, at: at.toISOString(), me: sender, rowsOf, files: () => filesOf(store, who.clientId), saveSetup: (change) => saveSetup(store, who.clientId, at.toISOString(), change) }, kind, last, rows,
      (s) => { const { [kind]: _asked, ...pictures } = s.pictures ?? {}; return { ...s, ...orderBack(s.day_order, kind, gone, last.first), ...(s.pictures ? { pictures } : {}) }; });   // the wrong file may have come with the wrong answer
    if (!out) return json({ say: "A newer file came in at the same moment, so nothing was taken out. Look at it again.", view: await viewFor(store, who.clientId, who.owner, now()) }, 409);
    await joined(at);
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "file_out", detail: { kind, name: gone.name, lines: gone.lines } });
    opened.did = { kind, says: `took ${gone.name} back out` };
    await handleArrival({ store, clientId: who.clientId, kind: "file", now: at });
    return json({ view: await viewFor(store, who.clientId, who.owner, now()), said: `Taken out: ${last.name}. ${rows.length ? `You have ${rows.length.toLocaleString("en-US")} lines, as before it came.` : "Send the right one when you have it."}`, back: { drop: at.toISOString() } });
  }
  if (body?.drop && typeof body.drop === "object") {
    // everything they have, in one go (lib/pile_door.js): each file Hubris has a reader for goes through the door below as if sent alone
    if ((Array.isArray(body.drop.files) ? body.drop.files : []).reduce((t, f) => t + (Array.isArray(f?.sheets) ? f.sheets : []).reduce((x, y) => x + String(y?.text ?? "").length, 0), 0) > MAX_FILE_CHARS) return json({ say: PILE_TOO_BIG }, 413);
    const at = now(), stamp = at.toISOString(), book = await store.layouts?.().catch(() => null) ?? null;
    const r = await dropDoor({
      store, clientId: who.clientId, at: stamp, day: localDay((await filesOf(store, who.clientId)).setup, at), business: who.owner.business ?? "", rowsOf, me: sender, seat: who.seat, reads, readers: standsOn, files: () => filesOf(store, who.clientId),
      read: (text, more) => readAnyFile(text, { book, client: who.clientId, ...more }), saveSetup: (change) => saveSetup(store, who.clientId, stamp, change), swap: (change) => saveSetup(store, who.clientId, stamp, change),
      file: async (one) => { const res = await answer(request, { ...how, body: { file: one }, quiet: true, tell: () => {} }); return { status: res.status, body: await res.json() }; },
      after: async (what, detail) => {
        const names = detail.names ?? [], these = names.length > 3 ? `${names.length} files` : names.length ? `${names.slice(0, -1).join(", ")}${names.length > 1 ? " and " : ""}${names.at(-1)}` : "files", says = { drop_in: `sent ${these}`, drop_out: `took ${these} back out`, files_back: `put ${these} back`, drop_answered: "answered a question about a file" }[what]; if (says) opened.did = { kind: null, says };
        await joined(at); await store.log({ client_id: who.clientId, at: stamp, trigger: "owner", what, detail });
        const { inputs } = await filesOf(store, who.clientId); if (inputs) { await handleArrival({ store, clientId: who.clientId, kind: "file", now: at }); await deliverQuietly({ store, env, clientId: who.clientId, now: at }); }
        return viewFor(store, who.clientId, who.owner, now());
      },
    }, body.drop);
    return json(r.body, r.status);
  }
  // what the three rooms took away (the Ask box, ordering, bookings, a pasted order, "Take this over") is not here
  if (!body?.file || typeof body.file !== "object") return json({ say: "Not here." }, 400);
  const text = String(body?.file?.text ?? "");
  if (!text.trim()) return json({ say: "That file is empty." }, 422);
  if (text.length > MAX_FILE_CHARS) return json({ say: TOO_BIG }, 413);
  // the owner's answer to "which column is the customer?", by each column's heading, where the file asked it
  const picks = body.file.picks && typeof body.file.picks === "object" ? Object.fromEntries(Object.entries(body.file.picks).filter(([, v]) => typeof v === "string").map(([k, v]) => [k, v.slice(0, 100)])) : null;
  const book = await store.layouts?.().catch(() => null) ?? null;
  // what this file does on its way through, stage by stage, as each is done (lib/passage.js)
  const pass = startPassage({ name: String(body.file.name ?? "your file"), tell }), sent = sentId(body.file.sent);
  await pass.start();
  const before = await filesOf(store, who.clientId);
  // what they have said before of a heading that only suggests a number, and what they say of one now (lib/number_said.js)
  let numbers = before.setup.numbers ?? null, got = readAnyFile(text, { book, picks, client: who.clientId, numbers, days: ordersOf(before.setup) });
  // a job board with prices on it is no sales: it goes in as a list of theirs
  if ((got.kind === "invoices" || got.kind === "statement") && !picks && !quiet && isTheirWork(String(body.file.name ?? ""), text, got.kind)) return json({ say: "This is work under way.", theirs: true }, 422);
  // where a connection fills this kind too, their own lines are taken as they sent them, not as laid together with its lines
  const both = rowsOf(before.inputs, got.kind)?.some((r) => r.src) ? (await live?.body(who.clientId, `upload/${got.kind}`))?.rows : null;
  const mine = both ?? rowsOf(before.inputs, got.kind)?.filter((r) => !r.src), kept = numberOfKind(got.kind) ? mine : null, whys = Object.fromEntries(columnsOf(got.rows).map((h) => [norm(h), judged(got.kind, kept, got.rows, h)]));
  for (const n of got.number ?? []) { const k = norm(n.heading); if (!whys[k] || (n.why && whys[k] === NO_FIGURE)) whys[k] = n.why; }
  let sure = surely(numbers, got.kind);
  // a file that is asked about isn't kept, but that it came is: Today says it waits, and how far the invoices reach meanwhile (lib/waiting.js)
  const ask = async (say, pick, { n = 1, heads = [], undated = false, told = false } = {}) => {
    const mark = { ...waitMark({ kind: got.kind, name: body.file.name, text, rows: undated ? [] : got.rows, at: now().toISOString(), n, heads }), ...(told ? { told } : {}) };
    await saveSetup(store, who.clientId, mark.at, (s) => withWait(s, mark)).catch((err) => console.error(`owner: a waiting file not noted: ${err?.message ?? err}`));
    // every question names its file: several may be waiting at once
    return json({ say: say.includes(mark.name) ? say : `${mark.name}: ${say}`, pick: { ...pick, waits: mark.id } }, 422);
  };
  if (picks?.numbers && numberOfKind(got.kind)) {
    // one of them is the number, or none: said once, of every column that was there to choose
    const own = picks[numberOfKind(got.kind)], open = (hs) => hs.filter((h) => !clearNumber(got.kind, h));
    numbers = answerOf(numbers, got.kind, open(Object.keys(whys).map((k) => columnsOf(got.rows).find((h) => norm(h) === k) ?? got.number?.find((x) => norm(x.heading) === k)?.heading ?? k)), false);
    if (own) numbers = answerOf(numbers, got.kind, open([own]), true, Boolean(whys[norm(own)]));
    sure = own ? [norm(own)] : [];
    got = readAnyFile(text, { book, picks, client: who.clientId, numbers, days: ordersOf(before.setup) });
  }
  if (!got.kind) {
    // a list of their own, or a kind under other headings, is no sales file to ask four columns of: it goes in as a drop does (lib/pile_door.js)
    if (!picks && !quiet && goesIn(String(body.file.name ?? "Your file"), text, got.pick ? got.pick.missing ?? [] : null, (t, more) => readAnyFile(t, { book, client: who.clientId, ...more }))) return json({ say: got.ask ?? pickSay(got.pick), theirs: true }, 422);
    if (got.pick) {
      const ai = await askColumns({ db, clientId: who.clientId, pick: got.pick, text, makeAnthropic: makeReader, now: now() });
      got.pick.suggest = { ...got.pick.suggest, ...ai.picks };
    }
    return got.pick ? ask(pickSay(got.pick), got.pick) : json({ say: got.ask }, 422);
  }
  // dates that read either way, and nothing in the file to tell by: the owner says, before a line is kept
  if (got.twoWays && !(picks?.dates === "day" || picks?.dates === "month")) {
    const day = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
    return ask("Every date in this file could be read two ways. Tell me which is right, then read the file.", { missing: [], headings: [], picks, dates: { said: got.twoWays.said, month: day(got.twoWays.month), day: day(got.twoWays.day) } }, { undated: true });
  }
  // no number read for the invoice, the bill or the order, and a column that looks like one: asked about before a line is
  // kept, since without it a line put right later is counted beside the one it puts right (lib/headings.js)
  // and over the lines sent before it as well: a customer's number is there once in each week's file. What they said of a
  // heading is put to the lines already here too, so it mends what was read before
  const said = saidFor(numbers, got.kind), laid = laidOut(mine, got.kind, said, got.rows, fixesIn(picks), before.setup.bill_pairs), { rows: has, fresh: rows } = laid, back = picks?.numbers ? null : laid.doubt ?? cameBack(got.kind, has, rows, said, sure) ?? (got.kind === "invoices" ? untried(has, rows, said) : null);
  if (rows !== got.rows) { got.rows = rows; for (const x of new Set([got, got.read])) if (x?.headings) x.headings = headingsBy(x.headings, rows, got.kind); }
  if (back?.why) whys[norm(back.heading)] = back.why;
  const number = picks?.numbers ? null : numberAsked(text, got.kind, got.read?.headings ?? got.headings, { said, whys, back });
  if (number) return ask(numberSay(got.kind, number), { ...number, picks }, { heads: number.headings });
  if (got.read) got.read.numbers = numbersLeft(text, got.read.headings, got.kind);
  // a paid day is believed up to today; one still to come is kept on its line, not counted, and said by name
  if (got.kind === "invoices") { const doubt = doubtPaid(got.rows, now().toISOString().slice(0, 10)); if (doubt.said.length) { got.rows = doubt.rows; got.notes = [...(got.notes ?? []), ...doubt.said]; } }
  await pass.read(got);
  const at = now();
  // the first file of a business still in setup marks setup begun, so the screen stays until "Open Today"
  if (!before.inputs && !before.setup.steps) {
    await store.putInput(who.clientId, "setup", { rows: { ...before.setup, business: before.setup.business ?? who.owner.business ?? "", steps: {} }, at: at.toISOString() });
  }
  // a newer file joins the lines sent before it, each counted once (lib/file_history.js)
  // where a connection fills this kind too (lib/live_run.js), the owner's own lines are joined, and the connection's
  // are laid together with them again just below
  // a supplier goes by the name the other files already give it (lib/one_supplier.js)
  const held = asHeld(got, before.inputs);
  got.rows = held.rows;
  const older = picks?.older === "yes" ? null : olderCount(got.kind, got.rows, has);
  if (older) {
    // the newer count stays in use until the owner says otherwise: a day typed wrong in it is theirs to put right
    const day = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
    return json({ say: `${String(body.file.name ?? "This file")}: this count is from ${day(older.day)}. The one in use is newer, from ${day(older.inUse)}, so it stays and nothing changed.`, pick: { missing: [], headings: [], picks, older: true } }, 422);
  }
  // one with older and newer days in it is judged item by item
  const inUse = before.inputs?.files?.[FILE_OF[got.kind] ?? got.kind] ?? null, mixed = picks?.older === "yes" ? { rows: got.rows, kept: 0 } : newestCounts(got.kind, got.rows, has, inUse);
  // sales with no invoice numbers are taken all at once, on one press, or not added (lib/whole_set.js)
  const called = String(body.file.name ?? `${got.kind}.csv`).slice(0, 200), stood_ = has?.length ? { name: before.inputs.files?.[got.kind], rows: has } : null;
  const beside = Boolean(both) || Boolean(got.kind === "invoices" && rowsOf(before.inputs, "invoices")?.some((r) => r.src)), today = localDay(before.setup, at);
  const set = got.kind === "invoices" ? setOf(has, mixed.rows, { today, beside, told: before.setup.waiting?.some((w) => (w.away || w.told) && w.id === idOf(text)) }) : null;
  // which column is the number holds whether or not this file goes in: the next one is judged by it
  const heardNumbers = async () => { if (numbers && numbers !== before.setup.numbers) await saveSetup(store, who.clientId, at.toISOString(), (s) => ({ ...s, numbers: { ...s.numbers, [got.kind]: { ...s.numbers?.[got.kind], ...numbers[got.kind] } } })); };
  if (set) await heardNumbers();
  // and it mends the lines already here at once, since this file may never go in
  const mended = set && picks?.numbers && !beside && mine?.length ? laidOut(mine, got.kind, said).rows : mine, isMended = mended !== mine && (mended.length !== mine.length || mended.some((r, i) => r !== mine[i]));
  if (isMended) {
    await store.putInput(who.clientId, got.kind, { name: before.inputs.files?.[got.kind], rows: mended, at: before.inputs.received?.[got.kind] ?? at.toISOString() });
    await handleArrival({ store, clientId: who.clientId, kind: "file", now: at });
  }
  const healed = !isMended ? "" : [movedSaid({ ...movedBy(mine, mended, got.kind) }), mixedSaid({ rows: mended })].filter(Boolean).join(" ");
  if (set?.away) {
    await saveSetup(store, who.clientId, at.toISOString(), (s) => withWait(s, { ...waitMark({ kind: got.kind, name: body.file.name, text, rows: got.rows, at: at.toISOString() }), away: { no: set.no, beside } }));
    return json({ say: setAway(called, set, healed), away: set.away }, 422);
  }
  const put = set ? replaced(stood_, { name: called, rows: mixed.rows, n: laid.n }) : null;
  // the press is for the sales as the question showed them: where they moved on since, it is asked again
  const shown = `yes ${before.inputs?.received?.invoices ?? ""}`;
  if (put && !nothingNew(put) && picks?.set !== shown) {
    const others = before.inputs.rows.filter((r) => r.paper || r.made), q = setAsk(has, mixed.rows, set, keptOn(ontOf(before.inputs), ontOf({ ...before.inputs, rows: [...put.rows, ...others] }), before.inputs));
    return ask([q.say, healed].filter(Boolean).join(" "), { missing: [], headings: [], picks, set: { yes: shown, lines: q.lines } }, { told: Boolean(set.late) });
  }
  // a file with no bill numbers is a picture of its days: whether it holds all of them is asked, and a yes remembered of files laid
  // out alike. One with only some of the days they have is not added: which of its bills are new ones, nobody can tell
  const layout = layoutOf(got.read?.headings ?? got.headings), part = picks?.whole === "no", holds = picks?.whole === "yes" ? true : null;
  const pic = part ? null : holds ?? before.setup.pictures?.[got.kind]?.[layout] ?? null;
  const all = put ?? addFile(stood_, { kind: got.kind, name: called, rows: mixed.rows, n: laid.n }, fixesIn(picks), said, sure, { back: backIn(picks), ...(got.kind === "bills" ? { pic, picked: holds != null, known: knownDays(before.setup.bill_pairs) } : {}) });
  if (all.did?.whole && part) {
    await saveSetup(store, who.clientId, now().toISOString(), (s) => { const { [layout]: _yes, ...known } = s.pictures?.[got.kind] ?? {}; return { ...withWait(s, { ...waitMark({ kind: got.kind, name: body.file.name, text, rows: got.rows, at: now().toISOString() }), away: true }), ...(s.pictures ? { pictures: { ...s.pictures, [got.kind]: known } } : {}) }; });
    return json({ say: awaySaid(String(body.file.name ?? "Your file").slice(0, 200), all.did.whole), away: { from: all.did.whole.from, to: all.did.whole.to } }, 422);
  }
  if (all.did?.whole) return ask(wholeAsk(all.did.whole).say, { missing: [], headings: [], picks, whole: wholeAsk(all.did.whole) });
  // the same item for the same one at another figure, and no number to say which it is: asked, never counted twice
  // and what a file that ends before theirs do would change back, asked line by line, with one press for all
  if (!put && (all.did?.unsure || all.did?.older || laid.open.length)) {
    const { fixes, ...q } = unsureAsk(all.did?.unsure ?? [], all.did?.older, laid.open);
    return ask(q.say, { missing: [], headings: [], picks, ...(fixes.length ? { fixes } : {}), ...(q.back ? { back: q.back } : {}) }, { n: fixes.length + (q.back?.lines.length ?? 0) });
  }
  // two lines one or apart now only because of what this file showed or they answered: told with the rest it put right
  const went = movedBy(mine, has, got.kind), alsoSaid = movedSaid(went);
  if (alsoSaid) all.note = [all.note, alsoSaid].filter(Boolean).join(" ");
  if (went.put.length || went.back.length) all.did = { ...all.did, also: went };
  // a bill they said is one they had stays that way when either comes again, and new ones like it are asked about (lib/one_bill.js)
  if (got.kind === "bills") {
    const last = lastDay(has, today), was = before.setup.bill_pairs;
    all.rows = settled(all.rows, was);
    const pairs = (now) => keptBills(all.rows, withFound(toldApart(now, mixed.rows, last), all.did?.twice, String(body.file.name ?? "a newer file").slice(0, 200)));
    if (pairs(was) !== was) await saveSetup(store, who.clientId, at.toISOString(), (s) => ({ ...s, bill_pairs: pairs(s.bill_pairs) }));
  }
  await pass.beside(all, has, inUse, mixed.kept, held.spelled);
  // what it says is unpaid was so on the last day of the sales they had that day, and on none a later file brings
  if (got.kind === "receivables") all.rows = speaksTo(all.rows, lastDay(before.inputs?.rows, today));
  const sentAt = await store.putInput(who.clientId, got.kind, { name: all.name.slice(0, 240), rows: all.rows, at: at.toISOString() });
  // from here on the lines are kept: whatever goes wrong after this, the owner is told that they are
  try {
  const logged = await noted(store, { client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "file_in", detail: { kind: got.kind, name: String(body.file.name ?? "").slice(0, 200), lines: got.rows.length, ...(sent ? { sent } : {}) } });
  // the page asks for this sending by its name (lib/arrived.js): where the log could not say it came, the setup does
  if (!logged && sent) await saveSetup(store, who.clientId, at.toISOString(), (s) => ({ ...s, last_sent: { sent, kind: got.kind, lines: got.rows.length, at: at.toISOString() } }));
  if (before.setup.waiting?.length) await saveSetup(store, who.clientId, at.toISOString(), (s) => withoutWait(s, { id: idOf(text), kind: got.kind, text, rows: got.rows, all: all.rows }));
  // what this file taught about how files are laid out, kept for every client: the names, never a value
  if (got.learned?.length) {
    await store.putLayouts?.(got.book, at.toISOString());
    await store.log({ client_id: who.clientId, at: at.toISOString(), trigger: "owner", what: "layout_learned", detail: { names: got.learned } });
  }
  if (holds) await saveSetup(store, who.clientId, at.toISOString(), (setup) => ({ ...setup, pictures: { ...setup.pictures, [got.kind]: { ...setup.pictures?.[got.kind], [layout]: true } } }));
  await heardNumbers();
  // the order this file's dates were in settles the next one whose dates read either way
  if (got.order) await saveSetup(store, who.clientId, at.toISOString(), (s) => ({ ...s, day_order: { ...s.day_order, [got.kind]: orderKept(s.day_order?.[got.kind], got.order, body.file.name) } }));
  if (DATED_KINDS.includes(got.kind)) {
    const record = { name: String(body.file.name ?? "your file").slice(0, 200), lines: got.rows.length, at: sentAt, by: sender, first: !has?.length, ...(all.gone ? { gone: all.gone } : {}), ...(all.did?.set ? { set: all.did.set } : {}), was: has?.length ? { name: before.inputs.files?.[got.kind] ?? null, at: before.inputs.received?.[got.kind] ?? at.toISOString() } : null };
    await saveSetup(store, who.clientId, at.toISOString(), (setup) => ({ ...setup, files_sent: sentOf(setup), last_files: { ...(setup.last_files ?? {}), [got.kind]: record } }));
  }
  if (!quiet) await saveSetup(store, who.clientId, at.toISOString(), (s) => addSent(s, [{ name: String(body.file.name ?? "your file").slice(0, 200), kind: got.kind, rows: [{ lines: got.rows.length, to: got.kind, says: `${got.rows.length.toLocaleString("en-US")} ${got.rows.length === 1 ? "line" : "lines"} of ${KINDS_SAID[got.kind]}` }] }], { at: sentAt, by: sender }));
  // one of a pile: what comes after a file comes once, after the last of them
  if (quiet) return json({ read: { kind: got.kind, lines: got.rows.length, notes: [...(all.note ? [all.note] : []), ...(got.notes ?? [])] } });
  // a folder or a table behind this kind too: laid together with the file now, and by the hourly pass if that fails
  await joined(at);
  // lists of theirs that came before the first sales or bills name who is in them
  if (before.setup.pile && !has?.length) { const { inputs } = await filesOf(store, who.clientId), had = namedOn(before.inputs ? ontOf(before.inputs) : null); await saveSetup(store, who.clientId, at.toISOString(), (s) => linkAgain(s, ontOf({ ...inputs, setup: s }), had)); }
  // the agent reads it now, inside this request; a failure is in the client's log and shows on Home
  let ont = null;
  await handleArrival({ store, clientId: who.clientId, kind: "file", now: at, look: async (stage, x) => {
    if (stage === "map") { ont = ontOf(x.inputs); await pass.laid(ont, mapBefore(before.inputs)); } else await pass.lists({ ...x, soft: built ? (await built.store.pieces(who.clientId).catch(() => [])).filter((p) => p.on != null && !p.taken_out_at).length : 0, moved: movedBetween(before.inputs, x.inputs) }, ont, readsOf(x.inputs, ont));
  } });
  // what the run has for the owner (a win, a move needing their yes) goes out now; what can't waits for the catch-up
  await deliverQuietly({ store, env, clientId: who.clientId, now: at });
  const view = await viewFor(store, who.clientId, who.owner, now());
  const moved = await keepPassage({ store, clientId: who.clientId, pass, view, at, sent });
  const { inputs: stood } = await filesOf(store, who.clientId), pairs = got.kind === "bills" ? openPairs(openBills(stood?.bills, stood?.setup?.bill_pairs)) : [];
  return json({ view, moved, read: { kind: got.kind, lines: got.rows.length, ...(pairs.length ? { pairs: { list: pairs, html: pairsHtml(stood, { day: dayAsked(null, at) }) } } : {}), notes: [...(all.note ? [all.note] : []), ...(got.notes ?? [])],
    // another kind of file came first: kept, and setup still starts from the sales
    ...(got.kind !== "invoices" && !before.inputs?.rows?.length ? { needs: stillNeeds(got.kind) } : {}) } });
  } catch (err) {
    if (err instanceof Stale) throw err;
    console.error("owner: after a file was saved:", err);
    return json({ say: savedSay(got.rows.length), saved: true }, 500);
  }
}
