# PLAN 5.37, the debugging round in bashroom: 20 sessions on S5 (WSL)

You run, on S5 (WSL Ubuntu, x86_64, Linux), the measurement that PLAN
5.37 「bashroom の版のデバッグ実験」 in `/home/shima/shljs/docs/PLAN-ja.md`
describes (its rules 1 to 6 come first; this brief only says how S5 keeps
them), with the sessions of
`/home/shima/shljs/experiments/ai-compare/README.md`, "Debugging tasks",
"One debugging session" and "The prompt of a debugging session".
`/home/shima/shljs` is the clone of shima3/shljs at main 7f7ebad (after
#242, #243 and #244), on the branch `s5/debug-bashroom-results`; do not
change anything in it but this results folder, and run nothing inside it
except the scripts by their paths. Talk to the user in Japanese. When you
ask the user a question with choices, label them a, b, c and say that a
letter is an answer.

The records have the form of S5's stage 2 (`results/s5-debug/`,
`results/s5-debug-r4/`): `NAME.result.md`, `NAME.check.txt`,
`NAME.record.json`, `NAME.transcript.jsonl`, `counts.md`, `notes.txt`,
`usage.md`. This session (S5's desktop app, the Code tab, auto mode) runs
the subagents itself, so it reads the usage too (rule of the plan:
「使用量の見込み」).

## Setup

- Check once and write in `notes.txt`: `node --version`,
  `which -a unzip zip magick bash`, `bash --version`, `grep --version` of
  the PATH and of the runner's Bash tool (`GREP_OF_BASH`),
  `tail --version | head -1`.
- Work in `/home/shima/ai-compare-runs/s5-debug-bashroom/` (outside the
  repository). Make each session folder there.
- ShlJS from GitHub at one commit for every session:
  `SHLJS_FROM=git SHLJS_COMMIT=7f7ebadb91ba11807ac846dd47e5fed3553161ec`
  (the user's choice, 2026-12-18; PLAN 5.37 「決めること」 2).
- Do not change `debug/missing.txt`.

## What to do

- 4 rounds, 20 sessions, one at a time; round k is D1-bashroom-k,
  D2-bashroom-k, D3-bashroom-k, D4-bashroom-k, Dk-shljs-c (the control: D1
  in round 1, D2 in round 2, and so on). Do not change the number or the
  order after seeing results.
- For each session NAME:
  1. `SHLJS_FROM=git SHLJS_COMMIT=<sha> MODEL=claude-opus-5-5 GREP_OF_BASH="<the line>" /home/shima/shljs/experiments/ai-compare/setup-debug.sh Dk bashroom|shljs /home/shima/ai-compare-runs/s5-debug-bashroom/NAME`
     (the control has the default REFERENCE sections, 1 2 4 5 6 7 8 10 11,
     as stage 2; bashroom has `debug/REFERENCE-bashroom.md`).
  2. A new subagent (general-purpose, model claude-opus-5-5, no context)
     with the prompt of README "The prompt of a debugging session" (the
     ShlJS one; for bashroom, with its third and fifth sentences put as
     the README says; DIR = the session folder's absolute path), and
     nothing else.
  3. When it ends: `./finish.sh NAME AGENTID`. It saves the transcript,
     runs `check-debug.sh` (output `NAME.check.txt`), and prints the
     counts (responses, tool calls, output / input / cache creation /
     cache read) and any `child_process` or ShlJS command line (`$ ` not
     followed by `bashroom`) in a bashroom server.shljs.
  4. Write `NAME.result.md` (total_tokens, tool uses and duration_ms from
     the task notification, and the subagent's final report as it gave
     it). For the first session, check that total_tokens equals input +
     cache creation + cache read + output of the last response in its
     transcript, and write in `notes.txt` whether it holds.
  5. In `notes.txt`, what rule 5 of the plan lists: whether and how far
     it read REFERENCE.md; whether it read the package in node_modules;
     reruns for mistakes of ShlJS's syntax (a bashroom line without `|$`
     and the like, `${x}` on the bash side, `env.X = ...` in place of
     `NAME=`) or of bash's (quotes, `pipefail`); whether the fix turned to
     ShlJS command lines (`$ cmd`) or `node:child_process`.
- If `check-debug.sh` gives NOT FIXED or PARTLY FIXED only because the
  hidden test of task 2, "the zip stops when the client goes away",
  failed, run it again (PLAN 5.37 result 6); keep both outputs.
- A session that stopped (an error of the Agent tool, not the subagent's
  own end) is run again and not counted (rule 6). The end rules of README
  step 3 (300 tool uses, 1 M tokens) are counted after it ends.
- Usage: read `get_usage` (5-hour and weekly) before each round and after
  the last, and write it in `usage.md`. If the 5-hour use is above 70 %
  or the weekly above 80 %, do not start the next round: ask the user.
- Stop every app server you or a subagent started (by its pid, never by
  a pattern).
- `counts.md`: a row per session in the columns of
  `results/s5-debug-r4/counts.md`, then question 1 (FIXED) and question 2
  (tokens: mean and range, all sessions and FIXED only), beside S5's
  stage 2 (N 10/16, ShlJS 12/16; N 41,767, ShlJS 47,139:
  `results/debug-summary.md`) and the control. No test of significance.
- Then a summary in PLAN 5.37, and a pull request `S5: ...` with
  `wait-m1`, asking M1 to judge all 20 again on macOS with the same SHA.
