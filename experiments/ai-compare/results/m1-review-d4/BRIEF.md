# PLAN 5.37: the D4 round of the review experiment, M1's 8 reviews

You run, on M1 (macOS, arm64), M1's half of the D4 round of the review
experiment of PLAN 5.37: 4 reviews of D4 in N and 4 in ShlJS, and two
judges each (16 judges). S9 runs the other 4 + 4 on its own. The rules
were written before any run and merged in shima3/shljs#193 (2026-12-14);
the user chose this round. Read first, in the worktree below:
`docs/PLAN-ja.md`, PLAN 5.37 "#### レビュー実験の D4 の回" (rules 1 to 8),
and README.md "Review sessions", "The prompt of a review session" and
"The prompt of a judging session". Follow the rules exactly; if one
cannot be followed, stop and ask the user, do not change it.

The scripts are those of a worktree of main at 2b704c1:
`/Users/shima/Claude/ai-compare-runs/shljs-2b704c1/experiments/ai-compare/`.
Do not change it, and run nothing inside it but its scripts by their
paths.

Talk to the user in Japanese. When you ask the user a question with
choices, label them a, b, c and say that a letter is an answer. The user
may follow you over Remote Control, so make each closing message stand on
its own.

## How

Run them as the second round was run: read `results/m1-review/BRIEF.md`
of the worktree and look at `results/m1-review/` (`appNN.judge-input.md`,
`counts.md`, `summary.md`, `names.tsv`, `verdicts.txt`, `usage.md`,
`make-judge-input.sh`, `save-judges.sh`, `extract.mjs`) to make yours the
same way. `results/m1-d9d/` is the latest run of the same kind (ShlJS
0.3.2, `review/` in the run folder). What differs:

- 8 folders: D4 n four times and D4 shljs four times, made with
  `setup-review.sh` with `SHLJS_VERSION=0.3.2`,
  `SERVER=<absolute path of the worktree>/experiments/ai-compare/review/server-linux.md`
  (an absolute path: see `results/m1-d9d/notes.txt`), `MODEL` your model
  id, `REFERENCE_SECTIONS` left at its default.
- Make them in `review/` of this folder, rename them `app01` to `app08`
  in a random order, and move them to
  `/Users/shima/Claude/review-apps-m1-review-d4/`, away from this folder;
  `review/names.tsv` maps them. Check that each `TASKS.md` has "any other
  reason" once and "# The server" once.
- Reviews: a new general-purpose subagent each, your model, default
  effort, only the prompt of README (DIR = the folder's path). They may
  run in parallel batches (they only read). Check each transcript: a
  tool call that is not a read goes in `review/counts.md` "against the
  prompt" (rule 7); a read of `node_modules` (REFERENCE.md sections not
  given) is counted too (rule 8). A review that stops without an answer
  is run again in a new folder and not counted (rule 7); write it in
  `notes.txt`.
- Judges: two new subagents per review, one after the other, each with
  only the judging prompt and `appNN.judge-input.md`: D4's criterion of
  `review/criteria.md` with the general rules, and the diff from
  `debug/base` (rule 4).
- When the two judges disagree, or either says UNSURE, do not decide it
  yourself: at the end, show the user the app name and the two judges'
  texts only (not the language, not names.tsv), and ask FOUND or MISSED
  (rule 4).
- `review/summary.md`: FOUND for N and ShlJS of M1's 8; the rank of the
  item that found it, the number of items and tokens (rule 6); the
  judges' agreement; what the user decided. Do not compute the test on
  M1's 8 alone as a result: rule 5 tests the 16 of M1 and S9 together,
  which M1's main session does after S9's results come in. You may write
  the one-sided and two-sided Fisher p of M1's 8 as a note only.

## Usage, processes, and the end

- Read the usage with `get_usage` before the start; start only if the
  5-hour usage is 65 % or less and the weekly one 80 % or less. Read it
  after each batch (`usage.md`). If the weekly usage passes 80 % or the
  5-hour one 90 %, stop and ask the user. Expect about 24 points of the
  5-hour usage in all (PLAN).
- `notes.txt`: anything odd.
- Stop only the processes you started, by their PID (there should be
  none: the reviewers only read). Never `pkill`.
- Do not open a pull request, and do not push. When you are done, or
  when you stop, tell the user; M1's main session puts this folder (with
  the review folders' records) into
  `experiments/ai-compare/results/m1-review-d4/` in a pull request.
