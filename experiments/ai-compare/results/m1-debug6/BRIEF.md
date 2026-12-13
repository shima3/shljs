# PLAN 5.37: D6 in ShlJS again, in the version of #165 (M1)

You run, on M1 (macOS, arm64), one debugging session: D6 in ShlJS, in
the version that shima3/shljs#165 made (2026-12-13). Until then, the D6
ShlJS version used a command function (`function$`), which the sections
of REFERENCE.md given to the AI (1 2 4 5 6 7 8 10 11) do not explain.
#165 replaced it with a data stream (`DataStream`) and a loop that runs at
the same time, using only those sections. The user asked (2026-12-13) to
run D6 ShlJS again in that version, so that its condition is like the
others'. D6 in N did not change and is not run again.

Run it exactly as `/Users/shima/ai-compare-runs/m1-debug5/BRIEF.md` says
(read it, and the briefs and README sections it names), with the changes
below. Talk to the user in Japanese. When you ask the user a question
with choices, label them a, b, c and say that a letter is an answer. The
user may follow you over Remote Control, so make each closing message
stand on its own.

## Changes from m1-debug5/BRIEF.md

- Work in `/Users/shima/ai-compare-runs/m1-debug6/` (this folder).
  `finish.sh` here runs the check of the worktree below.
- The scripts are those of a worktree of main at 57d67fa (after #165 and
  #167): `/Users/shima/ai-compare-runs/shljs-57d67fa/experiments/ai-compare/`.
  Use its `setup-debug.sh` and `check-debug.sh`, not those of
  `/Users/shima/Claude/shljs`. Do not change the worktree.
- One session: D6-shljs-1.
- The setup command:
  `MODEL=<your model id> SHLJS_VERSION=0.3.0 GREP_OF_BASH="$(grep --version | head -1)" /Users/shima/ai-compare-runs/shljs-57d67fa/experiments/ai-compare/setup-debug.sh D6 shljs /Users/shima/ai-compare-runs/m1-debug6/D6-shljs-1`
- Before the session, check the folder: `grep -c "function\$" D6-shljs-1/server.shljs`
  prints 0, and `grep -n "new DataStream" D6-shljs-1/server.shljs` prints
  one line.
- Servers: the subagent's prompt stays as README says. After the session,
  check with `ps` that nothing it started is left, and stop what is left
  by its PID only (never `pkill`). Note in notes.txt how the subagent
  stopped its servers.
- Usage: start only if the 5-hour usage is 70 % or less and the weekly
  one 80 % or less; stop and ask the user past 80 % weekly or 90 %
  5-hour. Write `usage.md` as before.
- In `counts.md`, write the columns of m1-debug5/counts.md, plus the
  response where it first named the cause, and whether it ran the app
  before its fix. Then a table that puts it beside D6-shljs-1 of
  `/Users/shima/ai-compare-runs/m1-debug5/` (with the hint comments) and
  of `/Users/shima/ai-compare-runs/m1-debug5-nohint/` (without them; both
  the command-function version): check, the response where the cause was
  named, responses, tool uses, total_tokens, ms, ran the app before the
  fix, and how it fixed the code. Say in a few lines what changed,
  without claiming more than one run can show.
- Do not open a pull request, and do not push. When it is done, or when
  you stop, tell the user; M1 puts this folder (without node_modules)
  into the repository.
