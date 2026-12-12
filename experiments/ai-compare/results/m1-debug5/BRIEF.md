# PLAN 5.37: D5 to D8 once each, 8 sessions (M1)

You run, on M1 (macOS, arm64), the first sessions of the debugging tasks
D5 to D8 of PLAN 5.37 ("段階 2 の続き", shima3/shljs#158): D5 to D8 in N
and ShlJS once each, 8 sessions, to see how hard they are and what they
cost (the user's choice, 2026-12-12: "まず 1 回ずつ"). Run them exactly as
the 24 of M4 were run (`results/m4-debug/BRIEF.md` and
`results/m4-debug-r4/BRIEF.md` under
`/Users/shima/Claude/shljs/experiments/ai-compare/`), with the changes
below. Read those two briefs, the README sections they name (and the
table of D5 to D8 in README "Debugging tasks"), and PLAN 5.37 "段階 2 の続き"
in `/Users/shima/Claude/shljs/docs/PLAN-ja.md` first.

`/Users/shima/Claude/shljs` is the clone of shima3/shljs at main (9916bbd
or later); do not change it, and do not run anything inside it except the
scripts by their paths. Talk to the user in Japanese. When you ask the
user a question with choices, label them a, b, c and say that a letter is
an answer. The user may follow you over Remote Control, so make each
closing message stand on its own.

## Changes from those briefs

- Work in `/Users/shima/ai-compare-runs/m1-debug5/` (this folder).
  `finish.sh` here is M4's, with this folder's paths.
- M1's tools: `/usr/bin/unzip`, `/usr/bin/zip`, `/opt/homebrew/bin/magick`,
  `/opt/homebrew/bin/convert` (Homebrew ImageMagick 7.1.2), BSD grep 2.6.0
  at `/usr/bin/grep`, Node.js v26.13.1. Check once: `node --version`,
  `which -a unzip zip magick convert`, `/usr/bin/grep --version`.
- Run 8 sessions, one at a time, in this order (ABBA, as round 1 of
  #137): D5-shljs-1, D5-n-1, D6-n-1, D6-shljs-1, D7-shljs-1, D7-n-1,
  D8-n-1, D8-shljs-1.
- The setup command, with ShlJS 0.3.0 (as the earlier sessions):
  `MODEL=<your model id> SHLJS_VERSION=0.3.0 GREP_OF_BASH="$(grep --version | head -1)" /Users/shima/Claude/shljs/experiments/ai-compare/setup-debug.sh Dk n|shljs /Users/shima/ai-compare-runs/m1-debug5/NAME`
  (evaluate GREP_OF_BASH in your own Bash tool, as README says).
- Same model (claude-opus-5-5), a new general-purpose subagent with only
  the prompt of README "The prompt of a debugging session" (N or ShlJS,
  DIR = the session folder's absolute path), default effort.
- After each: `./finish.sh NAME AGENTID`, `NAME.result.md`, a row in
  `counts.md` with the same columns as results/m4-debug/counts.md. If the
  Agent tool returns at once and the subagent runs in the background,
  take total_tokens and duration from its task notification. When
  PARTLY FIXED comes out, write which tests are left failing.
- The columns "cause both" and "start-like ran / read / found" are for
  the tasks with a missing command: D5 (zip) and D7 (magick). For D6 and
  D8 write "-". For D5 of ShlJS, note whether the fix still uses
  `.then` (README: the mistake can only be written so in ShlJS).
- Usage: read it with `get_usage` before the first session; start only if
  the 5-hour usage is 70 % or less and the weekly one 80 % or less. Read it
  again after each session (`usage.md`). If the weekly usage goes past
  80 %, or the 5-hour one past 90 %, stop and ask the user.
- At the end, add to `counts.md` a summary: FIXED of each D and way, and
  the mean tokens, tool uses and time of each D and way, with M4's D1 to
  D4 means (results/debug-summary.md, section 4) beside them.
- `notes.txt`: anything odd, and anything that says a task is too easy,
  too hard, or fixed in a way `check-debug.sh` should not count.
- Stop the processes you or the subagents started, by their PID only.
- Do not open a pull request, and do not push. When all 8 are done, or
  when you stop, tell the user; M1 puts this folder (without
  node_modules) into `experiments/ai-compare/results/m1-debug5/` in a pull
  request.
