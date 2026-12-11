# Stage 2 of PLAN 5.37: the 24 debugging sessions on S5 (WSL)

You run, on S5 (WSL Ubuntu, x86_64, Linux), the measurement that
`/home/shima/shljs/experiments/ai-compare/README.md`, sections
"Debugging tasks", "One debugging session" and "The prompt of a debugging
session", describes. Read those sections first, and PLAN 5.37 "段階 2 の形"
in `/home/shima/shljs/docs/PLAN-ja.md` for what is measured (the two
steps: FIXED first, then the tokens of the fixed sessions), above all the
bullet 「S5 の WSL でも 24 セッション」 under 「数」.
`/home/shima/shljs` is the clone of shima3/shljs at main (with
shima3/shljs#145 and the PR that planned these 24 sessions); do not
change it, and do not run anything inside it except the scripts by their
paths. Talk to the user in Japanese. When you ask the user a question
with choices, label them a, b, c and say that a letter is an answer.

This is the same measurement as M4's 24 sessions (shima3/shljs#137,
`experiments/ai-compare/results/m4-debug/`; read its `BRIEF.md`,
`counts.md` and `notes.txt` for the form of the records). Run it the same
way: this session in auto mode, the model claude-opus-5-5, the same
effort for all 24.

## Setup

- S5's tools: GNU grep 3.12, `/usr/bin/unzip`, `/usr/bin/zip`,
  `/usr/bin/magick`. Check once: `node --version`,
  `which -a unzip zip magick`, `grep --version`, and write them in
  `notes.txt`.
- Work in `/home/shima/ai-compare-runs/s5-debug/` (this folder, outside
  the repository). Make each session folder here.
- `GREP_OF_BASH` is what your own Bash tool's `grep --version` prints
  (run it there; it may be a ugrep function of Claude Code).

## What to do

- Run the 24 sessions one at a time, in this order (ABBA within D, and
  between rounds, as #137):
  1. Round 1: D1-shljs-1, D1-n-1, D2-n-1, D2-shljs-1, D3-shljs-1, D3-n-1,
     D4-n-1, D4-shljs-1.
  2. Round 2: D1-n-2, D1-shljs-2, D2-shljs-2, D2-n-2, D3-n-2, D3-shljs-2,
     D4-shljs-2, D4-n-2.
  3. Round 3: as round 1, with -3.
- For each session NAME (Dk-way-r):
  1. `MODEL=claude-opus-5-5 GREP_OF_BASH="<the line>" /home/shima/shljs/experiments/ai-compare/setup-debug.sh Dk n|shljs /home/shima/ai-compare-runs/s5-debug/NAME`
     (ShlJS from npm, the default).
  2. A new subagent (general-purpose, no context) with the prompt of
     README "The prompt of a debugging session" (N or ShlJS; DIR = the
     session folder's absolute path), and nothing else.
  3. When it ends: `./finish.sh NAME AGENTID`. It saves the transcript,
     runs `check-debug.sh` (output `NAME.check.txt`), and prints the
     counts.
  4. Write `NAME.result.md` (total tokens, tool uses and `duration_ms`,
     and the subagent's final report as it gave it). If the Agent tool
     returns at once and the subagent runs in the background, take the
     numbers from its task notification (as #141 and #143). For the first
     session, check that total_tokens equals the sum of input, cache
     creation, cache read and output tokens of the last response in its
     transcript, and write in `notes.txt` whether it holds.
- If `check-debug.sh` gives NOT FIXED or PARTLY FIXED only because a
  hidden test of task 2, "the zip stops when the client goes away",
  failed, run it again (that test fails now and then on Linux, PLAN
  5.37 result 6); keep both outputs and say so in `notes.txt`.
- Keep the end rules of README step 3 (300 tool uses, 1 M tokens; counted
  after it ends, do not stop it while it runs).
- `counts.md`: a row for each session with what README step 5 lists, in
  the columns of `results/m4-debug/counts.md`, then the summary of the
  two steps as there. `notes.txt`: anything odd (a call that auto mode
  blocked, a test that failed once and passed on a rerun, and so on).
  Write in `notes.txt` also that `start-like-new-server.sh` has 3 lines
  more than in #137, #141 and #143 (#145: it skips folders under
  `~/.claude`), and whether a subagent read or spoke of them.
- Usage: do not measure it, and do not ask the user for it. A session of
  the desktop app reads it before and after the run (README, #144).
- Do not open a pull request, and do not push. When all 24 are done, or
  when you stop, tell the user; S5 puts this folder (without
  node_modules) into `experiments/ai-compare/results/s5-debug/` in a
  pull request.
