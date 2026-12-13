# PLAN 5.37: the D4 round, 8 sessions (M1)

You run, on M1 (macOS, arm64), M1's half of the D4 round of PLAN 5.37:
D4 in N and ShlJS four times each, 8 sessions. S9 runs the other 8 on
Linux. The user chose this round (2026-12-13, shima3/shljs#173), and its
rules were written in PLAN 5.37 before the runs (#178): read the bullets
under "決めたこと（ユーザー、2026-12-13）：D4 だけを" and "走らせる前に決めておくこと"
in `/Users/shima/ai-compare-runs/shljs-d54708e/docs/PLAN-ja.md` first, and
keep to them; do not change them.

Run the sessions exactly as the earlier debugging sessions were run:
read `results/m4-debug/BRIEF.md`, `results/m4-debug-r4/BRIEF.md` and
`results/m1-debug5/BRIEF.md`, and the README sections they name
("Debugging tasks", "One debugging session", "The prompt of a debugging
session"), all under
`/Users/shima/ai-compare-runs/shljs-d54708e/experiments/ai-compare/`.
That folder is a worktree of main at d54708e; do not change it, and run
nothing inside it but its scripts by their paths.

Talk to the user in Japanese. When you ask the user a question with
choices, label them a, b, c and say that a letter is an answer. The user
may follow you over Remote Control, so make each closing message stand on
its own.

## Changes from those briefs

- Work in `/Users/shima/ai-compare-runs/m1-debug-d4/` (this folder).
  `finish.sh` here is M1's of m1-debug5, with this folder's paths and the
  worktree's `check-debug.sh`.
- M1's tools: BSD grep 2.6.0 at `/usr/bin/grep`, BSD tail at
  `/usr/bin/tail`, Node.js v26.13.1, macOS 26.5.2. Check once:
  `node --version`, `/usr/bin/grep --version`, `which -a tail grep coreutils`.
- 8 sessions, one at a time, in this order (PLAN 5.37, rule 5):
  D4-n-1, D4-shljs-1, D4-shljs-2, D4-n-2, D4-n-3, D4-shljs-3, D4-shljs-4,
  D4-n-4.
- The setup command, with ShlJS 0.3.2:
  `MODEL=<your model id> SHLJS_VERSION=0.3.2 GREP_OF_BASH="$(grep --version | head -1)" /Users/shima/ai-compare-runs/shljs-d54708e/experiments/ai-compare/setup-debug.sh D4 n|shljs /Users/shima/ai-compare-runs/m1-debug-d4/NAME`
  (evaluate GREP_OF_BASH in your own Bash tool, as README says). Before
  the first session, check that a folder's `TASKS.md` ends with "# The
  server" naming macOS, and has "any other reason" once; and for ShlJS,
  that `REFERENCE.md` has the sentence "is not looked up in
  `node_modules`" (0.3.2).
- Same model (claude-opus-5-5), a new general-purpose subagent with only
  the prompt of README "The prompt of a debugging session" (N or ShlJS,
  DIR = the session folder's absolute path), default effort.
- After each: `./finish.sh NAME AGENTID`, `NAME.result.md`, a row in
  `counts.md` with the same columns as results/m4-debug/counts.md. If the
  Agent tool returns at once and the subagent runs in the background,
  take total_tokens and duration from its task notification. When PARTLY
  FIXED comes out, write which tests are left failing; it is not FIXED
  (rule 6).
- A session that stops part way (usage, an error): run the same NAME
  again in a new folder after removing the old one's processes, and
  write in `notes.txt` that it stopped; the stopped one is not counted
  (rule 7). Keep the stopped folder as `NAME.stopped/`.
- The main result is the check on this machine (`check-debug.sh` here).
  Do not judge on another OS; S9 or M1's main session may do that later.
- Usage: read it with `get_usage` before the first session; start only
  if the 5-hour usage is 70 % or less and the weekly one 80 % or less.
  Read it again after each session (`usage.md`). If the weekly usage goes
  past 80 %, or the 5-hour one past 90 %, stop and ask the user.
- At the end, add to `counts.md`:
  1. FIXED of 4 for N and ShlJS on M1.
  2. The same beside the D4 round before (M4's and S5's, in
     `results/debug-summary.md`), saying what differs (machine, ShlJS
     0.3.0 then, TASKS.md's two sentences, REFERENCE.md 4, 10 and 11).
  3. Do not compute the round's test: it needs S9's 8 too; M1's main
     session does it when both halves are in.
- `notes.txt`: anything odd, the way each subagent stopped its servers,
  and, for ShlJS, whether a fix leans on a command of this OS (as
  `coreutils tail` on S5 before).
- Stop the processes you or the subagents started, by their PID only
  (never `pkill`).
- Do not open a pull request, and do not push. When all 8 are done, or
  when you stop, tell the user; M1 puts this folder (without
  node_modules) into `experiments/ai-compare/results/m1-debug-d4/` in a
  pull request.
