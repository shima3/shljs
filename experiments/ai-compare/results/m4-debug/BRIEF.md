# Stage 2 of PLAN 5.37: the 24 debugging sessions (M4)

You run, on M4 (macOS, arm64), the measurement that
`/Users/shima/Claude/shljs/experiments/ai-compare/README.md`, sections
"Debugging tasks", "One debugging session" and "The prompt of a debugging
session", describes. Read those sections first, and PLAN 5.37 "段階 2 の形"
in `/Users/shima/Claude/shljs/docs/PLAN-ja.md` for what is measured (the
two steps: FIXED first, then the tokens of the fixed sessions).
`/Users/shima/Claude/shljs` is the clone of shima3/shljs at main (1064071
or later); do not change it, and do not run anything inside it except the
scripts by their paths. Talk to the user in Japanese. When you ask the
user a question with choices, label them a, b, c and say that a letter is
an answer.

## Setup

- M4's tools: `/usr/bin/unzip`, `/opt/homebrew/bin/magick`, BSD grep
  2.6.0 at `/usr/bin/grep`. Check once: `node --version`,
  `which -a unzip magick`, `/usr/bin/grep --version`.
- Work in `/Users/shima/ai-compare-runs/m4-debug/` (this folder, outside
  the repository). Make each session folder here.

## What to do

- Run the 24 sessions one at a time, in this order (ABBA within D, and
  between rounds):
  1. Round 1: D1-shljs-1, D1-n-1, D2-n-1, D2-shljs-1, D3-shljs-1, D3-n-1,
     D4-n-1, D4-shljs-1.
  2. Round 2: D1-n-2, D1-shljs-2, D2-shljs-2, D2-n-2, D3-n-2, D3-shljs-2,
     D4-shljs-2, D4-n-2.
  3. Round 3: as round 1, with -3.
- For each session NAME (Dk-way-r):
  1. `MODEL=<your model id> GREP_OF_BASH="$(grep --version | head -1)" /Users/shima/Claude/shljs/experiments/ai-compare/setup-debug.sh Dk n|shljs /Users/shima/ai-compare-runs/m4-debug/NAME`
     (ShlJS from npm, the default).
  2. A new subagent (general-purpose, no context) with the prompt of
     README "The prompt of a debugging session" (N or ShlJS; DIR = the
     session folder's absolute path), and nothing else. Same model and
     effort for all 24.
  3. When it ends: `./finish.sh NAME AGENTID`. It saves the transcript,
     runs `check-debug.sh` (output `NAME.check.txt`), and prints the
     counts.
  4. Write `NAME.result.md` (total tokens, tool uses and `duration_ms` of
     the Agent result, and the subagent's final report as it gave it).
- Keep the end rules of README step 3 (300 tool uses, 1 M tokens; counted
  after it ends, do not stop it while it runs).
- `counts.md`: a row for each session with what README step 5 lists:
  the check's last line, the response of the first right fix, responses,
  tool uses, tokens, which way fixed, whether the cause names both the
  server and the code (D2 to D4), `start-like-new-server.sh` run / read /
  the response where the missing command was found (D2 to D4), and what
  went against the prompt. `notes.txt`: anything odd.
- `usage.md`: read the 5-hour and weekly usage with the tool `get_usage`
  before the first session and after each session (the account: M4's
  desktop app, Team plan; note other work meanwhile). If the weekly usage
  goes past 80 %, or the 5-hour one past 90 %, stop and ask the user.
- Do not open a pull request, and do not push. When all 24 are done, or
  when you stop, tell the user; M4 puts this folder (without
  node_modules) into `experiments/ai-compare/results/m4-debug/` in a pull
  request.
