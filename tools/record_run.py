#!/usr/bin/env python3
"""Write what happened in a run into its run.json, one step at a time (docs/agents/INNER_LOOP.md).

    python3 tools/record_run.py <run> step <agent> --summary "..." --why "..."
                                 [--number "name|value|unit|label" ...] [--tokens N]
                                 [--started TIME] [--finished TIME] [--passes N]
    python3 tools/record_run.py <run> send-back --topic "..." --reason "..."
    python3 tools/record_run.py <run> disagree --topic "..." --winner "..." --reason "..."
    python3 tools/record_run.py <run> outcome --actual DOLLARS [--baseline DOLLARS] [--censored-days N]
    python3 tools/record_run.py <run> finish [--status ok|stuck|failed] [--note "..."] [--why-none "..."]

The inner loop is run by whoever starts the agents. This is how they keep the record, so that
no field of the table in docs/history/SUPPLY_VARIABILITY.md section 6.3 is typed by hand:

    step       one agent has finished. Adds it to `agents_run`, sets its entry in `conclusions`
               (the last word of an agent that ran twice stands) and adds its tokens to `cost`.
               The red team's tokens are the checking tokens. `passes` is read from checker.txt:
               how many checker passes that agent's text needed.
    send-back  the red team said "fix first". Counts it (the cap is 2, O7), notes its time (a
               send-back starts a new round, and the cap of 3 checker passes is per round) and writes
               the disagreement down, with the red team as the side that prevailed.
    disagree   two agents disagreed about something else. Says who prevailed and why.
    outcome    the actual dollars are in. Refused until the prediction is sealed. The baseline
               is the naive method's prediction unless another is given.
    finish     sets the status and the finish time, then checks the run like check_run.py and
               exits 0 only when the run is valid (and, for `ok`, clean). A run that does not
               check is not finished: its record stays a draft, to be put right and finished again.

Times are UTC, like 2026-11-27T09:30:00Z. A key number's label is measured, sourced or inference.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import agent_check  # noqa: E402
import check_run  # noqa: E402
import new_run  # noqa: E402

CHECKING_AGENTS = ("feynman-red-team",)
# The text each agent writes, as checker.txt names it. Any other agent writes notes/<agent>.md.
TEXT_OF = {"feynman-red-team": "verdict.md", "jobs-product-designer": "client_view.md"}


def load(folder: Path) -> dict:
    run = check_run.read_json(folder / "run.json")
    if not isinstance(run, dict):
        raise ValueError(f"{folder}: run.json is missing or does not parse")
    if run.get("status") in new_run.STATUSES:
        raise ValueError(f"{folder}: the run is finished ({run['status']}), and a finished record is not edited")
    return run


def parse_number(text: str) -> dict:
    """`name|value|unit|label` as a key number."""
    parts = [part.strip() for part in text.split("|")]
    if len(parts) != 4 or not parts[0]:
        raise ValueError(f"--number {text!r}: write name|value|unit|label")
    try:
        value = float(parts[1].replace(",", "").lstrip("$"))
    except ValueError:
        raise ValueError(f"--number {text!r}: {parts[1]!r} is not a number") from None
    if parts[3] not in check_run.LABELS:
        raise ValueError(f"--number {text!r}: the label is one of {', '.join(check_run.LABELS)}")
    return {"name": parts[0], "value": int(value) if value.is_integer() else value, "unit": parts[2], "label": parts[3]}


def passes_of(folder: Path, agent: str) -> int:
    """How many checker passes the agent's text has had, at least 1."""
    text = TEXT_OF.get(agent, f"{agent}.md")
    logged = check_run.checker_passes(folder)
    return max([len(entries) for target, entries in logged.items() if target.split(" ")[0] == text] or [1])


