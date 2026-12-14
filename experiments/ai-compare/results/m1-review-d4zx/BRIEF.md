# PLAN 5.37: the review round of D4 in zx (M1, 6 reviews)

You run, on M1 (macOS, arm64), the review round of D4 in zx of PLAN
5.37: 4 reviews of the zx version of D4 and 2 reviews of the ShlJS
version of D4 (controls), and two judges each (12 judges). The rules
were written before any run and merged in shima3/shljs#205; the zx
version was made in #206 (2026-12-14). The user chose this round and
chose M1 for it. Read first, in the worktree below: `docs/PLAN-ja.md`,
PLAN 5.37 "#### レビュー実験の zx の D4 の回" (the versions, how they were
made, rules 1 to 7, and what cannot be said), and README.md "Review
sessions", "The prompt of a review session" (the zx prompt too) and "The
prompt of a judging session". Follow the rules exactly; if one cannot be
followed, stop and ask the user, do not change it.

The scripts are those of a worktree of main at 80892dd:
`/Users/shima/Claude/ai-compare-runs/shljs-80892dd/experiments/ai-compare/`.
Do not change it, and run nothing inside it but its scripts by their
paths.

Talk to the user in Japanese. When you ask the user a question with
choices, label them a, b, c and say that a letter is an answer. The user
may follow you over Remote Control, so make each closing message stand on
its own.

## How

Run it as M1's D4 round was run: read
`results/m1-review-d4/BRIEF.md` and `results/m1-review-d4/notes.txt` of
the worktree, and look at `results/m1-review-d4/review/` (its scripts,
`counts.md`, `summary.md`, `names.tsv`, `verdicts.txt`, `usage.md`) and
`results/m1-review-d4/tokens-recount.cjs` to make yours the same way.
What differs:

- The 6 folders, made with `setup-review.sh` with
  `SERVER=<absolute path of the worktree>/experiments/ai-compare/review/server-linux.md`
  and `MODEL` your model id:
  - zx: `setup-review.sh D4 zx DIR`, 4 of them. It installs nothing
    (ZX_INSTALL=no): check that the folder has `package.json` naming zx
    8.8.5, `server.mjs`, `TASKS.md`, and no `node_modules` or
    REFERENCE.md, and that the record has `"way": "zx"`.
  - ShlJS: `SHLJS_VERSION=0.3.2 setup-review.sh D4 shljs DIR`, 2 of
    them, `REFERENCE_SECTIONS` left at its default.
  Name them `zx-1`..`zx-4`, `shljs-1`, `shljs-2` while you make them.
- Make them in `review/` of this folder, rename them `app01` to `app06`
  in a random order, and move them to
  `/Users/shima/Claude/review-apps-m1-review-d4zx/`, away from this
  folder; `review/names.tsv` maps them. Check that each `TASKS.md` has
  "any other reason" once and "# The server" once.
- Order and batches (rule 3): 2 batches of 3 reviews, each with two zx
  and one ShlJS. Go through app01..app06 and put each review in the first
  batch that still has room for its language. Run the 3 of a batch in
  parallel; start a batch when the one before has ended. Write the
  batches in `notes.txt`.
- Reviews: a new general-purpose subagent each, your model, default
  effort, only the prompt of README for its language (DIR = the folder's
  path). Check each transcript: a tool call that is not a read goes in
  `review/counts.md` "against the prompt"; a read outside DIR is written
  too (rule 7). A review that stops without an answer is run again in a
  new folder and not counted; write it in `notes.txt`.
- Judges (rule 4): two new subagents per review, one after the other,
  each started after its review has ended, each with only the judging
  prompt and `appNN.judge-input.md`: D4's criterion of
  `review/criteria.md` (not changed) with the general rules, and the diff
  from `debug/base` (zx: `debug/base/zx/server.mjs` to
  `debug/D4/zx/server.mjs`; ShlJS: `debug/base/shljs/server.shljs` to
  `debug/D4/shljs/server.shljs`). When the two judges disagree, or either
  says UNSURE, do not decide it yourself: at the end, show the user the
  app name and the two judges' texts only, and ask FOUND or MISSED.
- Test (rule 5): Fisher's exact test, one-sided, of zx's FOUND out of 4
  against the D4 round's 8 each: against ShlJS 7/8 (zx fewer) and against
  N 0/8 (zx more); the two-sided p beside them. PLAN gives the p for
  each count beforehand: check yours against it, and read the result as
  PLAN says. The 2 ShlJS controls are not in the test; if both are
  MISSED, write it (PLAN).
- Also (rule 6, no test): tokens of each review as in the D4 round's
  recount (each assistant message once by its id; output, input, cache
  creation and cache read, the sum and the four apart; not the numbers of
  the notification), the read amount (the input of the last call minus
  that of the first), output, the number of calls, the rank of the item
  that found D4, the number of items, and whether the review named the
  memory that zx keeps of all output (`/zip`, `/log`; PLAN "作った形" and
  "言えないこと"). Write the size in bytes of `server.mjs`, `server.shljs`
  and its REFERENCE.md, and of N's `server.js` (`debug/D4/n/server.js`),
  and set the read amount against about 350 tokens a KB of code (and
  REFERENCE.md), beside the D4 round's M1 numbers (N about 10,400,
  ShlJS about 16,300 to 17,300; `results/m1-review-d4/tokens-recount.tsv`).
- `review/summary.md`: the table of zx and the ShlJS controls with the
  above, beside M1's N and ShlJS of the D4 round, the test, and what it
  can and cannot say (PLAN).

## Usage, processes, and the end

- Read the usage with `get_usage` before the start; start only if the
  5-hour usage is 60 % or less (PLAN) and the weekly one 80 % or less.
  Read it after each batch (`usage.md`). If the weekly usage passes 80 %
  or the 5-hour one 90 %, stop and ask the user. Expect about 18 points
  of the 5-hour usage in all (PLAN).
- `notes.txt`: anything odd.
- Stop only the processes you started, by their PID (there should be
  none: the reviewers only read). Never `pkill`.
- Do not open a pull request, and do not push. When you are done, or
  when you stop, tell the user; M1's main session puts this folder (with
  the review folders' records) into
  `experiments/ai-compare/results/m1-review-d4zx/` in a pull request.
