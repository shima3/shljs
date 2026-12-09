# Stage 2 of PLAN 5.35 (ShlJS and N, tasks 3 and 4, sessions of two tasks)

You run, on S9's WSL2 Ubuntu 24.04, the measurement that
`~/shljs/experiments/ai-compare/README.md`, sections "One session" and
"Stage 2", describes. Read that README first (the sections "One trial",
"The prompt", "One session", "Results" and "Stage 2"). `~/shljs` is a clone
of shima3/shljs at main (014e910, after shima3/shljs#119); do not change
it, and do not run anything inside it except the scripts by their paths.
Talk to the user in Japanese. When you ask the user a question with
choices, label them a, b, c and say that a letter is an answer.

## Setup (done by S9)

- zip, unzip and ImageMagick 7 (`magick`) are in `~/ai-compare-tools/bin`
  (tasks 3 and 4 do not need them, but the tests' lib.js may). Begin every
  Bash command that runs a script, the tests or a trial with
  `export PATH=~/ai-compare-tools/bin:$PATH;`. Check once with
  `node --version` (v24), `tail --version`, `/usr/bin/grep --version`.
- With S9's solutions of task 4 and M1's of task 3, the steps below give
  folders whose tests all pass (checked by S9 before this brief).

## What to do

- Work in `~/ai-compare-runs/s9-stage2/` (outside the repository). Make
  each session folder there.
- Run the 12 sessions one at a time, in this order (ABBA, README "Stage 2"):
  1. S34-1, N34-1, N43-1, S43-1;
  2. N34-2, S34-2, S43-2, N43-2;
  3. S34-3, N34-3, N43-3, S43-3.
- For each, as "One session" says, with two parts:
  1. `MODEL=<your model id> ~/shljs/experiments/ai-compare/setup-trial.sh shljs|n FIRST NAME`
     (FIRST is 3 for S34-1, 4 for N43-2; ShlJS from npm, the default,
     not from the checkout).
  2. A new subagent with the prompt of "The prompt" (N or ShlJS, DIR =
     the session folder's absolute path), after the line
     "This is part 1 of 2 of this session.", and nothing else.
  3. When it ends with the shown tests passing:
     `~/shljs/experiments/ai-compare/next-task.sh ORDER NAME` (ORDER is
     34 or 43), then SendMessage to the same subagent with the prompt of
     part 2 of "One session", with "This is part 2 of 2 of this session."
  4. When it ends: `./finish.sh NAME AGENTID`. It saves the transcript as
     `NAME.transcript.jsonl`, runs `run-hidden.sh` (outputs
     `NAME.after-F.hidden.txt` and `NAME.hidden.txt`), and prints the
     lines added per task and the counts of each part.
- Same model and effort for all 12.
- Keep the end rules of "One trial". If a session ends as "not passed"
  in part 1, write what is missing in counts.md and go on with the next
  session; the user decides later whether to run it again.
- `counts.md`: a row for each part of each session, with the columns that
  `count.py` prints, and the hidden tests failed, the lines added, and
  for ShlJS which failures came from writing ShlJS. `notes.txt`: what a
  subagent did against the prompt (files outside DIR, `child_process` in
  ShlJS), and anything odd.
- `usage.md`: read the 5-hour and weekly usage with the tool `get_usage`
  (desktop app) before the first session and after each session. Name
  the account (S9's desktop app, Team plan) and note other work done
  meanwhile. If the weekly usage goes past 80 %, stop and ask the user
  before the next session.
- Do not open a pull request. When all 12 are done, or when you stop,
  tell the user; S9 puts `~/ai-compare-runs/s9-stage2/` (without
  node_modules) into `experiments/ai-compare/results/s9-stage2/` in a
  pull request.