def step(folder: Path, agent: str, summary: str, why: str, numbers: list[str] | None = None, tokens: int | None = None,
         started: str | None = None, finished: str | None = None, passes: int | None = None) -> dict:
    run = load(folder)
    if agent not in agent_check.AGENTS:
        raise ValueError(f"{agent!r} is not one of the nine agents")
    if not summary.strip() or not why.strip():
        raise ValueError("a step needs --summary and --why")
    finished = finished or new_run.now()
    earlier = [e.get("finished") for e in run["agents_run"] if isinstance(e, dict) and e.get("finished")]
    started = started or (earlier[-1] if earlier else run["started_at"])
    a, b = check_run.parse_time(started), check_run.parse_time(finished)
    if a is None or b is None or b < a:
        raise ValueError(f"--started {started} and --finished {finished} are not two UTC times in order")
    if tokens is not None and tokens < 0:
        raise ValueError("--tokens is a whole number from 0")
    entry = {"agent": agent, "started": started, "finished": finished, "passes": passes or passes_of(folder, agent)}
    run["agents_run"].append(entry)
    run["conclusions"][agent] = {
        "summary": summary.strip(),
        "key_numbers": [parse_number(n) for n in numbers or []],
        "why": why.strip(),
    }
    if tokens is not None:
        cost = run["cost"]
        cost["tokens_total"] = (cost["tokens_total"] or 0) + tokens
        cost["tokens_checking"] = (cost["tokens_checking"] or 0) + (tokens if agent in CHECKING_AGENTS else 0)
    new_run.write_json(folder / "run.json", run)
    return entry


def disagree(folder: Path, topic: str, winner: str, reason: str, send_back: bool = False, at: str | None = None) -> dict:
    run = load(folder)
    if not all(text.strip() for text in (topic, winner, reason)):
        raise ValueError("a disagreement needs --topic, --winner and --reason")
    if send_back:
        run["loop"]["red_team_send_backs"] = int(run["loop"].get("red_team_send_backs") or 0) + 1
        # The time starts a new round of checker passes (check_run.rounds). A run recorded before
        # send-backs were timed has none, and its passes count as one round.
        if run["loop"].get("send_back_at") is not None or run["loop"]["red_team_send_backs"] == 1:
            run["loop"].setdefault("send_back_at", []).append(at or new_run.now())
    item = {"topic": topic.strip(), "winner": winner.strip(), "reason": reason.strip()}
    run["disagreements"]["items"].append(item)
    with (folder / "disagreements.md").open("a", encoding="utf-8") as fh:
        heading = "Sent back by the red team" if send_back else "Disagreement"
        fh.write(f"## {heading}: {item['topic']}\n\n- Who prevailed: {item['winner']}\n- Why: {item['reason']}\n\n")
    new_run.write_json(folder / "run.json", run)
    return item


def outcome(folder: Path, actual: float, baseline: float | None = None, censored_days: int = 0, at: str | None = None) -> dict:
    run = load(folder)
    prediction = run["prediction"]
    if not prediction.get("sealed_hash"):
        raise ValueError("the prediction is not sealed: seal it first (check_run.py <run> --seal VALUE LOW HIGH NAIVE)")
    stored = check_run.read_json(folder / "outcome.json") or {}
    if stored.get("actual_dollars") is not None:
        raise ValueError("the outcome is already recorded, and it is not replaced")
    base = prediction["naive_baseline"] if baseline is None else baseline
    result = {
        "actual_dollars": round(float(actual), 2),
        "baseline_dollars": round(float(base), 2),
        "vs_baseline": round(float(actual) - float(base), 2),
        "censored_days": censored_days,
        "graded_at": at or new_run.now(),
    }
    new_run.write_json(folder / "outcome.json", result)
    return result


