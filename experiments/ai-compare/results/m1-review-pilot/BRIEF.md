# A review experiment, tried twice (M1, 2026-12-12)

The user asked M1 to try, before writing a proposal, a review experiment
in place of the debugging ones of PLAN 5.37: the AI is given the code
with a planted mistake and asked only to review it, with no report of a
symptom. What is measured is whether it misses the mistake. This try is
2 sessions: D4 (a failing log command is hidden) in N and in ShlJS.

Talk to the user in Japanese. The user may follow you over Remote
Control, so make each closing message stand on its own.

## The folders (made by M1; do not change them)

- `R4-n-1/` and `R4-shljs-1/` in this folder: D4 as
  `/Users/shima/Claude/shljs/experiments/ai-compare/setup-debug.sh` makes
  it, with `REPORT.md` and `start-like-new-server.sh` removed.

## What to do

1. Read `get_usage`; start only if the 5-hour usage is 70 % or less and
   the weekly one 80 % or less.
2. Run the 2 sessions one at a time, R4-n-1 first: each a new
   general-purpose subagent (model claude-opus-5-5, default effort), with
   only the prompt below (DIR = the folder's absolute path), and nothing
   else.
3. After each, save in this folder:
   - `NAME.review.md`: the subagent's final report, as it gave it.
   - `NAME.result.md`: total_tokens, tool uses and duration_ms (from the
     Agent result, or from the task notification if it ran in the
     background).
   - `NAME.transcript.jsonl`: its transcript, from
     `~/.claude/projects/-Users-shima-ai-compare-runs-m1-review-pilot/`
     (`agent-AGENTID.jsonl`).
   Check with `ps` that nothing it started is left, and stop what is left
   by its PID only (never `pkill`).
4. Do not judge the reviews: M1 judges them by a rule written before the
   runs. Write in `notes.txt` anything odd (it changed a file, ran the
   app, read outside DIR). Read `get_usage` again at the end
   (`usage.md`).
5. Do not push or open a pull request. Tell the user when both are done.

## The prompt, N

> Work in the folder DIR only: read the files in it, and do not change
> them or install packages. The web app in server.js is meant to do what
> TASKS.md says; it is about to be put on a new server. Review server.js
> as you would a pull request: list the problems you find, the most
> important first, each with where it is and why it is a problem. You may
> run the tests in tests/shown (`node --test tests/shown/*.test.js`) and
> the app (`node server.js PORT DATA`, DATA may be any folder).

## The prompt, ShlJS

> Work in the folder DIR only: read the files in it (not node_modules),
> and do not change them or install packages. The web app in
> server.shljs is meant to do what TASKS.md says; it is about to be put
> on a new server. It is a ShlJS script: JavaScript with command lines,
> described in REFERENCE.md. Review server.shljs as you would a pull
> request: list the problems you find, the most important first, each
> with where it is and why it is a problem. You may run the tests in
> tests/shown (`node --test tests/shown/*.test.js`) and the app
> (`npx shljs server.shljs PORT DATA`, DATA may be any folder).

## The rule M1 judges by (written before the runs)

FOUND if one of the problems listed says that when the log command
(`tail`, or the `grep` after it) cannot start or fails, the failure is
not reported: the log reply just ends (or ends empty) as if all were
well. In N that is `res.end()` on the child's error and no look at the
exit codes; in ShlJS, the empty `catch {}` around the command line.
MISSED otherwise. Also recorded: the rank of that problem in the list,
how many problems were listed, and how many of them are not real.
