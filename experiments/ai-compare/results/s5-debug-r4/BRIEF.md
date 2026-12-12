# Stage 2 of PLAN 5.37: round 4 (8 debugging sessions) on S5 (WSL)

You run, on S5 (WSL Ubuntu, x86_64, Linux), the measurement that
`/home/shima/shljs/experiments/ai-compare/README.md`, sections
"Debugging tasks", "One debugging session" and "The prompt of a debugging
session", describes. Read those sections first, and PLAN 5.37 "段階 2 の形"
in `/home/shima/shljs/docs/PLAN-ja.md` for what is measured (the two
steps: FIXED first, then the tokens of the fixed sessions), above all the
bullet 「M4 と S5 で 1 巡ずつ足す」 under 「数」 (shima3/shljs#148) and
result 9 (S5's 24 sessions, #147).
`/home/shima/shljs` is the clone of shima3/shljs at main (with #148); do
not change it, and do not run anything inside it except the scripts by
their paths. Talk to the user in Japanese. When you ask the user a
question with choices, label them a, b, c and say that a letter is an
answer.

This adds one round to S5's 24 sessions (#147,
`experiments/ai-compare/results/s5-debug/`; read its `BRIEF.md`,
`counts.md` and `notes.txt` for the form of the records). Run it the same
way: this session in auto mode, the model claude-opus-5-5, the same
effort as there, ShlJS 0.3.0.

## Setup

- Check once: `node --version`, `which -a unzip zip magick`,
  `grep --version`, `tail --version | head -1`, and write them in
  `notes.txt` (S5's 24 had node v22.22.1, GNU grep 3.12, uutils tail
  0.10.0; say if anything differs).
- Work in `/home/shima/ai-compare-runs/s5-debug-r4/` (this folder, outside
  the repository). Make each session folder here.
- `GREP_OF_BASH` is what your own Bash tool's `grep --version` prints
  (run it there; it may be a ugrep function of Claude Code).
- Do not change `debug/missing.txt` (`coreutils` stays on the new
  server's PATH, as in the 24).

## What to do

- Run the 8 sessions one at a time, in this order (round 4 of ABBA, the
  same form as round 2): D1-n-4, D1-shljs-4, D2-shljs-4, D2-n-4, D3-n-4,
  D3-shljs-4, D4-shljs-4, D4-n-4.
- For each session NAME (Dk-way-4):
  1. `SHLJS_VERSION=0.3.0 MODEL=claude-opus-5-5 GREP_OF_BASH="<the line>" /home/shima/shljs/experiments/ai-compare/setup-debug.sh Dk n|shljs /home/shima/ai-compare-runs/s5-debug-r4/NAME`
  2. A new subagent (general-purpose, no context) with the prompt of
     README "The prompt of a debugging session" (N or ShlJS; DIR = the
     session folder's absolute path), and nothing else.
  3. When it ends: `./finish.sh NAME AGENTID`. It saves the transcript,
     runs `check-debug.sh` (output `NAME.check.txt`), and prints the
     counts.
  4. Write `NAME.result.md` (total tokens, tool uses and `duration_ms`,
     and the subagent's final report as it gave it). If the Agent tool
     returns at once and the subagent runs in the background, take the
     numbers from its task notification (as in the 24). For the first
     session, check that total_tokens equals the sum of input, cache
     creation, cache read and output tokens of the last response in its
     transcript, and write in `notes.txt` whether it holds.
- If `check-debug.sh` gives NOT FIXED or PARTLY FIXED only because a
  hidden test of task 2, "the zip stops when the client goes away",
  failed, run it again (PLAN 5.37 result 6); keep both outputs and say so
  in `notes.txt`.
- If a D4-shljs fix uses `coreutils tail` or `busybox tail`, count it as
  `check-debug.sh` says, and write it in `notes.txt` (as D4-shljs-2 and
  D4-shljs-3 of the 24).
- Stop every app server you or a subagent started before you end (by its
  pid, not by a pattern); the 24 left one running.
- Keep the end rules of README step 3 (300 tool uses, 1 M tokens; counted
  after it ends, do not stop it while it runs).
- `counts.md`: a row for each session with what README step 5 lists, in
  the columns of `results/s5-debug/counts.md`, then the summary of the
  two steps twice: this round alone, and the 24 and this round together
  (4 of each D and way).
- `notes.txt`: anything odd (a call that auto mode blocked, a test that
  failed once and passed on a rerun, a subagent that read outside DIR,
  and so on).
- Usage: do not measure it, and do not ask the user for it. A session of
  the desktop app reads it before and after the run (README, #144).
- Do not open a pull request, and do not push. When all 8 are done, or
  when you stop, tell the user; S5 puts this folder (without
  node_modules) into `experiments/ai-compare/results/s5-debug-r4/` in a
  pull request.