def finish(folder: Path, status: str = "ok", note: str = "", why_none: str = "", at: str | None = None) -> check_run.Report:
    run = load(folder)
    if status not in new_run.STATUSES:
        raise ValueError(f"--status is one of {', '.join(new_run.STATUSES)}")
    run["status"] = status
    run["finished_at"] = at or new_run.now()
    if note.strip():
        run["cost"]["note"] = note.strip()
    prediction = run["prediction"]
    if why_none.strip() and not prediction.get("sealed_hash"):
        prediction["why_none"] = why_none.strip()
    started, sealed = check_run.parse_time(run["started_at"]), check_run.parse_time(prediction.get("sealed_at"))
    if started and sealed and run["cost"].get("cycle_time_upload_to_first_dollar") is None:
        # The first dollar figure of a run is its sealed prediction.
        run["cost"]["cycle_time_upload_to_first_dollar"] = int((sealed - started).total_seconds())
    path = folder / "run.json"
    draft = path.read_text(encoding="utf-8")
    new_run.write_json(path, run)
    r = check_run.check(folder, write=False)
    if not r.valid:
        # Not finished after all: the record goes back to a draft, so it can be put right.
        path.write_text(draft, encoding="utf-8")
        return r
    return check_run.check(folder)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Write what happened in a run into its run.json.")
    parser.add_argument("folder", help="a run folder: runs/<client-code>/<YYYY-MM-DD>_<run-id>")
    sub = parser.add_subparsers(dest="command", required=True)
    p = sub.add_parser("step", help="one agent has finished")
    p.add_argument("agent", choices=agent_check.AGENTS)
    p.add_argument("--summary", required=True, help="what the agent concluded, in a sentence")
    p.add_argument("--why", required=True, help="why it concluded that")
    p.add_argument("--number", action="append", default=[], metavar="name|value|unit|label", help="a key number (repeat for more)")
    p.add_argument("--tokens", type=int, help="the tokens the agent used")
    p.add_argument("--started", help="default: when the last agent finished, or when the run started")
    p.add_argument("--finished", help="default: now")
    p.add_argument("--passes", type=int, help="default: the checker passes on its text in checker.txt")
    for name, text in (("send-back", "the red team said fix first"), ("disagree", "two agents disagreed")):
        p = sub.add_parser(name, help=text)
        p.add_argument("--topic", required=True, help="what it was about")
        p.add_argument("--reason", required=True, help="why that side prevailed")
        if name == "disagree":
            p.add_argument("--winner", required=True, help="who prevailed")
    p = sub.add_parser("outcome", help="the actual dollars are in")
    p.add_argument("--actual", type=float, required=True, help="the actual dollars")
    p.add_argument("--baseline", type=float, help="default: the naive method's sealed prediction")
    p.add_argument("--censored-days", type=int, default=0, help="sold-out days inside the graded days (default 0)")
    p = sub.add_parser("finish", help="set the status, then check the run")
    p.add_argument("--status", default="ok", choices=new_run.STATUSES)
    p.add_argument("--note", default="", help="what the token count covers, or why there is none")
    p.add_argument("--why-none", default="", help="why the run has no sealed prediction")
    args = parser.parse_args(argv)

    folder = Path(args.folder)
    if not folder.is_dir():
        print(f"record_run: {folder}: no such run folder", file=sys.stderr)
        return 2
    try:
        if args.command == "step":
            entry = step(folder, args.agent, args.summary, args.why, args.number, args.tokens, args.started, args.finished, args.passes)
            print(f"recorded {entry['agent']}: {entry['started']} to {entry['finished']}, {entry['passes']} checker pass(es)")
        elif args.command == "send-back":
            disagree(folder, args.topic, "feynman-red-team", args.reason, send_back=True)
            print(f"recorded a send-back: {args.topic}")
        elif args.command == "disagree":
            disagree(folder, args.topic, args.winner, args.reason)
            print(f"recorded a disagreement: {args.topic}")
        elif args.command == "outcome":
            result = outcome(folder, args.actual, args.baseline, args.censored_days)
            print(f"recorded the outcome: actual ${result['actual_dollars']:,.2f}, {result['vs_baseline']:+,.2f} against the baseline")
        else:
            r = finish(folder, args.status, args.note, args.why_none)
            print("\n".join(check_run.report_lines(r, str(folder))))
            if not r.valid:
                print(f"record_run: {folder} is still a draft: put the problems right, then finish it again", file=sys.stderr)
            return 0 if r.valid and (args.status != "ok" or r.clean) else 1
    except ValueError as err:
        print(f"record_run: {err}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
