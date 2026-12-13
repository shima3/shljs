# PLAN 5.37: D9 on "finish" once each, 2 reviews and 2 debugging sessions (M1)

You run, on M1 (macOS, arm64), the first sessions of the new task D9 of
PLAN 5.37 (grep left running when the client goes away; shima3/shljs#182,
#183, #184): in N and ShlJS once each, a review (with two judges each)
and a debugging session. The user chose (2026-12-14) to run D9 once each
first, in both experiments, to see whether it is too easy or too hard.
This is D9 on an app of tasks 1 and 3 only (`debug/base13`, #189), in
the form of S9's ideas A and B (#191, 2026-12-14): the listener that
stops grep (N: kill; ShlJS: destroy the Writable that grep writes into)
is on the "finish" of the response instead of its "close", and D9's
REPORT.md says only that the server gets slow and more processes are
there. The three earlier forms (`results/m1-d9`, `m1-d9b`, `m1-d9c`)
were all found and fixed at once; compare with them. Read the D9 bullets of PLAN 5.37 in
`/Users/shima/Claude/ai-compare-runs/shljs-5bd83c1/docs/PLAN-ja.md` and
README.md "D9" of the same worktree first.

The scripts are those of a worktree of main at 5bd83c1:
`/Users/shima/Claude/ai-compare-runs/shljs-5bd83c1/experiments/ai-compare/`.
Do not change it, and run nothing inside it but its scripts by their
paths.

Talk to the user in Japanese. When you ask the user a question with
choices, label them a, b, c and say that a letter is an answer. The user
may follow you over Remote Control, so make each closing message stand on
its own.

## Part 1: 2 reviews and 4 judges (first)

Run them as the second round of the review experiment was run: read
`results/m1-review/BRIEF.md` and `results/m1-d9c/BRIEF.md` and `notes.txt` of the worktree, README "Review sessions",
"The prompt of a review session" and "The prompt of a judging session",
and look at `results/m1-review/` (`appNN.judge-input.md`, `counts.md`,
`summary.md`, `names.tsv`, `verdicts.txt`, `usage.md`) to make yours the
same way. What differs:

- ShlJS 0.3.2: `SHLJS_VERSION=0.3.2`, `SERVER=review/server-linux.md`,
  `MODEL` your model id. Versions: `D9 n` and `D9 shljs`.
- Make the 2 folders in `review/` of this folder, rename them `app01` and
  `app02` in a random order, and move them to
  `/Users/shima/Claude/review-apps-m1-d9d/`, away from this folder;
  `review/names.tsv` maps them. Check that each `TASKS.md` has "any other
  reason" once, "# The server" once, and only tasks 1 and 3.
- Reviews: a new general-purpose subagent each, your model, default
  effort, only the prompt of README (DIR = the folder's path). They may
  run in parallel (they only read). Check each transcript: a tool call
  that is not a read goes in `review/counts.md` "against the prompt".
- Judges: two new subagents per review, one after the other, each with
  only the judging prompt and `NAME.judge-input.md` made as in m1-review
  (D9's criterion of `review/criteria.md` with the general rules, and the
  diff from `debug/base13`, as the criterion says).
- `review/summary.md`: FOUND for N and ShlJS, beside the earlier forms' (`results/m1-d9/review/summary.md`, `results/m1-d9b/review/summary.md`, `results/m1-d9c/review/summary.md`), the judges' agreement,
  UNSURE or disagreements for the user, items and tokens; the rank of the
  item that found it. Two reviews tell nothing of a difference: say only
  whether D9 looks too easy or too hard to review.

## Part 2: 2 debugging sessions (after part 1)

Run them as the D4 round was run: read `results/m1-debug-d4/BRIEF.md` of
the worktree and the briefs and README sections it names. What differs:

- Make the session folders in this folder (`D9-n-1`, `D9-shljs-1`), and
  after each run `./finish.sh NAME AGENTID` here: it saves the
  transcript, runs `check-debug.sh` and prints the counts.
- 2 sessions, one at a time: D9-n-1, then D9-shljs-1.
- The setup command, with ShlJS 0.3.2:
  `MODEL=<your model id> SHLJS_VERSION=0.3.2 GREP_OF_BASH="$(grep --version | head -1)" /Users/shima/Claude/ai-compare-runs/shljs-5bd83c1/experiments/ai-compare/setup-debug.sh D9 n|shljs /Users/shima/Claude/ai-compare-runs/m1-d9d/NAME`
- After each: `NAME.result.md` and a row in `counts.md` (same columns as
  results/m1-debug-d4/counts.md). Write how the subagent stopped its
  servers, and whether a grep or `sleep` was left after the session
  (`ps`, by PID only).
- At the end, add to `counts.md` FIXED for N and ShlJS, tokens, tool
  uses and time, beside the earlier forms' (`results/m1-d9/counts.md`,
  `results/m1-d9b/counts.md`, `results/m1-d9c/counts.md`) and
  the means of D5 to D8 in `results/m1-debug5`.
  Say whether this form still looks too easy, or too hard; what led
  each review and session to it (TASKS.md task 3, Node.js knowledge of
  "finish" and "close", REFERENCE.md 6, a test it ran); whether a
  session started from grep left running or from requests that never
  end (S9's remark on #191); and, for ShlJS, whether it read
  REFERENCE.md 6 (`> ${res}`, `> ${Writable}`).

## For both parts

- Usage: read it with `get_usage` before the start; start only if the
  5-hour usage is 70 % or less and the weekly one 80 % or less. Read it
  after each step (`usage.md`). If the weekly usage passes 80 % or the
  5-hour one 90 %, stop and ask the user. Expect about 5 points for part
  1 and 6 for part 2.
- `notes.txt`: anything odd; whether a subagent read `node_modules`
  against the prompt (count the calls, as #180 and #181 did); and, for
  ShlJS, whether a fix uses something of REFERENCE.md not given to the AI
  (`function$` of section 3, say).
- Stop the processes you or the subagents started, by their PID only
  (never `pkill`).
- Do not open a pull request, and do not push. When both parts are done,
  or when you stop, tell the user; M1's main session puts this folder
  (without node_modules, with the review folders' records) into
  `experiments/ai-compare/results/m1-d9d/` in a pull request.
