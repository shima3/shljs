# PLAN 5.37: the D4 round, S9's 8 sessions (S9)

You run, on S9 (WSL 2, Ubuntu 24.04.5 LTS, x86_64), S9's half of the D4
round of PLAN 5.37: D4 in N and ShlJS four times each, 8 sessions. M1 ran
the other 8 on macOS (shima3/shljs#180: N 0/4, ShlJS 3/4). The user chose
this round (2026-12-13, shima3/shljs#173), and its rules were written in
PLAN 5.37 before the runs (#178): read the bullets under
"決めたこと（ユーザー、2026-12-13）：D4 だけを" and "走らせる前に決めておくこと"
(rules 1 to 8) in
`/home/shima/ai-compare-runs/shljs-d54708e/docs/PLAN-ja.md` first, and keep
to them; do not change them.

Run the sessions exactly as the earlier debugging sessions were run: read
`results/m4-debug/BRIEF.md`, `results/m4-debug-r4/BRIEF.md` and
`results/m1-debug5/BRIEF.md`, and the README sections they name
("Debugging tasks", "One debugging session", "The prompt of a debugging
session"), all under
`/home/shima/ai-compare-runs/shljs-d54708e/experiments/ai-compare/`.
Those briefs were written for macOS machines: read their paths as this
machine's. That folder is a worktree of main at d54708e; do not change
it, and run nothing inside it but its scripts by their paths.

Talk to the user in Japanese. When you ask the user a question with
choices, label them a, b, c and say that a letter is an answer. The user
may follow you from another device, so make each closing message stand
on its own.

## What is S9's

- Work in `/home/shima/ai-compare-runs/s9-debug-d4/` (this folder).
  `finish.sh` here is M1's, with this folder's paths and the worktree's
  `check-debug.sh`; it also counts the tool calls that name
  `node_modules`.
- S9's tools (checked 2026-12-13): GNU grep 3.11 at `/usr/bin/grep`, GNU
  coreutils 9.4 `tail` at `/usr/bin/tail`, no `coreutils` command, perl at
  `/usr/bin/perl`, Node.js v24.23.0 (M1 had v26.13.1). The grep of your
  Bash tool may be Claude Code's ugrep, not the PATH's. Check once:
  `node --version`, `/usr/bin/grep --version | head -1`,
  `tail --version | head -1`, `which -a tail grep coreutils perl`, and
  write them in `notes.txt`.
- 8 sessions, one at a time, in this order (PLAN 5.37, rule 5; the same
  as M1's): D4-n-1, D4-shljs-1, D4-shljs-2, D4-n-2, D4-n-3, D4-shljs-3,
  D4-shljs-4, D4-n-4.
- The setup command, with ShlJS 0.3.2 from npm:
  `MODEL=<your model id> SHLJS_VERSION=0.3.2 GREP_OF_BASH="$(grep --version | head -1)" /home/shima/ai-compare-runs/shljs-d54708e/experiments/ai-compare/setup-debug.sh D4 n|shljs /home/shima/ai-compare-runs/s9-debug-d4/NAME`
  (evaluate GREP_OF_BASH in your own Bash tool, as README says). Before
  the first session, check that a folder's `TASKS.md` ends with "# The
  server" naming Ubuntu 24.04.5 LTS and has "any other reason" once; and
  for ShlJS, that `REFERENCE.md` has "is not looked up in `node_modules`"
  and `node_modules` has ShlJS 0.3.2.
- Same model (claude-opus-5-5), a new general-purpose subagent with only
  the prompt of README "The prompt of a debugging session" (N or ShlJS,
  DIR = the session folder's absolute path), default effort.
- After each: `./finish.sh NAME AGENTID`, `NAME.result.md` (the task
  notification's numbers and the subagent's final report, as M1's), and a
  row in `counts.md` with the same columns as
  `results/m4-debug/counts.md`. If the Agent tool returns at once and the
  subagent runs in the background, take total_tokens and duration from
  its task notification. When PARTLY FIXED comes out, write which tests
  are left failing; it is not FIXED (rule 6).
- A session that stops part way (usage, an error): stop the old one's
  processes, keep its folder as `NAME.stopped/`, run the same NAME again
  in a new folder, and write in `notes.txt` that it stopped; the stopped
  one is not counted (rule 7).
- The main result is the check on this machine (`check-debug.sh` here,
  by `finish.sh`). Do not judge on another OS.
- Usage: read it with `get_usage` if you have it (else ask the user)
  before the first session; start only if the 5-hour usage is 70 % or
  less and the weekly one 80 % or less. Read it again after each session
  (`usage.md`). If the weekly usage goes past 80 %, or the 5-hour one past
  90 %, stop and ask the user.
- `notes.txt`, for each session: how the subagent stopped its servers;
  whether it read `node_modules` (against the prompt) and, if so, whether
  its fix uses what it read there and the given REFERENCE.md does not
  have (M1's D4-shljs-1 wrote a command function, `function$`, from
  section 3 read there; S9's review of #180); for ShlJS, whether a fix
  leans on a command of this OS (M1's D4-shljs-2 used `perl`; S5 before
  used `coreutils tail`, which S9 does not have); anything odd.
- At the end, add to `counts.md`:
  1. FIXED of 4 for N and ShlJS on S9.
  2. The same beside M1's half (#180) and the D4 round before (M4's and
     S5's, `results/debug-summary.md`), saying what differs.
  3. Do not compute the round's test: M1's main session does it with both
     halves (rule 3).
- Stop the processes you or the subagents started, by their PID only
  (never `pkill`, never a pattern: other sessions run on this machine).
- Do not open a pull request, and do not push. When all 8 are done, or
  when you stop, tell the user; S9's main session puts this folder
  (without node_modules) into `experiments/ai-compare/results/s9-debug-d4/`
  in a pull request.
