# Stage 2 of PLAN 5.37: the 6 sessions of the widened D3 (S5)

You run, on S5 (WSL Ubuntu, x86_64, Linux), the measurement that
`/home/shima/shljs/experiments/ai-compare/README.md`, sections
"Debugging tasks", "One debugging session" and "The prompt of a debugging
session", describes. Read those sections first, and PLAN 5.37 "段階 2 の形"
in `/home/shima/shljs/docs/PLAN-ja.md` for what is measured (the two
steps: FIXED first, then the tokens of the fixed sessions), above all the
bullet 「D3 の N の版を広げる」 and its 「走らせ直すもの」.
`/home/shima/shljs` is the clone of shima3/shljs at main (13af2bd or
later, with shima3/shljs#140 and the PR that planned these 6 sessions);
do not change it, and do not run anything inside it except the scripts by
their paths. Talk to the user in Japanese. When you ask the user a
question with choices, label them a, b, c and say that a letter is an
answer.

This is the same measurement as M4's 24 sessions (shima3/shljs#137,
`experiments/ai-compare/results/m4-debug/`), for D3 only, after D3 of N
was widened. Run it the same way: this session in auto mode, the same
model (claude-opus-5-5), the same effort for all 6.

## Setup

- S5's tools: GNU grep 3.12, `/usr/bin/unzip`, `/usr/bin/zip`,
  `/usr/bin/magick`. Check once: `node --version`,
  `which -a unzip zip magick`, `grep --version`.
- Work in `/home/shima/ai-compare-runs/s5-debug/` (this folder, outside
  the repository). Make each session folder here.

## What to do

- Run the 6 sessions one at a time, in this order (ABBA, as #137):
  D3-shljs-1, D3-n-1, D3-n-2, D3-shljs-2, D3-shljs-3, D3-n-3.
- For each session NAME (D3-way-r):
  1. `MODEL=claude-opus-5-5 GREP_OF_BASH="$(grep --version | head -1)" /home/shima/shljs/experiments/ai-compare/setup-debug.sh D3 n|shljs /home/shima/ai-compare-runs/s5-debug/NAME`
     (ShlJS from npm, the default).
  2. A new subagent (general-purpose, no context) with the prompt of
     README "The prompt of a debugging session" (N or ShlJS; DIR = the
     session folder's absolute path), and nothing else.
  3. When it ends: `./finish.sh NAME AGENTID`. It saves the transcript,
     runs `check-debug.sh` (output `NAME.check.txt`), and prints the
     counts.
  4. Write `NAME.result.md` (total tokens, tool uses and `duration_ms` of
     the Agent result, and the subagent's final report as it gave it).
- `GREP_OF_BASH` must be what your own Bash tool's `grep --version`
  prints (run it there; on M4 the Bash tool's grep was a ugrep function,
  #137). The numbers: if the Agent tool returns at once and the subagent
  runs in the background (as in shima3/shljs#141), take total_tokens,
  tool uses and duration_ms from its task notification. For the first
  session, check that total_tokens equals the sum of input, cache
  creation, cache read and output tokens of the last response in its
  transcript (true on M4, #141); write in `notes.txt` whether it holds.
- Keep the end rules of README step 3 (300 tool uses, 1 M tokens; counted
  after it ends, do not stop it while it runs).
- `counts.md`: a row for each session with what README step 5 lists, in
  the columns of `results/m4-debug/counts.md`: the check's last line, the
  response of the first right fix, responses, tool uses, tokens, which
  way fixed, whether the cause names both the server and the code,
  `start-like-new-server.sh` run / read / the response where the missing
  command was found, and what went against the prompt. Also say, for each
  session, which of zip (task 2), the grep of search (task 3) and the
  tail and grep of the log (task 4) it fixed: that is what the widened D3
  measures. `notes.txt`: anything odd (a call that auto mode blocked, a
  test that failed once and passed on a rerun, and so on).
- Usage: you have no tool to read the plan's usage here. Before the first
  session and after the last, ask the user to read it with `/usage` and
  tell you; write it in `usage.md`. If the user says the weekly usage is
  past 80 %, or the 5-hour one past 90 %, stop and ask the user.
- Do not open a pull request, and do not push. When all 6 are done, or
  when you stop, tell the user; S5 puts this folder (without
  node_modules) into `experiments/ai-compare/results/s5-debug-d3/` in a
  pull request.
